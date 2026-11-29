"use server";

import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { isPaymentEnabled } from "@/components/checkout/pricing";
import { validateCheckout, type CheckoutInput, type FieldErrors } from "@/components/checkout/schema";
import { formatRut, fullMobile } from "@/lib/chile";
import { canViewOrder } from "@/server/payments/access";
import { auditPayment } from "@/server/payments/audit";
import { isOrderNumber, notifyAdminPendingTransfer, reconcilePendingOrders, startWebpay, type PaymentRedirect } from "@/server/payments/flow";
import { codeEligibleSubtotal, priceDiscount, priceLines, priceOrder } from "@/server/payments/pricing";
import { rateLimit } from "@/server/payments/rate-limit";
import { LAST_ORDER_COOKIE, lastOrderCookieOptions, signLastOrder } from "@/server/payments/session";
import { getTransactionStatus, isApproved, WebpayError } from "@/server/payments/webpay";
import { REF_COOKIE, resolveAttribution } from "@/server/sellers/attribution";
import { consumeDiscount } from "@/server/repos/discounts";
import { OutOfStockError } from "@/server/repos/errors";
import { createOrder, getOrder, setOrderStatus } from "@/server/repos/orders";
import type { Order } from "@/server/types";

export type PlaceOrderResult =
  | {
      ok: true;
      orderNumber: string;
      /** Con `token`: hay que enviar un formulario POST (`token_ws`) a `url` (Webpay). Sin `token`: navegar a `url`. */
      redirect: { url: string; token?: string };
    }
  | { ok: false; message: string; errors: FieldErrors };

const optional = (value: string) => value || undefined;
const GENERIC = "No pudimos procesar tu pedido en este momento. Inténtalo de nuevo en unos minutos.";

async function clientKey() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
}

/**
 * Vendedora a la que se atribuye la compra (cookie `cs_ref`, respaldo por IP + navegador). Nunca rompe el checkout:
 * si el módulo falla, el pedido se crea sin atribución.
 */
async function sellerAttribution(): Promise<Order["attribution"]> {
  try {
    const [h, jar] = await Promise.all([headers(), cookies()]);
    const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0].trim();
    return (await resolveAttribution({ cookieValue: jar.get(REF_COOKIE)?.value, ip, ua: h.get("user-agent") ?? "" })) ?? undefined;
  } catch (error) {
    console.error("[checkout] atribución de vendedora falló", error instanceof Error ? error.message : "");
    return undefined;
  }
}

async function rememberOrder(orderNumber: string) {
  (await cookies()).set(LAST_ORDER_COOKIE, signLastOrder(orderNumber), lastOrderCookieOptions());
}

const confirmationUrl = (orderNumber: string) => `/checkout/confirmacion?pedido=${orderNumber}`;

/**
 * Señales para la API de Conversiones de Meta (cookies `_fbp`/`_fbc`, IP y navegador). `_fbp` solo existe si la persona
 * aceptó las cookies de medición; sin ella no se guarda nada (y por lo tanto no se envía nada a Meta).
 */
async function adTrackingSignals(): Promise<Order["adTracking"]> {
  try {
    const jar = await cookies();
    const fbp = jar.get("_fbp")?.value;
    if (!fbp) return undefined;
    const h = await headers();
    const fbc = jar.get("_fbc")?.value;
    const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || undefined;
    const ua = h.get("user-agent") || undefined;
    return { fbp: fbp.slice(0, 120), ...(fbc ? { fbc: fbc.slice(0, 200) } : {}), ...(ip ? { ip } : {}), ...(ua ? { ua: ua.slice(0, 400) } : {}) };
  } catch {
    return undefined;
  }
}

/**
 * Crea el pedido. Trata todo lo que llega del cliente como no confiable: valida con zod, vuelve a
 * cotizar cada línea/descuento/envío en el servidor, reserva stock y, según el medio de pago,
 * crea la transacción en Webpay (devuelve token + url) o deja el pedido a la espera de transferencia.
 */
