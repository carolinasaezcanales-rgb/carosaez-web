/**
 * Orquestación del cobro con Mercado Pago (Checkout Pro), espejo de `flow.ts` (Webpay): crear la preferencia,
 * procesar el retorno del navegador, los avisos (webhook) y la reconciliación de pedidos colgados.
 *
 * Reglas:
 *  - Nunca se confía en lo que llega por URL o por el cuerpo de un aviso: de ahí solo sale QUÉ consultar. El pago se
 *    lee de Mercado Pago con nuestra credencial y `assessPayment` decide (aprobado, monto, moneda, cuenta, pedido).
 *  - Idempotente: el mismo aviso dos veces, o retorno y webhook a la vez, no marcan dos veces (bloqueo optimista de
 *    `markPaidDetailed`), no duplican correos (`paidNotifiedAt`) ni liberan stock dos veces (`setOrderStatus`).
 *  - Un pago aprobado que no se puede honrar (pedido cerrado, pago duplicado, monto distinto) se devuelve solo.
 *    Un pago de un pedido que no existe en ESTA base no se toca: puede ser de otro ambiente con la misma cuenta.
 *  - Un pedido solo se cierra por impago después de preguntarle a Mercado Pago; al cerrarlo se caduca su preferencia
 *    para que ya no se pueda pagar.
 */
import { formatPrice } from "@/lib/format";
import { serverEnv } from "@/server/env";
import { auditPayment } from "@/server/payments/audit";
import {
  createPreference,
  expirePreference,
  getAccountId,
  getPayment,
  refundPayment,
  searchPaymentsByReference,
  type Refund,
} from "@/server/payments/mercadopago";
import {
  assessPayment,
  buildPreference,
  canCloseUnpaid,
  isOrderReference,
  paymentRecord,
  paymentsForOrder,
  preferenceIdempotencyKey,
  refundIdempotencyKey,
  sameText,
  type MpPayment,
  type RefundReason,
  type ReturnParams,
} from "@/server/payments/mercadopago-rules";
import { consumeDiscount } from "@/server/repos/discounts";
import { isRevenueStatus } from "@/server/repos/domain";
import { InvalidTransitionError } from "@/server/repos/errors";
import { addOrderNote, attachPayment, getOrder, markPaidDetailed, setOrderStatus } from "@/server/repos/orders";
import type { Order } from "@/server/types";

const ACTOR = "system:mercadopago";
const describe = (error: unknown) => (error instanceof Error ? error.message : "");

/* ——————————————————————— Inicio del pago ——————————————————————— */

/** Crea la preferencia del pedido (monto = `order.total`), la guarda en el pedido y devuelve a dónde enviar a la clienta. */
export async function startMercadoPago(order: Order): Promise<{ url: string }> {
  const body = buildPreference(order, serverEnv.appUrl);
  const created = await createPreference(body, preferenceIdempotencyKey(order.orderNumber));
  try {
    await attachPayment(order.orderNumber, { provider: "mercadopago", preferenceId: created.id, preferenceExpiresAt: body.expiration_date_to });
  } catch (error) {
    // Sin la preferencia guardada no podríamos reconocer el retorno: que nadie alcance a pagarla.
    await expirePreference(created.id).catch(() => undefined);
    throw error;
  }
  await auditPayment("mercadopago.create", order.orderNumber, { amount: order.total, preferenceId: created.id, expiresAt: body.expiration_date_to });
  return { url: created.initPoint };
}

/* ——————————————————————— Notas, devolución y cierre ——————————————————————— */

/** Deja constancia en el historial del pedido (visible en el admin), una sola vez por texto. Nunca lanza. */
async function noteOnce(orderNumber: string, note: string) {
  try {
    const order = await getOrder(orderNumber);
    if (!order || order.timeline.some((entry) => entry.note === note)) return;
    await addOrderNote(orderNumber, note, ACTOR);
  } catch (error) {
    console.error("[pagos] no se pudo anotar en el pedido", orderNumber, describe(error));
  }
}

const REFUND_WHY: Record<RefundReason, string> = {
  amount_mismatch: "el monto no coincide con el pedido",
  currency_mismatch: "la moneda no coincide con el pedido",
  partially_refunded: "el pago llegó con una devolución parcial",
  duplicate: "pago duplicado: el pedido ya estaba pagado",
  order_closed: "el pedido ya estaba cerrado y su stock liberado",
};

