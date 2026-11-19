/**
 * API de Conversiones de Meta (servidor → Meta): la compra llega aunque el navegador bloquee el Pixel (iOS, bloqueadores).
 * Se deduplica con el Pixel del navegador usando el mismo `event_id` (= número de pedido).
 *
 * Solo se envía si el pedido trae `adTracking.fbp`: esa cookie la crea el Pixel y el Pixel solo se carga cuando la persona
 * aceptó las cookies de medición; sin ella no hay consentimiento y no se manda nada. Correo y teléfono viajan con hash SHA-256.
 * Inactivo mientras falten `NEXT_PUBLIC_META_PIXEL_ID` y `META_CAPI_TOKEN`.
 */
import { createHash } from "node:crypto";
import { serverEnv } from "@/server/env";
import { getProduct } from "@/server/repos/products";
import type { Order } from "@/server/types";
import { site } from "@/lib/site";

const GRAPH = "https://graph.facebook.com/v21.0";

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const clean = (value: string | undefined) => (value ?? "").trim().toLowerCase();
/** Texto sin tildes ni signos, como pide Meta para nombre y ciudad. */
const plain = (value: string | undefined) => clean(value).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
const digits = (value: string | undefined) => (value ?? "").replace(/\D/g, "");

export const isMetaCapiConfigured = () => Boolean(serverEnv.meta.pixelId && serverEnv.meta.capiToken);

export type MetaLine = { id: string; quantity: number; price: number };

/** Cuerpo del evento `Purchase` (puro: se prueba sin red). `lines` ya trae el identificador del catálogo. */
export function buildPurchaseEvent(order: Order, lines: MetaLine[], nowSeconds: number) {
  const { customer, address, adTracking } = order;
  const phone = digits(customer.phone);
  const user: Record<string, unknown> = {
    em: [sha(clean(customer.email))],
    ...(phone ? { ph: [sha(phone)] } : {}),
    ...(plain(customer.firstName) ? { fn: [sha(plain(customer.firstName))] } : {}),
    ...(plain(customer.lastName) ? { ln: [sha(plain(customer.lastName))] } : {}),
    ...(plain(address.comuna) ? { ct: [sha(plain(address.comuna))] } : {}),
    country: [sha("cl")],
    external_id: [sha(clean(customer.email))],
    ...(adTracking?.fbp ? { fbp: adTracking.fbp } : {}),
    ...(adTracking?.fbc ? { fbc: adTracking.fbc } : {}),
    ...(adTracking?.ip ? { client_ip_address: adTracking.ip } : {}),
    ...(adTracking?.ua ? { client_user_agent: adTracking.ua } : {}),
  };
  return {
    event_name: "Purchase",
    event_time: nowSeconds,
    // Igual que `eventID` del Pixel en la confirmación: Meta cuenta una sola compra.
    event_id: order.orderNumber,
    event_source_url: `${site.url}/checkout/confirmacion?pedido=${order.orderNumber}`,
    action_source: "website",
    user_data: user,
    custom_data: {
      currency: "CLP",
      value: order.total,
      order_id: order.orderNumber,
      content_type: "product_group",
      content_ids: lines.map((line) => line.id),
      contents: lines.map((line) => ({ id: line.id, quantity: line.quantity, item_price: line.price })),
      num_items: lines.reduce((sum, line) => sum + line.quantity, 0),
    },
  };
}

/** Mismo identificador que el feed (`item_group_id`): SKU de la joya o su id en mayúsculas. */
async function catalogLines(order: Order): Promise<MetaLine[]> {
  return Promise.all(
    order.lines.map(async (line) => {
      const product = await getProduct(line.slug).catch(() => null);
      return { id: product ? (product.sku ?? product.id.toUpperCase()) : line.slug, quantity: line.quantity, price: line.unitPrice };
    }),
  );
}

/** Envía la compra a Meta. Nunca lanza: una falla aquí no debe afectar el pedido ni los correos. */
export async function sendMetaPurchase(order: Order): Promise<void> {
  if (!isMetaCapiConfigured()) return;
  if (!order.adTracking?.fbp) return; // sin Pixel en el navegador = sin consentimiento de medición
  try {
    const event = buildPurchaseEvent(order, await catalogLines(order), Math.floor(Date.now() / 1000));
    const res = await fetch(`${GRAPH}/${serverEnv.meta.pixelId}/events?access_token=${encodeURIComponent(serverEnv.meta.capiToken)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: [event], ...(serverEnv.meta.testCode ? { test_event_code: serverEnv.meta.testCode } : {}) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("[meta-capi] Meta respondió", res.status, (await res.text().catch(() => "")).slice(0, 200));
  } catch (error) {
    console.error("[meta-capi] no se pudo enviar la compra", order.orderNumber, error instanceof Error ? error.message : "");
  }
}
