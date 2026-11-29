/**
 * Reglas PURAS de Mercado Pago (Checkout Pro): sin red, sin base de datos y sin reloj propio (la hora llega como
 * parámetro). Aquí se decide qué se cobra y qué pago se acepta, se devuelve o se ignora; `mercadopago.ts` habla con
 * la API y `mercadopago-flow.ts` aplica las decisiones sobre el pedido.
 * Pruebas: src/server/payments/__tests__/mercadopago.test.ts
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Order } from "@/server/types";

export const MP_CURRENCY = "CLP";
export const MP_RETURN_PATH = "/api/mercadopago/retorno";
export const MP_WEBHOOK_PATH = "/api/mercadopago/webhook";
/** Cómo aparece el cargo en la cartola de la tarjeta. */
export const MP_STATEMENT_DESCRIPTOR = "CAROSAEZ";

/**
 * Plazo para pagar: la preferencia vence a los 30 minutos de creado el pedido, lo mismo que el reconciliador espera
 * a un pedido pendiente antes de cerrarlo (`reconcilePendingOrders`).
 */
export const MP_PAYMENT_WINDOW_MINUTES = 30;
/** Margen tras el vencimiento antes de cerrar un pedido sin pago: cubre un pago en curso y el atraso de la búsqueda. */
export const MP_CLOSE_GRACE_MINUTES = 10;

const ORDER_REFERENCE = /^CS-[0-9A-Z]{4,12}$/;
const NUMERIC_ID = /^\d{1,20}$/;

/** `external_reference` con forma de número de pedido de la tienda. */
export const isOrderReference = (value: unknown): value is string => typeof value === "string" && ORDER_REFERENCE.test(value);
export const isNumericId = (value: unknown): value is string => typeof value === "string" && NUMERIC_ID.test(value);

/* ——————————————————————— Preferencia (lo que se cobra) ——————————————————————— */

export type PreferenceItem = { id: string; title: string; quantity: number; unit_price: number; currency_id: "CLP" };

export type PreferenceBody = {
  items: PreferenceItem[];
  payer: { email: string };
  external_reference: string;
  back_urls: { success: string; failure: string; pending: string };
  auto_return?: "approved";
  notification_url?: string;
  binary_mode: true;
  statement_descriptor: string;
  expires: true;
  expiration_date_from: string;
  expiration_date_to: string;
  metadata: { order_number: string };
};

type OrderForPreference = Pick<Order, "orderNumber" | "createdAt" | "lines" | "shippingPrice" | "total"> & {
  customer: Pick<Order["customer"], "email">;
  shipment: Pick<Order["shipment"], "serviceName">;
};

const positiveInteger = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;

export const itemsTotal = (items: readonly Pick<PreferenceItem, "quantity" | "unit_price">[]) =>
  items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);

/**
 * Ítems de la preferencia. SIEMPRE suman `order.total`: el detalle (joyas + envío) cuando calza exacto; si no
 * (descuento, línea a $0, cualquier diferencia) un solo ítem por el total del pedido.
 */
export function buildPreferenceItems(order: OrderForPreference): PreferenceItem[] {
  if (!positiveInteger(order.total)) throw new Error("Monto del pedido inválido para Mercado Pago.");
  const detailed: PreferenceItem[] = order.lines.map((line) => ({
    id: line.slug.slice(0, 120),
    title: (line.option ? `${line.name} · ${line.option}` : line.name).slice(0, 250),
    quantity: line.quantity,
    unit_price: line.unitPrice,
    currency_id: MP_CURRENCY,
  }));
  if (order.shippingPrice !== 0) {
    detailed.push({
      id: "envio",
      title: `Envío · ${order.shipment.serviceName || "despacho"}`.slice(0, 250),
      quantity: 1,
      unit_price: order.shippingPrice,
      currency_id: MP_CURRENCY,
    });
  }
  const valid = detailed.length > 0 && detailed.every((item) => positiveInteger(item.unit_price) && positiveInteger(item.quantity));
  if (valid && itemsTotal(detailed) === order.total) return detailed;
  return [
    { id: order.orderNumber, title: `Pedido ${order.orderNumber} · Caro Sáez Joyas`, quantity: 1, unit_price: order.total, currency_id: MP_CURRENCY },
  ];
}

