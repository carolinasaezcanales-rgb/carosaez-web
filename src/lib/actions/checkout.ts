"use server";

import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { validateCheckout, type CheckoutInput, type FieldErrors } from "@/components/checkout/schema";
import { formatRut, fullMobile } from "@/lib/chile";
import { canViewOrder } from "@/server/payments/access";
import { auditPayment } from "@/server/payments/audit";
import { isOrderNumber, notifyAdminPendingTransfer, notifyOrderPaid, reconcilePendingOrders, startWebpay } from "@/server/payments/flow";
import { settleOrder, startMercadoPago } from "@/server/payments/mercadopago-flow";
import { isPaymentOffered, offeredPaymentIds } from "@/server/payments/offered";
import { codeEligibleSubtotal, priceDiscount, priceLines, priceOrder } from "@/server/payments/pricing";
import { rateLimit } from "@/server/payments/rate-limit";
import { LAST_ORDER_COOKIE, lastOrderCookieOptions, readLastOrder, signLastOrder } from "@/server/payments/session";
import { MercadoPagoError } from "@/server/payments/mercadopago";
import { getTransactionStatus, isApproved, WebpayError } from "@/server/payments/webpay";
import { REF_COOKIE, resolveAttribution } from "@/server/sellers/attribution";
import { verifyAddressToken } from "@/server/shipping/token";
import { consumeDiscount } from "@/server/repos/discounts";
import { OutOfStockError } from "@/server/repos/errors";
import { createOrder, getOrder, setOrderStatus } from "@/server/repos/orders";
import type { Order } from "@/server/types";

export type PlaceOrderResult =
  | {
      ok: true;
      orderNumber: string;
      /** Con `token`: hay que enviar un formulario POST (`token_ws`) a `url` (Webpay). Sin `token`: navegar a `url` (Mercado Pago o una ruta interna). */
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
const gatewayName = (provider: Order["payment"]["provider"]) => (provider === "mercadopago" ? "Mercado Pago" : "Webpay");

/**
 * Pedido anterior de ESTE navegador (cookie firmada) que quedó pendiente en Mercado Pago: la clienta volvió con
 * «atrás» y está comprando de nuevo. Si en realidad se pagó, se la lleva a su confirmación en vez de cobrarle otra
 * vez; si no, se cierra (y se caduca su página de pago) para que su stock no bloquee la compra nueva.
 * Nunca rompe el checkout: ante cualquier duda (Mercado Pago no responde) se sigue con el pedido nuevo.
 */
async function settlePreviousMercadoPagoOrder(): Promise<string | null> {
  try {
    const previous = readLastOrder((await cookies()).get(LAST_ORDER_COOKIE)?.value);
    if (!previous) return null;
    const order = await getOrder(previous);
    if (!order || order.payment.provider !== "mercadopago" || order.status !== "pending_payment") return null;
    const settled = await settleOrder(order, { closeIfUnpaid: true, note: "La clienta inició una compra nueva sin pagar este pedido." });
    if (settled.notify) after(() => notifyOrderPaid(previous));
    return settled.result === "paid" ? previous : null;
  } catch (error) {
    console.error("[checkout] no se pudo revisar el pedido anterior en Mercado Pago", error instanceof Error ? error.message : "");
    return null;
  }
}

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
 * crea la transacción en Webpay (devuelve token + url), la preferencia en Mercado Pago (devuelve la url de pago)
 * o deja el pedido a la espera de transferencia. Solo acepta los medios que el servidor ofrece (`offeredPaymentIds`).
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
  if (!isPaymentOffered(data.payment)) {
    const message = offeredPaymentIds().length
      ? "Ese medio de pago no está disponible en este momento. Elige otro para continuar."
      : "Por ahora no podemos recibir pagos en línea. Escríbenos y coordinamos tu compra.";
    return { ok: false, message, errors: { payment: "Este medio de pago no está disponible." } };
  }

  const alreadyPaid = await settlePreviousMercadoPagoOrder();
  if (alreadyPaid) return { ok: true, orderNumber: alreadyPaid, redirect: { url: confirmationUrl(alreadyPaid) } };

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
        verified: verifyAddressToken(data.addressToken, { region: data.region, comuna: data.comuna, address: data.address }),
      },
      lines: quote.lines,
      subtotal: quote.subtotal,
      discount: quote.discount,
      shippingPrice: quote.shippingPrice,
      total: quote.total,
      giftMessage: optional(data.giftMessage),
      shipment: quote.shipment,
      payment: { provider: data.payment },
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

/**
 * Crea la transacción Webpay o la preferencia de Mercado Pago del pedido; si la pasarela falla, el pedido se
 * cierra y se libera el stock (igual para ambas).
 */