/** Devuelve el pago completo. `false` si no se pudo: queda en el log, la auditoría y el historial para hacerlo a mano. */
async function autoRefund(payment: MpPayment, orderNumber: string, reason: RefundReason): Promise<boolean> {
  const amount = formatPrice(payment.transactionAmount);
  const why = REFUND_WHY[reason];
  const done = async (meta: Record<string, unknown>) => {
    await auditPayment("mercadopago.refund.auto", orderNumber, { reason, paymentId: payment.id, amount: payment.transactionAmount, ...meta });
    await noteOnce(orderNumber, `Mercado Pago: se devolvió automáticamente el pago ${payment.id} por ${amount} (${why}).`);
    return true;
  };
  try {
    const refund = await refundPayment(payment.id, refundIdempotencyKey(payment.id, Date.now()));
    return await done({ refundId: refund.id });
  } catch (error) {
    // ¿Ya lo devolvió otra petición en paralelo (retorno y webhook a la vez)?
    const fresh = await getPayment(payment.id).catch(() => null);
    if (fresh?.status === "refunded") return done({ alreadyRefunded: true });
    console.error("[pagos] ALERTA devolución automática en Mercado Pago falló", orderNumber, payment.id, reason, describe(error));
    await auditPayment("mercadopago.refund.auto.failed", orderNumber, { reason, paymentId: payment.id, amount: payment.transactionAmount });
    await noteOnce(orderNumber, `ATENCIÓN: no se pudo devolver automáticamente el pago ${payment.id} de Mercado Pago por ${amount} (${why}). Devuélvelo desde el panel de Mercado Pago.`);
    return false;
  }
}

/**
 * Cierra un pedido que no se pagó: primero caduca la preferencia (para que su página de pago deje de cobrar) y luego
 * lo pasa a `payment_failed`, que libera el stock en la misma transacción. `false` si ya no estaba pendiente.
 */
async function closeUnpaid(order: Order, note: string): Promise<boolean> {
  if (order.payment.preferenceId) {
    await expirePreference(order.payment.preferenceId).catch((error) =>
      console.warn("[pagos] no se pudo caducar la preferencia de Mercado Pago", order.orderNumber, describe(error)),
    );
  }
  try {
    const current = await getOrder(order.orderNumber);
    if (!current || current.status !== "pending_payment") return false;
    await setOrderStatus(order.orderNumber, "payment_failed", note, ACTOR);
    return true;
  } catch (error) {
    if (error instanceof InvalidTransitionError) return false; // se pagó o se cerró en paralelo
    throw error;
  }
}

/* ——————————————————————— Un pago ——————————————————————— */

export type Settlement = {
  /**
   * paid: este pago pagó el pedido (ahora o antes) · refunded: se devolvió · rejected / pending: sin cambios ·
   * reversed: el pago del pedido fue devuelto o disputado fuera de la tienda · ignored: no es asunto nuestro ·
   * error: quedó algo por hacer (reintentar).
   */
  outcome: "paid" | "refunded" | "rejected" | "pending" | "reversed" | "ignored" | "error";
  /** Pedido al que pertenece el pago, según Mercado Pago (no según la URL). */
  orderNumber?: string;
  /** Hay que enviar los correos de pedido pagado (idempotente). */
  notify?: boolean;
  reason?: string;
};

async function acceptPayment(order: Order, payment: MpPayment, source: string): Promise<Settlement> {
  const orderNumber = order.orderNumber;
  let result: Awaited<ReturnType<typeof markPaidDetailed>>;
  try {
    result = await markPaidDetailed(orderNumber, paymentRecord(payment));
  } catch (error) {
    if (error instanceof InvalidTransitionError) {
      // El pedido se cerró (venció, se canceló) justo mientras llegaba el pago: ya no se puede honrar.
      const refunded = await autoRefund(payment, orderNumber, "order_closed");
      return { outcome: refunded ? "refunded" : "error", orderNumber, reason: "order_closed" };
    }
    // Cobro aprobado y pedido sin marcar: no se devuelve; el webhook y la reconciliación lo reintentan.
    console.error("[pagos] ALERTA pago de Mercado Pago aprobado pero markPaid falló", orderNumber, payment.id, describe(error));
    await auditPayment("mercadopago.markpaid.failed", orderNumber, { paymentId: payment.id });
    return { outcome: "error", orderNumber };
  }
  if (result.order.payment.paymentId !== payment.id) {
    // Otro pago ganó la carrera y es el que pagó el pedido: este es un cobro duplicado.
    const refunded = await autoRefund(payment, orderNumber, "duplicate");
    return { outcome: refunded ? "refunded" : "error", orderNumber, reason: "duplicate" };
  }
  if (result.changed) {
    // El uso del código de descuento se cuenta una sola vez: solo en la llamada que realmente marcó el pago.
    if (order.discount) await consumeDiscount(order.discount.code).catch(() => undefined);
    await auditPayment("mercadopago.paid", orderNumber, {
      paymentId: payment.id,
      amount: payment.transactionAmount,
      paymentType: payment.paymentTypeId,
      installments: payment.installments,
      source,
    });
  }
  return { outcome: "paid", orderNumber, notify: true };
}

