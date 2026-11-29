"use server";

import { z } from "zod";
import { deliveryEstimate } from "@/components/checkout/delivery";
import { formatPrice } from "@/lib/format";
import { auditLog } from "@/server/admin/audit";
import { requireAdmin } from "@/server/auth/admin";
import { sendMail } from "@/server/mail";
import { MercadoPagoError } from "@/server/payments/mercadopago";
import { refundMercadoPagoOrder } from "@/server/payments/mercadopago-flow";
import { WebpayError, refund as webpayRefund } from "@/server/payments/webpay";
import { notifyOrderPaid, reconcilePendingOrders } from "@/server/payments/flow";
import { canTransition } from "@/server/repos/domain";
import { RepoError } from "@/server/repos/errors";
import {
  addOrderNote,
  attachShipment,
  getOrder,
  markPaid,
  setInternalNotes,
  setOrderStatus,
} from "@/server/repos/orders";
import { createShipment, trackShipment } from "@/server/shipping";
import { trackingUrl as bluexTrackingUrl } from "@/server/shipping/bluex";
import { trackingUrl as chilexpressTrackingUrl } from "@/server/shipping/chilexpress";
import type { Order, OrderStatus } from "@/server/types";

export type ActionResult = { ok: boolean; error?: string; message?: string; warning?: string };

const orderNumberSchema = z.string().regex(/^CS-[0-9A-Z]{6}$/);
const statusSchema = z.enum([
  "pending_payment", "payment_failed", "paid", "preparing", "shipped", "delivered", "cancelled", "refunded",
]);

function fail(error: unknown): ActionResult {
  if (error instanceof RepoError || error instanceof WebpayError || error instanceof MercadoPagoError) return { ok: false, error: error.message };
  if (error instanceof z.ZodError) return { ok: false, error: "Datos inválidos." };
  console.error("[admin-orders]", error instanceof Error ? error.message : "error");
  return { ok: false, error: error instanceof Error ? error.message : "No pudimos completar la acción." };
}

const nowIso = () => new Date().toISOString();

/** Envía el correo de despacho / entrega y deja constancia en el historial. */
async function mailStatus(kind: "order_shipped" | "order_delivered", orderNumber: string, actor: string): Promise<string | null> {
  const order = await getOrder(orderNumber);
  if (!order) return "No se encontró el pedido para enviar el correo.";
  const res = await sendMail(kind, order.customer.email, { order, etaText: deliveryEstimate(order.shipment) }, { tags: { orderNumber } });
  if (res.ok) {
    await addOrderNote(orderNumber, `Correo de ${kind === "order_shipped" ? "despacho" : "entrega"} enviado a ${order.customer.email}`, actor).catch(() => undefined);
    return null;
  }
  const reason = res.blocked ? "bloqueado en local (destinatario fuera de la lista de prueba)" : (res.error ?? "error desconocido");
  await addOrderNote(orderNumber, `No se pudo enviar el correo de ${kind === "order_shipped" ? "despacho" : "entrega"}: ${reason}`, actor).catch(() => undefined);
  return `El estado cambió, pero el correo no salió: ${reason}.`;
}

/** Devuelve el dinero por la pasarela del pedido (Webpay o Mercado Pago), si corresponde. Lanza si la pasarela rechaza. */
async function refundPayment(order: Order, actor: string): Promise<{ manual: boolean; detail: string; gateway?: string }> {
  if (order.payment.provider === "webpay" && order.payment.token) {
    const r = await webpayRefund(order.payment.token, order.total);
    if (r.responseCode !== 0) throw new WebpayError(`Transbank no aceptó la anulación (código ${r.responseCode}).`, "gateway");
    const kind = r.type === "REVERSED" ? "reversa" : "anulación";
    await auditLog(actor, "order.refund.webpay", "order", order.orderNumber, { type: r.type, amount: r.nullifiedAmount });
    return { manual: false, gateway: "Webpay", detail: `Reembolso por Webpay (${kind}, $${r.nullifiedAmount.toLocaleString("es-CL")})` };
  }
  if (order.payment.provider === "mercadopago" && order.payment.paymentId) {
    // Devolución total del pago que pagó el pedido (el dinero vuelve al mismo medio de pago).
    const paymentId = order.payment.paymentId;
    const r = await refundMercadoPagoOrder(order);
    await auditLog(actor, "order.refund.mercadopago", "order", order.orderNumber, { paymentId, refundId: r.id, amount: r.amount, alreadyRefunded: r.alreadyRefunded });
    const amount = Number.isFinite(r.amount) ? `, ${formatPrice(r.amount)}` : "";
    return {
      manual: false,
      gateway: "Mercado Pago",
      detail: r.alreadyRefunded ? `El pago ${paymentId} ya estaba devuelto en Mercado Pago` : `Reembolso por Mercado Pago (pago ${paymentId}${amount})`,
    };
  }
  return { manual: true, detail: "Reembolso manual: devuelve el dinero a la clienta por el mismo medio de pago." };
}