/** https y un nombre de dominio público: lo único que Mercado Pago puede alcanzar (webhook) y acepta para `auto_return`. */
export function isPublicHttpsUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || host.includes(":") || host.startsWith("[")) return false; // localhost, IPv6
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false; // IP literal
  return !/(^|\.)(localhost|local|internal|test|invalid|example)$/.test(host);
}

/** Hasta cuándo se puede pagar el pedido en Mercado Pago (ISO). */
export function paymentDeadline(order: Pick<Order, "createdAt">): string {
  return new Date(Date.parse(order.createdAt) + MP_PAYMENT_WINDOW_MINUTES * 60_000).toISOString();
}

/**
 * ¿Ya se puede cerrar por impago? Solo cuando venció el plazo para pagar (el de la preferencia guardada, o el que
 * le habría tocado) más el margen. Antes de eso la clienta todavía puede estar pagando.
 */
export function canCloseUnpaid(order: Pick<Order, "createdAt"> & { payment: Pick<Order["payment"], "preferenceExpiresAt"> }, now: number): boolean {
  const stored = Date.parse(order.payment.preferenceExpiresAt ?? "");
  const deadline = Number.isFinite(stored) ? stored : Date.parse(order.createdAt) + MP_PAYMENT_WINDOW_MINUTES * 60_000;
  // Fechas ilegibles: no se cierra a ciegas.
  if (!Number.isFinite(deadline)) return false;
  return now >= deadline + MP_CLOSE_GRACE_MINUTES * 60_000;
}

/**
 * Cuerpo de la preferencia de Checkout Pro. `appUrl` decide las URL de vuelta:
 *  - `back_urls` siempre (Mercado Pago descarta en silencio las que no son https);
 *  - `auto_return` y `notification_url` solo con un `APP_URL` https público: con http://localhost la API responde
 *    400 `invalid_auto_return`, y un webhook a una dirección privada nunca llegaría.
 */
export function buildPreference(order: OrderForPreference, appUrl: string): PreferenceBody {
  const base = appUrl.replace(/\/+$/, "");
  const back = `${base}${MP_RETURN_PATH}`;
  const reachable = isPublicHttpsUrl(base);
  return {
    items: buildPreferenceItems(order),
    payer: { email: order.customer.email },
    external_reference: order.orderNumber,
    back_urls: { success: back, failure: back, pending: back },
    ...(reachable ? { auto_return: "approved" as const, notification_url: `${base}${MP_WEBHOOK_PATH}?source_news=webhooks` } : {}),
    // Sin estados intermedios: la tarjeta se aprueba o se rechaza en el momento.
    binary_mode: true,
    statement_descriptor: MP_STATEMENT_DESCRIPTOR,
    expires: true,
    expiration_date_from: new Date(Date.parse(order.createdAt)).toISOString(),
    expiration_date_to: paymentDeadline(order),
    metadata: { order_number: order.orderNumber },
  };
}

export const preferenceIdempotencyKey = (orderNumber: string) => `carosaez-pref-${orderNumber}`;

/**
 * Llave de idempotencia de una devolución total. Dos intentos simultáneos (retorno y webhook a la vez) comparten
 * llave; un reintento posterior (el webhook vuelve a llegar más tarde) usa otra, para no quedar pegado a un error anterior.
 * Una devolución total no se puede duplicar: Mercado Pago rechaza devolver más de lo cobrado.
 */
export const refundIdempotencyKey = (paymentId: string, now: number) => `carosaez-refund-${paymentId}-${Math.floor(now / 600_000)}`;