/** El pago que pagó un pedido vigente aparece devuelto, con contracargo o en disputa: aviso para el equipo. */
async function flagReversed(order: Order, payment: MpPayment) {
  if (order.payment.paymentId !== payment.id || !isRevenueStatus(order.status)) return;
  const note = `ATENCIÓN: Mercado Pago informa que el pago ${payment.id} de este pedido quedó en estado «${payment.status}». Revisa el pedido antes de despachar.`;
  if (order.timeline.some((entry) => entry.note === note)) return; // ya avisado (Mercado Pago repite los avisos)
  console.error("[pagos] ALERTA el pago de un pedido vigente fue devuelto o disputado en Mercado Pago", order.orderNumber, payment.id, payment.status);
  await auditPayment("mercadopago.payment.reversed", order.orderNumber, { paymentId: payment.id, status: payment.status });
  await noteOnce(order.orderNumber, note);
}

/** Aplica sobre el pedido la decisión de `assessPayment` para un pago leído de Mercado Pago. */
export async function settlePayment(payment: MpPayment, source: "return" | "webhook" | "reconcile"): Promise<Settlement> {
  const accountId = await getAccountId();
  const order = isOrderReference(payment.externalReference) ? await getOrder(payment.externalReference) : null;
  const verdict = assessPayment(order, payment, accountId);
  const orderNumber = order?.orderNumber;
  // Señal temprana si Mercado Pago deja de informar el cobrador: el pago se juzga igual, pero conviene saberlo.
  if (payment.collectorId === undefined) console.warn("[pagos] Mercado Pago no informó el cobrador del pago", payment.id, payment.status);

  if (verdict.action === "none") {
    if (verdict.reason === "rejected") return { outcome: "rejected", orderNumber, reason: payment.statusDetail };
    if (verdict.reason === "pending") return { outcome: "pending", orderNumber };
    if (verdict.reason === "reversed") {
      if (order) await flagReversed(order, payment);
      return { outcome: "reversed", orderNumber };
    }
    if (payment.status === "approved" && (verdict.reason === "unknown_order" || verdict.reason === "other_provider")) {
      // Dinero en la cuenta con forma de pedido nuestro, pero sin pedido de Mercado Pago en esta base: no se devuelve a ciegas.
      console.error("[pagos] ALERTA pago aprobado de Mercado Pago sin pedido asociado en esta base", payment.id, payment.externalReference, verdict.reason);
    }
    return { outcome: "ignored", reason: verdict.reason };
  }
  if (!order || !orderNumber) return { outcome: "ignored", reason: "unknown_order" };

  if (verdict.action === "already_paid") return { outcome: "paid", orderNumber, notify: isRevenueStatus(order.status) };

  if (verdict.action === "refund") {
    const refunded = await autoRefund(payment, orderNumber, verdict.reason);
    if (verdict.closeOrder) await closeUnpaid(order, "El pago recibido en Mercado Pago no coincide con el pedido; se devolvió el cargo.");
    return { outcome: refunded ? "refunded" : "error", orderNumber, reason: verdict.reason };
  }

  return acceptPayment(order, payment, source);
}

/** Lee el pago de Mercado Pago y lo aplica. Un id que no existe (o no es de la cuenta) no hace nada. */
export async function settlePaymentById(paymentId: string, source: "return" | "webhook" | "reconcile"): Promise<Settlement> {
  const payment = await getPayment(paymentId);
  if (!payment) return { outcome: "ignored", reason: "unknown_payment" };
  return settlePayment(payment, source);
}

/* ——————————————————————— Un pedido pendiente ——————————————————————— */

