/**
 * Retorno de Mercado Pago (Checkout Pro). El navegador vuelve aquí por GET desde las tres `back_urls`
 * (aprobado, fallido, pendiente) con `payment_id`, `status`, `external_reference`, `preference_id`…
 * Nada de eso se da por cierto: solo indica qué pago consultar. La lógica vive en `payments/mercadopago-flow.ts`.
 * Responde siempre con una redirección 303 a la confirmación o a "pago fallido".
 */
import { after, NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/server/env";
import { notifyOrderPaid, reconcilePendingOrders } from "@/server/payments/flow";
import { processMercadoPagoReturn } from "@/server/payments/mercadopago-flow";
import { parseReturnParams } from "@/server/payments/mercadopago-rules";
import { rateLimit } from "@/server/payments/rate-limit";
import { LAST_ORDER_COOKIE, lastOrderCookieOptions, signLastOrder } from "@/server/payments/session";

const clientKey = (request: NextRequest) =>
  (request.headers.get("x-forwarded-for")?.split(",")[0] ?? request.headers.get("x-real-ip") ?? "local").trim();

export async function GET(request: NextRequest) {
  let to = "/checkout/pago-fallido?motivo=error";
  let orderNumber: string | undefined;
  let notify = false;

  // Cada retorno con un id consulta a Mercado Pago con nuestra credencial: se limita por visitante.
  if (!rateLimit(`mp-return:${clientKey(request)}`, 30, 5 * 60_000).ok) {
    to = "/checkout/pago-fallido?motivo=verificando";
  } else {
    try {
      const outcome = await processMercadoPagoReturn(parseReturnParams(request.nextUrl.searchParams));
      to = outcome.to;
      orderNumber = outcome.orderNumber;
      notify = Boolean(outcome.notify);
    } catch (error) {
      // Nunca exponer el detalle: queda en el log del servidor.
      console.error("[mercadopago/retorno] error inesperado", error instanceof Error ? error.message : "");
    }
  }

  const paidOrder = notify ? (orderNumber ?? new URL(to, serverEnv.appUrl).searchParams.get("pedido") ?? undefined) : undefined;
  if (paidOrder) after(() => notifyOrderPaid(paidOrder));
  after(() => reconcilePendingOrders().then(() => undefined, () => undefined));

  // Redirección absoluta con APP_URL (el host interno detrás de proxy/CloudFront no es el público).
  const response = NextResponse.redirect(new URL(to, serverEnv.appUrl), 303);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (orderNumber) response.cookies.set(LAST_ORDER_COOKIE, signLastOrder(orderNumber), lastOrderCookieOptions());
  return response;
}