export async function placeOrder(payload: CheckoutInput): Promise<PlaceOrderResult> {
  const limited = rateLimit(`place:${await clientKey()}`, 8, 10 * 60_000);
  if (!limited.ok) {
    const message = "Hiciste varios intentos seguidos. Espera unos minutos y vuelve a intentarlo.";
    return { ok: false, message, errors: {} };
  }

  const { data, errors } = validateCheckout(payload);
  if (!data) {
    return { ok: false, message: errors.items ?? "Revisa los datos marcados para continuar.", errors };
  }
  if (!isPaymentEnabled(data.payment)) {
    return { ok: false, message: "Elige un medio de pago.", errors: { payment: "Este medio de pago no está disponible." } };
  }

  let order: Order;
  try {
    const priced = await priceOrder(data);
    if (!priced.ok) {
      return { ok: false, message: priced.message, errors: priced.field ? { [priced.field]: priced.message } : { items: priced.message } };
    }
    const { quote } = priced;
    if (data.payment === "webpay" && quote.total < 50) {
      return { ok: false, message: "El monto mínimo para pagar con tarjeta es $50.", errors: { payment: "Monto muy bajo para Webpay." } };
    }
    order = await createOrder({
      status: "pending_payment",
      customer: {
        email: data.email.toLowerCase(),
        firstName: data.firstName,
        lastName: data.lastName,
        phone: fullMobile(data.phone),
        rut: data.rut ? formatRut(data.rut) : undefined,
      },
      address: {
        region: data.region,
        comuna: data.comuna,
        address: data.address,
        apartment: optional(data.apartment),
        notes: optional(data.notes),
      },
      lines: quote.lines,
      subtotal: quote.subtotal,
      discount: quote.discount,
      shippingPrice: quote.shippingPrice,
      total: quote.total,
      giftMessage: optional(data.giftMessage),
      shipment: quote.shipment,
      payment: { provider: data.payment === "transferencia" ? "transferencia" : "webpay" },
      newsletterOptIn: data.newsletter,
      attribution: await sellerAttribution(),
      adTracking: await adTrackingSignals(),
    });
  } catch (error) {
    if (error instanceof OutOfStockError) {
      const names = error.shortages.map((s) => s.slug).join(", ");
      const message = "Una de las joyas de tu bolsa se agotó mientras comprabas. Revisa tu bolsa e inténtalo de nuevo.";
      console.warn("[checkout] sin stock al crear pedido", names);
      return { ok: false, message, errors: { items: message } };
    }
    console.error("[checkout] createOrder falló", error instanceof Error ? error.message : "");
    return { ok: false, message: GENERIC, errors: {} };
  }

  await rememberOrder(order.orderNumber);
  after(() => reconcilePendingOrders().then(() => undefined, () => undefined));

  // Transferencia: el pedido queda pendiente; el admin marca el pago y ahí salen los correos.
  if (order.payment.provider === "transferencia") {
    if (order.discount) await consumeDiscount(order.discount.code).catch(() => undefined);
    await auditPayment("transfer.created", order.orderNumber, { amount: order.total });
    after(() => notifyAdminPendingTransfer(order.orderNumber));
    return { ok: true, orderNumber: order.orderNumber, redirect: { url: confirmationUrl(order.orderNumber) } };
  }

  return beginPayment(order);
}

/** Crea la transacción Webpay del pedido; si la pasarela falla, el pedido se cierra y se libera el stock. */
async function beginPayment(order: Order): Promise<PlaceOrderResult> {
  try {
    const redirect: PaymentRedirect = await startWebpay(order);
    return { ok: true, orderNumber: order.orderNumber, redirect };
  } catch (error) {
    console.error("[checkout] no se pudo iniciar Webpay", order.orderNumber, error instanceof WebpayError ? error.message : "");
    await auditPayment("webpay.create.failed", order.orderNumber);
    await setOrderStatus(order.orderNumber, "payment_failed", "No se pudo iniciar el pago en Webpay.", "system:webpay").catch(() => undefined);
    return {
      ok: false,
      message: "No pudimos conectar con Webpay. No se realizó ningún cargo; inténtalo de nuevo en unos minutos.",
      errors: {},
    };
  }
}