export async function changeOrderStatus(
  orderNumberInput: string,
  statusInput: OrderStatus,
  opts: { note?: string; refundPayment?: boolean } = {},
): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const orderNumber = orderNumberSchema.parse(orderNumberInput);
    const status = statusSchema.parse(statusInput);
    const order = await getOrder(orderNumber);
    if (!order) return { ok: false, error: "El pedido no existe." };
    if (!canTransition(order.status, status)) {
      return { ok: false, error: `No se puede pasar de «${order.status}» a «${status}».` };
    }
    if (status === "paid") return { ok: false, error: "Para marcar un pago usa «Confirmar pago»." };
    if (status === "refunded") return refundOrder(orderNumber, opts.note);

    let note = opts.note?.trim() || undefined;
    let warning: string | undefined;
    if (status === "cancelled" && opts.refundPayment && ["paid", "preparing"].includes(order.status)) {
      const r = await refundPayment(order, admin.email);
      note = [note, r.detail].filter(Boolean).join(" · ");
      if (r.manual) warning = r.detail;
    }
    await setOrderStatus(orderNumber, status, note, admin.email);
    await auditLog(admin.email, `order.${status}`, "order", orderNumber, { from: order.status });
    if (status === "shipped") warning = (await mailStatus("order_shipped", orderNumber, admin.email)) ?? warning;
    if (status === "delivered") warning = (await mailStatus("order_delivered", orderNumber, admin.email)) ?? warning;
    return { ok: true, message: "Estado actualizado.", warning };
  } catch (error) {
    return fail(error);
  }
}

export async function refundOrder(orderNumberInput: string, note?: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const orderNumber = orderNumberSchema.parse(orderNumberInput);
    const order = await getOrder(orderNumber);
    if (!order) return { ok: false, error: "El pedido no existe." };
    if (!canTransition(order.status, "refunded")) {
      return { ok: false, error: "Este pedido no admite reembolso en su estado actual. Cancélalo si aún no se despacha." };
    }
    const r = await refundPayment(order, admin.email);
    const text = [note?.trim(), r.detail].filter(Boolean).join(" · ");
    await setOrderStatus(orderNumber, "refunded", text, admin.email);
    await auditLog(admin.email, "order.refunded", "order", orderNumber, { manual: r.manual });
    return { ok: true, message: r.manual ? "Marcado como reembolsado." : `Reembolso realizado en ${r.gateway ?? "la pasarela"}.`, warning: r.manual ? r.detail : undefined };
  } catch (error) {
    return fail(error);
  }
}

/** Confirma una transferencia recibida: marca pagado y dispara correos (idempotente). */
export async function confirmTransferPaid(orderNumberInput: string, reference?: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const orderNumber = orderNumberSchema.parse(orderNumberInput);
    const order = await getOrder(orderNumber);
    if (!order) return { ok: false, error: "El pedido no existe." };
    if (order.payment.provider !== "transferencia") return { ok: false, error: "Solo las transferencias se confirman a mano." };
    await markPaid(orderNumber, {
      provider: "transferencia",
      transactionDate: nowIso(),
      authorizationCode: reference?.trim() || undefined,
    });
    await addOrderNote(orderNumber, `Transferencia confirmada por ${admin.email}${reference ? ` (ref. ${reference.trim()})` : ""}`, admin.email).catch(() => undefined);
    await auditLog(admin.email, "order.transfer_paid", "order", orderNumber, { reference });
    await notifyOrderPaid(orderNumber);
    return { ok: true, message: "Pago confirmado y correo de confirmación enviado." };
  } catch (error) {
    return fail(error);
  }
}

/** Reintenta la verificación de los pagos pendientes con Transbank y Mercado Pago. */
export async function retryWebpayVerification(): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const r = await reconcilePendingOrders({ force: true, olderThanMinutes: 0 });
    await auditLog(admin.email, "payments.reconcile", "orders", "pending", r);
    return { ok: true, message: `Revisados ${r.checked}: ${r.paid} pagados, ${r.failed} fallidos.` };
  } catch (error) {
    return fail(error);
  }
}

export async function resendConfirmation(orderNumberInput: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const orderNumber = orderNumberSchema.parse(orderNumberInput);
    const order = await getOrder(orderNumber);
    if (!order) return { ok: false, error: "El pedido no existe." };
    if (!["paid", "preparing", "shipped", "delivered"].includes(order.status)) {
      return { ok: false, error: "Solo se reenvía la confirmación de pedidos pagados." };
    }
    const res = await sendMail("order_confirmation", order.customer.email, { order, etaText: deliveryEstimate(order.shipment) }, { tags: { orderNumber } });
    if (!res.ok) {
      return { ok: false, error: res.blocked ? "En local solo se puede enviar a la lista de prueba." : (res.error ?? "No se pudo enviar el correo.") };
    }
    await addOrderNote(orderNumber, `Confirmación reenviada a ${order.customer.email}`, admin.email).catch(() => undefined);
    await auditLog(admin.email, "order.resend_confirmation", "order", orderNumber);
    return { ok: true, message: `Confirmación enviada a ${order.customer.email}.` };
  } catch (error) {
    return fail(error);
  }
}