/** paid: quedó pagado · closed: quedó cerrado sin pago · waiting: hay algo sin resolver, se reintenta · unpaid: sin pago y aún dentro del plazo. */
export type OrderSettlement = { result: "paid" | "closed" | "waiting" | "unpaid"; notify: boolean };

/**
 * Pregunta a Mercado Pago por los pagos del pedido (búsqueda por `external_reference`) y lo deja al día:
 * el primer pago aprobado lo paga, los demás se devuelven. Sin pago, lo cierra solo si `closeIfUnpaid`.
 * Lanza si Mercado Pago no responde: en ese caso el pedido NO se toca.
 */
export async function settleOrder(order: Order, options: { closeIfUnpaid: boolean; note: string }): Promise<OrderSettlement> {
  const accountId = await getAccountId();
  const found = paymentsForOrder(await searchPaymentsByReference(order.orderNumber), order.orderNumber, accountId);
  let notify = false;
  let unresolved = found.unsettled;
  for (const candidate of found.approved) {
    // La búsqueda puede venir atrasada: cada pago se vuelve a leer por id antes de decidir.
    const settled = await settlePaymentById(candidate.id, "reconcile");
    if (settled.notify) notify = true;
    if (settled.outcome === "error" || settled.outcome === "pending") unresolved = true;
  }

  const current = (await getOrder(order.orderNumber)) ?? order;
  if (current.status !== "pending_payment") return { result: isRevenueStatus(current.status) ? "paid" : "closed", notify };
  if (unresolved) return { result: "waiting", notify };
  if (!options.closeIfUnpaid) return { result: "unpaid", notify };

  if (await closeUnpaid(current, options.note)) {
    await auditPayment("mercadopago.closed.unpaid", order.orderNumber, { note: options.note });
    return { result: "closed", notify };
  }
  const after = await getOrder(order.orderNumber);
  return { result: after && isRevenueStatus(after.status) ? "paid" : "closed", notify };
}

/**
 * Para `reconcilePendingOrders`: paga el pedido si hay un pago aprobado; lo cierra solo cuando ya venció su plazo
 * para pagar (preferencia + margen), aunque la pasada sea forzada.
 */
export async function reconcileMercadoPagoOrder(order: Order, now = Date.now()): Promise<OrderSettlement> {
  return settleOrder(order, {
    closeIfUnpaid: canCloseUnpaid(order, now),
    note: "Pago no completado (venció el plazo para pagar en Mercado Pago).",
  });
}

/* ——————————————————————— Retorno del navegador ——————————————————————— */

export type ReturnOutcome = {
  /** Ruta interna a la que redirigir. */
  to: string;
  /** Pedido que este navegador demostró que es suyo: la ruta le deja la cookie firmada. */
  orderNumber?: string;
  /** true cuando hay que notificar (correos) tras responder. */
  notify?: boolean;
};

const confirmationUrl = (orderNumber: string) => `/checkout/confirmacion?pedido=${orderNumber}`;
const failedUrl = (reason: string, orderNumber?: string) =>
  `/checkout/pago-fallido?${orderNumber ? `pedido=${orderNumber}&` : ""}motivo=${reason}`;

/**
 * Resuelve el retorno desde Mercado Pago a una redirección.
 * La cookie del pedido solo se entrega si la URL trae el id de la preferencia guardada en el pedido (un valor que
 * solo conoce el navegador al que se lo dimos): conocer un número de pedido o un id de pago no basta.
 */