export type RetryResult = { ok: true; orderNumber: string; redirect: { url: string; token?: string } } | { ok: false; message: string };

/**
 * Reintenta el pago de un pedido que no se completó. Solo quien lo creó (cookie firmada) o su dueña logueada.
 * - Si el intento anterior sigue pendiente se reutiliza el pedido (nuevo token Webpay).
 * - Si ya estaba cerrado como `payment_failed` (stock liberado) se crea un pedido nuevo con las mismas joyas,
 *   revalidando precios y stock; el fallido queda como registro.
 */
export async function retryPayment(orderNumber: string): Promise<RetryResult> {
  const fail = (message: string): RetryResult => ({ ok: false, message });
  if (!isOrderNumber(orderNumber)) return fail("No encontramos ese pedido.");
  const limited = rateLimit(`retry:${await clientKey()}`, 8, 10 * 60_000);
  if (!limited.ok) return fail("Hiciste varios intentos seguidos. Espera unos minutos y vuelve a intentarlo.");

  const order = await getOrder(orderNumber);
  if (!order || order.payment.provider !== "webpay" || !(await canViewOrder(order))) return fail("No encontramos ese pedido.");

  try {
    if (order.status === "pending_payment") {
      // ¿El intento anterior se pagó y aún no lo vimos? Evita cobrar dos veces.
      if (order.payment.token) {
        const prev = await getTransactionStatus(order.payment.token).catch(() => null);
        if (prev && isApproved(prev)) {
          await reconcilePendingOrders({ force: true, olderThanMinutes: 0 });
          return { ok: true, orderNumber, redirect: { url: confirmationUrl(orderNumber) } };
        }
      }
      const result = await beginPayment(order);
      return result.ok ? { ok: true, orderNumber, redirect: result.redirect } : fail(result.message);
    }

    if (order.status === "paid") return { ok: true, orderNumber, redirect: { url: confirmationUrl(orderNumber) } };
    if (order.status !== "payment_failed") return fail("Este pedido ya no admite pagos.");

    // Pedido nuevo con las mismas joyas, a precios y stock de hoy.
    const lines = await priceLines(order.lines.map((l) => ({ slug: l.slug, option: l.option, quantity: l.quantity })));
    if (!lines.ok) return fail(lines.message);
    const eligible = codeEligibleSubtotal(lines.lines);
    const disc = await priceDiscount(order.discount?.code, eligible.amount, undefined, eligible.campaign);
    const discount = disc.ok ? disc.discount : undefined;
    const total = Math.max(0, lines.subtotal - (discount?.amount ?? 0) + order.shipment.price);
    const created = await createOrder({
      status: "pending_payment",
      customer: order.customer,
      address: order.address,
      lines: lines.lines,
      subtotal: lines.subtotal,
      discount,
      shippingPrice: order.shipment.price,
      total,
      giftMessage: order.giftMessage,
      shipment: order.shipment,
      payment: { provider: "webpay" },
      newsletterOptIn: order.newsletterOptIn,
      // Conserva la vendedora del intento anterior; si no tenía, intenta resolverla de nuevo.
      attribution: order.attribution ?? (await sellerAttribution()),
    });
    await auditPayment("webpay.retry", created.orderNumber, { previous: orderNumber });
    await rememberOrder(created.orderNumber);
    const result = await beginPayment(created);
    return result.ok ? { ok: true, orderNumber: created.orderNumber, redirect: result.redirect } : fail(result.message);
  } catch (error) {
    if (error instanceof OutOfStockError) return fail("Una de las joyas se agotó. Revisa tu bolsa.");
    console.error("[checkout] retryPayment falló", orderNumber, error instanceof Error ? error.message : "");
    return fail(GENERIC);
  }
}