/* ——————————————————————— Pago (lo que informa Mercado Pago) ——————————————————————— */

/** Pago normalizado: solo lo que usamos. Nunca trae el número de tarjeta (solo los últimos 4). */
export type MpPayment = {
  id: string;
  /** approved | rejected | cancelled | pending | in_process | authorized | in_mediation | refunded | charged_back */
  status: string;
  statusDetail?: string;
  externalReference?: string;
  transactionAmount: number;
  refundedAmount: number;
  currencyId?: string;
  collectorId?: string;
  dateCreated?: string;
  dateApproved?: string;
  paymentTypeId?: string;
  paymentMethodId?: string;
  installments?: number;
  authorizationCode?: string;
  cardLast4?: string;
  liveMode?: boolean;
};

const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);
const idText = (value: unknown) => {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return String(value);
  return typeof value === "string" && NUMERIC_ID.test(value) ? value : undefined;
};

export function normalizePayment(raw: unknown): MpPayment | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = idText(r.id);
  const status = text(r.status);
  if (!id || !status) return null;
  // En la cuenta real el cobrador viene en `collector.id` (no hay `collector_id` arriba); se aceptan las dos formas.
  const collector = r.collector && typeof r.collector === "object" ? (r.collector as Record<string, unknown>).id : undefined;
  const card = r.card && typeof r.card === "object" ? (r.card as Record<string, unknown>) : {};
  const last4 = text(card.last_four_digits)?.replace(/\D/g, "").slice(-4);
  return {
    id,
    status,
    statusDetail: text(r.status_detail),
    externalReference: text(r.external_reference),
    transactionAmount: typeof r.transaction_amount === "number" ? r.transaction_amount : Number.NaN,
    refundedAmount: typeof r.transaction_amount_refunded === "number" ? r.transaction_amount_refunded : 0,
    currencyId: text(r.currency_id),
    collectorId: idText(r.collector_id) ?? idText(collector),
    dateCreated: text(r.date_created),
    dateApproved: text(r.date_approved),
    paymentTypeId: text(r.payment_type_id),
    paymentMethodId: text(r.payment_method_id),
    installments: typeof r.installments === "number" && r.installments > 0 ? r.installments : undefined,
    authorizationCode: text(r.authorization_code),
    cardLast4: last4 || undefined,
    liveMode: typeof r.live_mode === "boolean" ? r.live_mode : undefined,
  };
}

/** Datos del pago aprobado que se guardan en el pedido. */
export function paymentRecord(payment: MpPayment): Order["payment"] {
  return {
    provider: "mercadopago",
    paymentId: payment.id,
    authorizationCode: payment.authorizationCode,
    cardLast4: payment.cardLast4,
    paymentType: payment.paymentTypeId,
    paymentMethod: payment.paymentMethodId,
    installments: payment.installments,
    transactionDate: payment.dateApproved ?? payment.dateCreated,
    raw: { status: payment.status, statusDetail: payment.statusDetail, liveMode: payment.liveMode },
  };
}

/* ——————————————————————— Decisión sobre un pago ——————————————————————— */

export type RefundReason = "amount_mismatch" | "currency_mismatch" | "partially_refunded" | "duplicate" | "order_closed";
export type NoActionReason =
  | "foreign_collector" // el pago no es de nuestra cuenta
  | "no_reference" // otra venta de la cuenta (sin número de pedido)
  | "unknown_order" // el pedido no existe en ESTA base
  | "other_provider" // el pedido existe pero no es de Mercado Pago
  | "rejected" // rechazado o cancelado: no cambia nada por sí solo (la clienta puede reintentar con otra tarjeta)
  | "pending" // aún sin resultado
  | "reversed" // devuelto, con contracargo o en disputa
  | "unknown_status";