export async function saveInternalNote(orderNumberInput: string, notes: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    await setInternalNotes(orderNumberSchema.parse(orderNumberInput), notes, admin.email);
    return { ok: true, message: "Notas guardadas." };
  } catch (error) {
    return fail(error);
  }
}

export async function addTimelineNote(orderNumberInput: string, note: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    await addOrderNote(orderNumberSchema.parse(orderNumberInput), note, admin.email);
    return { ok: true, message: "Nota agregada al historial." };
  } catch (error) {
    return fail(error);
  }
}

/**
 * Crea el envío con el transportista elegido por la clienta (o registra un seguimiento manual).
 * Con `markShipped` pasa el pedido a «enviado» y avisa por correo.
 */
export async function createOrderShipment(
  orderNumberInput: string,
  opts: { manualTracking?: string; markShipped?: boolean } = {},
): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const orderNumber = orderNumberSchema.parse(orderNumberInput);
    let order = await getOrder(orderNumber);
    if (!order) return { ok: false, error: "El pedido no existe." };
    if (!["paid", "preparing"].includes(order.status)) {
      return { ok: false, error: "Solo se crean envíos de pedidos pagados o en preparación." };
    }
    const manual = opts.manualTracking?.trim();
    let message = "Envío creado.";
    let warning: string | undefined;

    if (order.status === "paid") {
      order = await setOrderStatus(orderNumber, "preparing", "Preparación iniciada al crear el envío", admin.email);
    }

    if (manual) {
      const carrier = order.shipment.carrier;
      const url = carrier === "chilexpress" ? chilexpressTrackingUrl(manual) : carrier === "bluex" ? bluexTrackingUrl(manual) : undefined;
      await attachShipment(orderNumber, { trackingNumber: manual, trackingUrl: url, reference: order.shipment.reference ?? manual }, admin.email);
      message = "Seguimiento registrado.";
    } else if (order.shipment.labelUrl && order.shipment.trackingNumber) {
      // Ya hay etiqueta (generada desde el panel «Envío Chilexpress»): no se crea una segunda orden de transporte.
      message = "El envío ya tenía etiqueta.";
    } else {
      const created = await createShipment(order, { carrier: order.shipment.carrier, serviceCode: order.shipment.serviceCode });
      await attachShipment(orderNumber, created, admin.email);
      if (created.reference === "SIMULADO") warning = "Envío SIMULADO: no existe en el transportista (no hay credenciales en este entorno).";
      else if (created.reference === "MANUAL") warning = "Blue Express: genera la etiqueta en app.bluex.cl e ingresa el seguimiento manualmente.";
      message = created.trackingNumber ? `Envío creado: ${created.trackingNumber}.` : "Envío registrado.";
    }
    await auditLog(admin.email, "order.shipment_created", "order", orderNumber, { manual: Boolean(manual) });

    if (opts.markShipped) {
      const after = await getOrder(orderNumber);
      if (after && after.status === "preparing") {
        await setOrderStatus(orderNumber, "shipped", "Pedido despachado", admin.email);
        warning = (await mailStatus("order_shipped", orderNumber, admin.email)) ?? warning;
        message += " Pedido marcado como enviado.";
      }
    }
    return { ok: true, message, warning };
  } catch (error) {
    return fail(error);
  }
}

export type TrackingInfo = { status: string; events: { at: string; text: string }[] };

export async function refreshTracking(
  orderNumberInput: string,
): Promise<{ ok: boolean; error?: string; tracking?: TrackingInfo }> {
  await requireAdmin();
  try {
    const order = await getOrder(orderNumberSchema.parse(orderNumberInput));
    if (!order?.shipment.trackingNumber) return { ok: false, error: "El pedido aún no tiene número de seguimiento." };
    const tracking = await trackShipment(order.shipment.carrier, order.shipment.trackingNumber, { reference: order.shipment.reference });
    return { ok: true, tracking };
  } catch (error) {
    return { ok: false, error: fail(error).error };
  }
}

/** Acción masiva: pasa a «preparando» los pedidos pagados seleccionados. */
export async function bulkSetPreparing(numbers: string[]): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const list = z.array(orderNumberSchema).max(100).parse(numbers);
    let ok = 0;
    const skipped: string[] = [];
    for (const n of list) {
      try {
        await setOrderStatus(n, "preparing", "Preparación iniciada (acción masiva)", admin.email);
        ok++;
      } catch {
        skipped.push(n);
      }
    }
    await auditLog(admin.email, "order.bulk_preparing", "orders", String(ok), { numbers: list });
    return {
      ok: ok > 0,
      message: `${ok} pedido${ok === 1 ? "" : "s"} en preparación.`,
      warning: skipped.length ? `Sin cambios (estado no válido): ${skipped.join(", ")}` : undefined,
      error: ok === 0 ? "Ningún pedido pudo pasar a preparando (deben estar pagados)." : undefined,
    };
  } catch (error) {
    return fail(error);
  }
}
