"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { isOrderNumber } from "@/server/payments/flow";
import { getOrder } from "@/server/repos/orders";
import { clientIp, rateLimit } from "@/server/shipping/guard";
import { publicShipment, type PublicShipment } from "@/server/shipping/public-status";

export type TrackingState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "found"; orderNumber: string; shipment: PublicShipment | null; note?: string };

const schema = z.object({
  order: z.string().trim().toUpperCase(),
  email: z.string().trim().toLowerCase().pipe(z.email()),
});

const NOT_FOUND = "No encontramos un pedido con esos datos. Revisa el N.º de pedido (CS-XXXXXX) y el correo con el que compraste.";

/**
 * Consulta pública del estado de un envío. Pide N.º de pedido + correo de compra, limita el uso por IP y por pedido,
 * responde igual si el pedido no existe o el correo no coincide, y no devuelve datos personales (solo el estado).
 */
export async function trackOrderAction(_prev: TrackingState, form: FormData): Promise<TrackingState> {
  const parsed = schema.safeParse({ order: String(form.get("order") ?? ""), email: String(form.get("email") ?? "") });
  if (!parsed.success || !isOrderNumber(parsed.data.order)) {
    return { status: "error", message: "Escribe tu N.º de pedido (por ejemplo CS-A1B2C3) y el correo con el que compraste." };
  }
  const { order: orderNumber, email } = parsed.data;

  const ip = clientIp(new Request("http://local", { headers: await headers() }));
  const byIp = rateLimit(`seguimiento:ip:${ip}`, 8, 10 * 60_000);
  const byOrder = rateLimit(`seguimiento:order:${orderNumber}`, 10, 10 * 60_000);
  if (!byIp.ok || !byOrder.ok) {
    return { status: "error", message: "Hiciste muchas consultas seguidas. Espera unos minutos e inténtalo de nuevo." };
  }

  const order = await getOrder(orderNumber).catch(() => null);
  if (!order || order.customer.email.trim().toLowerCase() !== email) return { status: "error", message: NOT_FOUND };

  const shipment = publicShipment(order);
  let note: string | undefined;
  if (!shipment) {
    note =
      order.status === "cancelled" || order.status === "refunded"
        ? "Este pedido fue cancelado."
        : "Estamos esperando la confirmación de tu pago. Apenas se apruebe, empezamos a preparar tu pedido.";
  }
  return { status: "found", orderNumber, shipment, note };
}