export type PaymentVerdict =
  /** Aprobado y válido para un pedido pendiente: se marca pagado. */
  | { action: "accept" }
  /** Es el mismo pago que ya pagó el pedido (aviso repetido): nunca mueve dinero. */
  | { action: "already_paid" }
  /** Aprobado pero no se puede honrar: se devuelve. `closeOrder` cuando además hay que cerrar el pedido pendiente. */
  | { action: "refund"; reason: RefundReason; closeOrder: boolean }
  | { action: "none"; reason: NoActionReason };

export type OrderForVerdict = Pick<Order, "orderNumber" | "status" | "total"> & {
  payment: Pick<Order["payment"], "provider" | "paymentId">;
};

const REVENUE: readonly Order["status"][] = ["paid", "preparing", "shipped", "delivered"];

/**
 * Qué hacer con un pago LEÍDO DE MERCADO PAGO (nunca con lo que llega en una URL o en el cuerpo de un aviso).
 * `order` es el pedido cuyo número coincide con `external_reference`, o null si no existe en esta base.
 */
export function assessPayment(order: OrderForVerdict | null, payment: MpPayment, accountId: string): PaymentVerdict {
  // Solo dinero que entró a nuestra cuenta y que corresponde a un pedido de Mercado Pago de esta tienda.
  // (Con el access token también se ven los pagos que la cuenta hizo como COMPRADORA en otros comercios.)
  // Un pago que informa OTRO cobrador se descarta. Uno que no informa cobrador (la API ya cambió de forma una vez:
  // `collector_id` → `collector.id`) no se descarta por eso: deciden la referencia de un pedido nuestro de Mercado
  // Pago, el monto y la moneda. Descartarlo dejaría un pedido pagado sin marcar.
  if (!accountId) return { action: "none", reason: "foreign_collector" };
  if (payment.collectorId !== undefined && payment.collectorId !== accountId) return { action: "none", reason: "foreign_collector" };
  if (!isOrderReference(payment.externalReference)) return { action: "none", reason: "no_reference" };
  if (!order || order.orderNumber !== payment.externalReference) return { action: "none", reason: "unknown_order" };
  if (order.payment.provider !== "mercadopago") return { action: "none", reason: "other_provider" };

  switch (payment.status) {
    case "approved":
      break;
    case "rejected":
    case "cancelled":
      return { action: "none", reason: "rejected" };
    case "pending":
    case "in_process":
    case "authorized":
      return { action: "none", reason: "pending" };
    case "refunded":
    case "charged_back":
    case "in_mediation":
      return { action: "none", reason: "reversed" };
    default:
      return { action: "none", reason: "unknown_status" };
  }

  // El pago que ya pagó este pedido: aviso repetido. Va primero para que nunca se devuelva solo un pago aceptado
  // (por ejemplo, si después tuvo una devolución parcial hecha a mano).
  if (order.payment.paymentId && order.payment.paymentId === payment.id) return { action: "already_paid" };

  const pending = order.status === "pending_payment";
  if (payment.currencyId !== MP_CURRENCY) return { action: "refund", reason: "currency_mismatch", closeOrder: pending };
  if (payment.transactionAmount !== order.total) return { action: "refund", reason: "amount_mismatch", closeOrder: pending };
  if (payment.refundedAmount > 0) return { action: "refund", reason: "partially_refunded", closeOrder: pending };

  if (pending) return { action: "accept" };
  // Pagado por OTRO pago: cobro duplicado. Cancelado, fallido o reembolsado: ya no hay pedido que entregar.
  if (REVENUE.includes(order.status)) return { action: "refund", reason: "duplicate", closeOrder: false };
  return { action: "refund", reason: "order_closed", closeOrder: false };
}

const when = (payment: MpPayment) => {
  const at = Date.parse(payment.dateApproved ?? payment.dateCreated ?? "");
  return Number.isFinite(at) ? at : 0;
};

/**
 * De una búsqueda por `external_reference`, los pagos de nuestra cuenta para ese pedido: los aprobados del más
 * antiguo al más nuevo (el primero paga el pedido; los demás son duplicados) y si queda alguno sin resultado.
 */
