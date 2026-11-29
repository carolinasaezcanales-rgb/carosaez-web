/**
 * Avisos de Mercado Pago (Webhooks; también acepta el formato IPN). Llegan por POST con `type=payment` y
 * `data.id` (URL y cuerpo). El cuerpo NO se da por cierto: solo se toma el id y el pago se lee de Mercado Pago
 * con nuestra credencial (`payments/mercadopago-flow.ts`). Con `MP_WEBHOOK_SECRET` además se exige la firma `x-signature`.
 *
 * Respuestas: 200 = recibido (incluye ids desconocidos y avisos que no son de pagos: no se hace nada);
 * 401 = firma inválida; 5xx = no se pudo procesar (Mercado Pago reintenta).
 */
import { after, NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/server/env";
import { notifyOrderPaid, reconcilePendingOrders } from "@/server/payments/flow";
import { processMercadoPagoWebhook } from "@/server/payments/mercadopago-flow";
import { parseNotification, verifyWebhookSignature } from "@/server/payments/mercadopago-rules";
import { rateLimit } from "@/server/payments/rate-limit";

const reply = (ok: boolean, status = 200) => NextResponse.json({ ok }, { status, headers: { "Cache-Control": "no-store" } });

const clientKey = (request: NextRequest) =>
  (request.headers.get("x-forwarded-for")?.split(",")[0] ?? request.headers.get("x-real-ip") ?? "local").trim();

export async function POST(request: NextRequest) {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    /* sin cuerpo o no es JSON: basta la URL */
  }
  const notification = parseNotification(request.nextUrl.searchParams, body);

  const secret = serverEnv.mercadopago.webhookSecret;
  if (secret) {
    const valid = verifyWebhookSignature({
      secret,
      header: request.headers.get("x-signature"),
      requestId: request.headers.get("x-request-id"),
      dataId: notification.signedId,
    });
    if (!valid) {
      console.warn("[mercadopago/webhook] firma inválida o ausente");
      return reply(false, 401);
    }
  }

  // Órdenes comerciales, pruebas del panel u otros temas: nada que hacer.
  if (!notification.paymentId || !serverEnv.mercadopago.accessToken) return reply(true);
  // Cada aviso consulta a Mercado Pago: tope por origen (los avisos reales de una tienda pequeña son pocos).
  if (!rateLimit(`mp-webhook:${clientKey(request)}`, 300, 5 * 60_000).ok) return reply(false, 429);

  try {
    const result = await processMercadoPagoWebhook(notification.paymentId);
    const paidOrder = result.notifyOrder;
    if (paidOrder) after(() => notifyOrderPaid(paidOrder));
    after(() => reconcilePendingOrders().then(() => undefined, () => undefined));
    return result.ok ? reply(true) : reply(false, 500);
  } catch (error) {
    console.error("[mercadopago/webhook] no se pudo procesar el aviso", notification.paymentId, error instanceof Error ? error.message : "");
    return reply(false, 500);
  }
}
