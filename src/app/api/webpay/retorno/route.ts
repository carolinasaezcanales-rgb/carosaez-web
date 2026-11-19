/**
 * Retorno de Webpay Plus. Transbank redirige al navegador aquí por POST (formulario) o GET:
 *   1. Flujo normal ........ token_ws
 *   2. Usuario anuló ....... TBK_TOKEN + TBK_ORDEN_COMPRA + TBK_ID_SESION
 *   3. Timeout ............. TBK_ORDEN_COMPRA + TBK_ID_SESION
 *   4. Error de formulario . token_ws + TBK_TOKEN + TBK_ORDEN_COMPRA + TBK_ID_SESION
 * Más el retorno repetido (recarga), que es idempotente. La lógica vive en `payments/flow.ts`.
 * Responde siempre con una redirección 303 (POST → GET) a la confirmación o a "pago fallido".
 */
import { after, NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/server/env";
import { notifyOrderPaid, processReturn, reconcilePendingOrders, type ReturnParams } from "@/server/payments/flow";
import { LAST_ORDER_COOKIE, lastOrderCookieOptions, signLastOrder } from "@/server/payments/session";

const KEYS = ["token_ws", "TBK_TOKEN", "TBK_ORDEN_COMPRA", "TBK_ID_SESION"] as const;

function pick(source: URLSearchParams | FormData): ReturnParams {
  const out: ReturnParams = {};
  for (const key of KEYS) {
    const value = source.get(key);
    if (typeof value === "string" && value) out[key] = value;
  }
  return out;
}

async function handle(params: ReturnParams) {
  let to = "/checkout/pago-fallido?motivo=error";
  let orderNumber: string | undefined;
  let notify = false;
  try {
    const outcome = await processReturn(params);
    to = outcome.to;
    orderNumber = outcome.orderNumber;
    notify = Boolean(outcome.notify);
  } catch (error) {
    // Nunca exponer el detalle: queda en el log del servidor.
    console.error("[webpay/retorno] error inesperado", error instanceof Error ? error.message : "");
  }

  if (notify && orderNumber) {
    const number = orderNumber;
    after(() => notifyOrderPaid(number));
  }
  after(() => reconcilePendingOrders().then(() => undefined, () => undefined));

  // Redirección absoluta con APP_URL (el host interno detrás de proxy/CloudFront no es el público).
  const response = NextResponse.redirect(new URL(to, serverEnv.appUrl), 303);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (orderNumber) response.cookies.set(LAST_ORDER_COOKIE, signLastOrder(orderNumber), lastOrderCookieOptions());
  return response;
}

export async function GET(request: NextRequest) {
  return handle(pick(request.nextUrl.searchParams));
}

export async function POST(request: NextRequest) {
  let params: ReturnParams = pick(request.nextUrl.searchParams);
  try {
    const form = await request.formData();
    params = { ...params, ...pick(form) };
  } catch {
    /* cuerpo vacío o no es formulario: nos quedamos con la query */
  }
  return handle(params);
}