export function paymentsForOrder(payments: readonly MpPayment[], orderNumber: string, accountId: string) {
  // Mismo criterio que `assessPayment`: se descarta el pago de otro cobrador, no el que no lo informa.
  const mine = payments.filter(
    (payment) => (payment.collectorId === undefined || payment.collectorId === accountId) && payment.externalReference === orderNumber,
  );
  return {
    approved: mine.filter((payment) => payment.status === "approved").sort((a, b) => when(a) - when(b) || a.id.localeCompare(b.id)),
    unsettled: mine.some((payment) => ["pending", "in_process", "authorized"].includes(payment.status)),
  };
}

/* ——————————————————————— Lo que llega del navegador y de los avisos (no confiable) ——————————————————————— */

export type ReturnParams = { paymentId: string | null; externalReference: string | null; preferenceId: string | null };

/** Parámetros con que Mercado Pago devuelve al navegador. Solo sirven para saber QUÉ consultar. */
export function parseReturnParams(query: URLSearchParams): ReturnParams {
  const id = query.get("payment_id") ?? query.get("collection_id");
  const reference = query.get("external_reference")?.trim().toUpperCase();
  const preference = query.get("preference_id")?.trim();
  return {
    paymentId: isNumericId(id) ? id : null,
    externalReference: isOrderReference(reference) ? reference : null,
    preferenceId: preference && /^[A-Za-z0-9-]{8,100}$/.test(preference) ? preference : null,
  };
}

/** Comparación en tiempo constante. */
export function sameText(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export type Notification = {
  /** Id del pago a consultar, o null si el aviso no es de un pago (orden comercial, prueba, otro tema). */
  paymentId: string | null;
  /** `data.id` tal como viene en la URL: es el valor que firma Mercado Pago. */
  signedId: string | null;
};

/** Aviso de Mercado Pago en formato Webhooks (`type=payment`, `data.id`) o IPN (`topic=payment`, `id`). */
export function parseNotification(query: URLSearchParams, body: unknown): Notification {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const data = b.data && typeof b.data === "object" ? (b.data as Record<string, unknown>) : {};
  const signedId = query.get("data.id");
  const type = query.get("type") ?? text(b.type);
  const topic = query.get("topic") ?? text(b.topic);
  let candidate: unknown = null;
  if (type === "payment") candidate = signedId ?? data.id;
  else if (!type && topic === "payment") candidate = query.get("id") ?? text(b.resource)?.split("/").pop() ?? b.id;
  const id = typeof candidate === "number" ? String(candidate) : candidate;
  return { paymentId: isNumericId(id) ? id : null, signedId };
}

/**
 * Firma `x-signature` de los Webhooks: `ts=<ts>,v1=<hmac>` con HMAC-SHA256(secreto) sobre
 * `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` (se omite la parte que no venga). `data.id` es el de la URL, en minúsculas.
 */
export function signatureManifest(parts: { dataId?: string | null; requestId?: string | null; ts: string }): string {
  return `${parts.dataId ? `id:${parts.dataId.toLowerCase()};` : ""}${parts.requestId ? `request-id:${parts.requestId};` : ""}ts:${parts.ts};`;
}

export function verifyWebhookSignature(input: {
  secret: string;
  header: string | null | undefined;
  requestId?: string | null;
  dataId?: string | null;
}): boolean {
  if (!input.secret || !input.header) return false;
  const fields = new Map<string, string>();
  for (const part of input.header.split(",")) {
    const [key, ...rest] = part.split("=");
    if (key && rest.length) fields.set(key.trim(), rest.join("=").trim());
  }
  const ts = fields.get("ts");
  const v1 = fields.get("v1");
  if (!ts || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return false;
  const expected = createHmac("sha256", input.secret).update(signatureManifest({ dataId: input.dataId, requestId: input.requestId, ts })).digest("hex");
  return sameText(expected, v1.toLowerCase());
}