async function beginPayment(order: Order): Promise<PlaceOrderResult> {
  const provider = order.payment.provider === "mercadopago" ? "mercadopago" : "webpay";
  const gateway = gatewayName(provider);
  try {
    const redirect: { url: string; token?: string } = provider === "mercadopago" ? await startMercadoPago(order) : await startWebpay(order);
    return { ok: true, orderNumber: order.orderNumber, redirect };
  } catch (error) {
    const known = error instanceof WebpayError || error instanceof MercadoPagoError;
    console.error(`[checkout] no se pudo iniciar ${gateway}`, order.orderNumber, known ? error.message : "");
    await auditPayment(`${provider}.create.failed`, order.orderNumber);
    await setOrderStatus(order.orderNumber, "payment_failed", `No se pudo iniciar el pago en ${gateway}.`, `system:${provider}`).catch(() => undefined);
    return {
      ok: false,
      message: `No pudimos conectar con ${gateway}. No se realizó ningún cargo; inténtalo de nuevo en unos minutos.`,
      errors: {},
    };
  }
}

export type RetryResult = { ok: true; orderNumber: string; redirect: { url: string; token?: string } } | { ok: false; message: string };

/**
 * Reintenta el pago de un pedido que no se completó. Solo quien lo creó (cookie firmada) o su dueña logueada.
 * - Webpay, intento anterior aún pendiente: se reutiliza el pedido (nuevo token).
 * - Mercado Pago, intento anterior aún pendiente: se pregunta a Mercado Pago; si ya se pagó va a la confirmación,
 *   y si no, ese pedido se cierra (su página de pago caduca) y se sigue como un pedido fallido. Así cada pedido
 *   tiene una sola preferencia y un pago atrasado nunca queda sin dueño.
 * - Si ya estaba cerrado como `payment_failed` (stock liberado) se crea un pedido nuevo con las mismas joyas,
 *   revalidando precios y stock; el fallido queda como registro. Se paga con el mismo medio si se sigue ofreciendo,
 *   o con el primero disponible.
 */
export async function retryPayment(orderNumber: string): Promise<RetryResult> {
  const fail = (message: string): RetryResult => ({ ok: false, message });
  if (!isOrderNumber(orderNumber)) return fail("No encontramos ese pedido.");
  const limited = rateLimit(`retry:${await clientKey()}`, 8, 10 * 60_000);
  if (!limited.ok) return fail("Hiciste varios intentos seguidos. Espera unos minutos y vuelve a intentarlo.");

  let order = await getOrder(orderNumber);
  if (!order || (order.payment.provider !== "webpay" && order.payment.provider !== "mercadopago") || !(await canViewOrder(order))) {
    return fail("No encontramos ese pedido.");
  }
  const offered = offeredPaymentIds();
  const provider = offered.find((id) => id === order?.payment.provider) ?? offered[0];
  if (!provider) return fail("Por ahora no podemos recibir pagos en línea. Escríbenos y coordinamos tu compra.");

  try {
    if (order.status === "pending_payment" && order.payment.provider === "mercadopago") {
      // ¿El intento anterior se pagó y aún no lo vimos? Evita cobrar dos veces. Si no, se cierra antes de crear otro.
      let settled: Awaited<ReturnType<typeof settleOrder>>;
      try {
        settled = await settleOrder(order, { closeIfUnpaid: true, note: "La clienta pidió reintentar el pago." });
      } catch (error) {
        console.error("[checkout] no se pudo consultar a Mercado Pago antes de reintentar", orderNumber, error instanceof Error ? error.message : "");
        return fail("No pudimos verificar tu pago anterior con Mercado Pago. Espera unos minutos y vuelve a intentarlo.");
      }
      if (settled.notify) after(() => notifyOrderPaid(orderNumber));
      if (settled.result === "paid") return { ok: true, orderNumber, redirect: { url: confirmationUrl(orderNumber) } };
      if (settled.result !== "closed") return fail("Estamos verificando tu pago anterior. Espera unos minutos antes de volver a pagar.");
      order = (await getOrder(orderNumber)) ?? order;
    }

    if (order.status === "pending_payment") {
      // ¿El intento anterior se pagó y aún no lo vimos? Evita cobrar dos veces.
      if (order.payment.token) {
        const prev = await getTransactionStatus(order.payment.token).catch(() => null);
        if (prev && isApproved(prev)) {
          await reconcilePendingOrders({ force: true, olderThanMinutes: 0 });
          return { ok: true, orderNumber, redirect: { url: confirmationUrl(orderNumber) } };
        }
      }
      // Webpay dejó de ofrecerse (p. ej. solo queda Mercado Pago): el intento pendiente no se reutiliza.
      if (provider !== "webpay") return fail("Este pedido ya no admite pagos con Webpay. Vuelve a tu bolsa para comprar con otro medio de pago.");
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
      payment: { provider },
      newsletterOptIn: order.newsletterOptIn,
      // Conserva la vendedora del intento anterior; si no tenía, intenta resolverla de nuevo.
      attribution: order.attribution ?? (await sellerAttribution()),
    });
    await auditPayment(`${provider}.retry`, created.orderNumber, { previous: orderNumber });
    await rememberOrder(created.orderNumber);
    const result = await beginPayment(created);
    return result.ok ? { ok: true, orderNumber: created.orderNumber, redirect: result.redirect } : fail(result.message);
  } catch (error) {
    if (error instanceof OutOfStockError) return fail("Una de las joyas se agotó. Revisa tu bolsa.");
    console.error("[checkout] retryPayment falló", orderNumber, error instanceof Error ? error.message : "");
    return fail(GENERIC);
  }
}
