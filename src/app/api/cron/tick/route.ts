import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { serverEnv } from "@/server/env";
import { sendCartReminders } from "@/server/carts/recovery";
import { ensureGeneralCatalogFresh } from "@/server/catalog/general-catalog";
import { sendDueCampaigns } from "@/server/mail/due-campaigns";
import { reconcilePendingOrders } from "@/server/payments/flow";
import { expirePendingOrders } from "@/server/repos/orders";
import { submitIndexNow } from "@/server/seo/indexnow";
import { autoCloseCertificate } from "@/server/shipping/certificates";
import { retryPendingLabels, syncTracking } from "@/server/shipping/fulfillment";
import { loadShippingSettings } from "@/server/shipping/settings";
import { acquireLock, releaseLock } from "@/server/shipping/store";

/**
 * Tarea programada (cada 5 minutos, temporizador systemd `carosaez-cron.timer` en la instancia):
 *   curl -fsS -H "x-cron-token: $(token)" http://127.0.0.1:3000/api/cron/tick
 * Ejecuta en una pasada: pedidos pendientes vencidos, campañas programadas, recordatorios de bolsa abandonada, etiquetas pendientes, seguimiento y cierre
 * automático del retiro, avisa a IndexNow (Bing) las URLs nuevas o cambiadas y, si hay productos nuevos o cambiados, regenera el catálogo general en PDF (en segundo plano). Solo acepta llamadas del propio servidor: token HMAC-SHA256("cron", SESSION_SECRET) y SIN
 * cabeceras de proxy/CloudFront. Idempotente y con bloqueo (no corren dos a la vez). Sin caché (lee cabeceras).
 */

/** Cabeceras que solo existen si la petición pasó por CloudFront u otro proxy. */
const PROXY_HEADERS = ["x-real-ip", "forwarded", "via", "x-amz-cf-id", "cloudfront-viewer-address", "cloudfront-forwarded-proto"];
const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

/**
 * Next.js completa `x-forwarded-for` con la dirección del socket cuando falta (verificado en base-server.js), así que la
 * cabecera siempre existe: lo que cuenta es que TODAS las direcciones sean de loopback. Una llamada de CloudFront trae la
 * IP real del visitante (y `via` / `x-amz-cf-id`).
 */
function fromLoopbackOnly(request: Request): boolean {
  if (PROXY_HEADERS.some((h) => request.headers.has(h))) return false;
  const xff = request.headers.get("x-forwarded-for");
  return !xff || xff.split(",").every((ip) => LOOPBACK.has(ip.trim()));
}

const cronToken = () => createHmac("sha256", serverEnv.sessionSecret).update("cron").digest("hex");

function authorize(request: Request): { ok: true } | { ok: false; status: number; error: string } {
  if (!serverEnv.sessionSecret) return { ok: false, status: 503, error: "SESSION_SECRET no configurado" };
  // Una petición que llegó por CloudFront o un proxy nunca es el temporizador local.
  if (!fromLoopbackOnly(request)) return { ok: false, status: 403, error: "Solo se acepta desde el propio servidor" };
  const given = Buffer.from(request.headers.get("x-cron-token") ?? "");
  const expected = Buffer.from(cronToken());
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, status: 401, error: "No autorizado" };
  return { ok: true };
}

async function step<T>(name: string, fn: () => Promise<T>): Promise<{ step: string; ok: boolean; ms: number; result?: T; error?: string }> {
  const t0 = Date.now();
  try {
    return { step: name, ok: true, ms: Date.now() - t0, result: await fn() };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[cron] ${name} falló:`, message);
    return { step: name, ok: false, ms: Date.now() - t0, error: message.slice(0, 300) };
  }
}

async function tick(request: Request) {
  const auth = authorize(request);
  if (!auth.ok) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { "Cache-Control": "no-store" } });

  // `?dry=1`: solo valida token y origen (lo usa release.sh para verificar el temporizador sin ejecutar tareas).
  if (new URL(request.url).searchParams.get("dry") === "1") return NextResponse.json({ ok: true, dry: true }, { headers: { "Cache-Control": "no-store" } });

  const lock = await acquireLock("cron-tick", 4 * 60_000).catch(() => null);
  if (!lock) return NextResponse.json({ ok: true, skipped: "otra pasada en curso" }, { headers: { "Cache-Control": "no-store" } });
  try {
    const settings = await loadShippingSettings().catch(() => null);
    const steps = [
      // Primero se pregunta a las pasarelas (Webpay, Mercado Pago) por los pedidos pendientes; un pedido de Mercado Pago
      // nunca se vence a ciegas: el cobro allá no depende de nosotros, así que lo cierra solo la reconciliación.
      await step("reconcilePayments", () => reconcilePendingOrders({ force: true })),
      await step("expirePendingOrders", () => expirePendingOrders({ filter: (order) => order.payment.provider !== "mercadopago" })),
      await step("campaigns", () => sendDueCampaigns()),
      await step("cartReminders", () => sendCartReminders()),
      await step("labels", () => retryPendingLabels({ limit: 10 })),
      await step("tracking", () => syncTracking({ limit: 40 })),
      await step("certificate", () => autoCloseCertificate(settings?.shipping.certificateCloseHour ?? null)),
      await step("catalogPdf", () => ensureGeneralCatalogFresh()),
      await step("indexNow", () => submitIndexNow()),
    ];
    return NextResponse.json({ ok: steps.every((s) => s.ok), steps }, { headers: { "Cache-Control": "no-store" } });
  } finally {
    await releaseLock("cron-tick", lock);
  }
}

export const GET = tick;
export const POST = tick;