export async function processMercadoPagoReturn(params: ReturnParams): Promise<ReturnOutcome> {
  let reason: "anulado" | "rechazado" = "anulado";
  let rejection: string | undefined;

  if (params.paymentId) {
    let settled: Settlement;
    try {
      settled = await settlePaymentById(params.paymentId, "return");
    } catch (error) {
      console.error("[pagos] no se pudo verificar el pago de Mercado Pago", describe(error));
      return { to: failedUrl("verificando") };
    }
    if (settled.outcome === "rejected") {
      reason = "rechazado";
      rejection = settled.reason;
    } else if (!(settled.outcome === "ignored" && settled.reason === "unknown_payment")) {
      const order = settled.orderNumber ? await getOrder(settled.orderNumber) : null;
      if (!order) return { to: failedUrl("error") };
      const mine = sameText(order.payment.preferenceId, params.preferenceId) ? order.orderNumber : undefined;
      if (settled.outcome === "paid") return { to: confirmationUrl(order.orderNumber), orderNumber: mine, notify: settled.notify };
      // Duplicado devuelto: el pedido ya estaba pagado por otro pago.
      if (settled.outcome === "refunded" && settled.reason === "duplicate") return { to: confirmationUrl(order.orderNumber), orderNumber: mine, notify: true };
      if (settled.outcome === "refunded") return { to: failedUrl("expirado", mine), orderNumber: mine };
      if (settled.outcome === "pending" || settled.outcome === "error") return { to: failedUrl("verificando", mine), orderNumber: mine };
      if (settled.outcome === "reversed") {
        // El pago ya figura devuelto (típico: el webhook llegó antes que el navegador y lo devolvió). Si el pedido
        // está vigente (lo pagó otro pago) va a su confirmación; si no, se le explica que el cargo se devolvió.
        if (isRevenueStatus(order.status)) return { to: confirmationUrl(order.orderNumber), orderNumber: mine };
        return { to: failedUrl("expirado", mine), orderNumber: mine };
      }
      return { to: failedUrl("error") };
    }
  }

  // Volvió sin un pago aprobado: canceló, cerró el formulario o le rechazaron la tarjeta.
  const order = params.externalReference ? await getOrder(params.externalReference) : null;
  if (!order || order.payment.provider !== "mercadopago" || !sameText(order.payment.preferenceId, params.preferenceId)) {
    return { to: failedUrl(reason) };
  }
  const orderNumber = order.orderNumber;
  if (order.status !== "pending_payment") {
    if (isRevenueStatus(order.status)) return { to: confirmationUrl(orderNumber), orderNumber, notify: true };
    return { to: failedUrl(reason, orderNumber), orderNumber };
  }

  // Antes de cerrarlo: ¿hay un pago aprobado que la URL no trae? Si Mercado Pago no responde, el pedido no se toca.
  let settled: OrderSettlement;
  try {
    settled = await settleOrder(order, {
      closeIfUnpaid: true,
      note:
        reason === "rechazado"
          ? `Pago rechazado en Mercado Pago${rejection ? ` (${rejection})` : ""}; la clienta volvió a la tienda.`
          : "La clienta volvió de Mercado Pago sin pagar.",
    });
  } catch (error) {
    console.error("[pagos] no se pudo consultar a Mercado Pago al volver sin pago", orderNumber, describe(error));
    return { to: failedUrl("verificando", orderNumber), orderNumber };
  }
  if (settled.result === "paid") return { to: confirmationUrl(orderNumber), orderNumber, notify: true };
  if (settled.result === "waiting" || settled.result === "unpaid") return { to: failedUrl("verificando", orderNumber), orderNumber };
  await auditPayment(`mercadopago.return.${reason}`, orderNumber, rejection ? { statusDetail: rejection } : undefined);
  return { to: failedUrl(reason, orderNumber), orderNumber };
}

/* ——————————————————————— Aviso (webhook) ——————————————————————— */

/**
 * Procesa el aviso de un pago. `ok: false` = quedó algo por hacer (responder 5xx para que Mercado Pago reintente).
 * Un pago rechazado NO cierra el pedido: la clienta sigue en Mercado Pago y puede pagar con otra tarjeta.
 * Lanza si Mercado Pago o la base no responden.
 */
export async function processMercadoPagoWebhook(paymentId: string): Promise<{ ok: boolean; notifyOrder?: string }> {
  const settled = await settlePaymentById(paymentId, "webhook");
  return { ok: settled.outcome !== "error", notifyOrder: settled.notify ? settled.orderNumber : undefined };
}

/* ——————————————————————— Devolución pedida por el equipo (admin) ——————————————————————— */

/** Devuelve completo el pago que pagó el pedido. Si ya estaba devuelto en Mercado Pago, lo informa en vez de fallar. */
export async function refundMercadoPagoOrder(order: Order): Promise<Refund & { alreadyRefunded?: boolean }> {
  const paymentId = order.payment.paymentId;
  if (order.payment.provider !== "mercadopago" || !paymentId) throw new Error("El pedido no tiene un pago de Mercado Pago que devolver.");
  try {
    return await refundPayment(paymentId, refundIdempotencyKey(paymentId, Date.now()));
  } catch (error) {
    const fresh = await getPayment(paymentId).catch(() => null);
    if (fresh?.status === "refunded") return { id: "", amount: fresh.refundedAmount || fresh.transactionAmount, status: "approved", alreadyRefunded: true };
    throw error;
  }
}
