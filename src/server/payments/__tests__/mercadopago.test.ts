/**
 * Pruebas de las decisiones puras de Mercado Pago y de los medios de pago ofrecidos (sin red, sin base, sin reloj).
 * Ejecutar: node --import ./src/lib/pricing/__tests__/register.mjs --test src/server/payments/__tests__/mercadopago.test.ts
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import {
  assessPayment,
  buildPreference,
  buildPreferenceItems,
  canCloseUnpaid,
  isPublicHttpsUrl,
  itemsTotal,
  MP_CLOSE_GRACE_MINUTES,
  MP_PAYMENT_WINDOW_MINUTES,
  normalizePayment,
  parseNotification,
  parseReturnParams,
  paymentRecord,
  paymentsForOrder,
  refundIdempotencyKey,
  sameText,
  signatureManifest,
  verifyWebhookSignature,
  type MpPayment,
  type OrderForVerdict,
} from "../mercadopago-rules";
import { decideOfferedPayments, type PaymentEnvironment } from "../offered";

const ACCOUNT = "225000001";

/* ——————————————————————— Medios de pago ofrecidos ——————————————————————— */

const env = (patch: Partial<Omit<PaymentEnvironment, "webpay">> & { webpay?: Partial<PaymentEnvironment["webpay"]> } = {}): PaymentEnvironment => ({
  isProduction: true,
  mercadoPagoAccessToken: "",
  ...patch,
  webpay: { environment: "integration", commerceCode: "", apiKeySecret: "", ...patch.webpay },
});

test("producción de hoy: Webpay en integración + credencial de Mercado Pago → solo Mercado Pago", () => {
  assert.deepEqual(decideOfferedPayments(env({ mercadoPagoAccessToken: "APP_USR-x" })), ["mercadopago"]);
});

test("producción: Webpay solo con TBK_ENV=production, código de comercio Y llave", () => {
  const live = { environment: "production", commerceCode: "597000000000", apiKeySecret: "secreto" };
  assert.deepEqual(decideOfferedPayments(env({ webpay: live })), ["webpay"]);
  assert.deepEqual(decideOfferedPayments(env({ webpay: live, mercadoPagoAccessToken: "APP_USR-x" })), ["webpay", "mercadopago"]);
  assert.deepEqual(decideOfferedPayments(env({ webpay: { ...live, apiKeySecret: "" } })), []);
  assert.deepEqual(decideOfferedPayments(env({ webpay: { ...live, commerceCode: "  " } })), []);
  // Cualquier valor que no sea exactamente "production" es integración: en producción no se ofrece.
  assert.deepEqual(decideOfferedPayments(env({ webpay: { ...live, environment: "prod" } })), []);
});

test("producción sin ninguna credencial → no se ofrece nada (el checkout lo avisa)", () => {
  assert.deepEqual(decideOfferedPayments(env()), []);
  assert.deepEqual(decideOfferedPayments(env({ mercadoPagoAccessToken: "   " })), []);
});

test("local: Webpay de integración sirve; Mercado Pago solo con credencial", () => {
  assert.deepEqual(decideOfferedPayments(env({ isProduction: false })), ["webpay"]);
  assert.deepEqual(decideOfferedPayments(env({ isProduction: false, mercadoPagoAccessToken: "APP_USR-x" })), ["webpay", "mercadopago"]);
  // Local apuntando a Webpay real pero sin credenciales: no podría cobrar.
  assert.deepEqual(decideOfferedPayments(env({ isProduction: false, webpay: { environment: "production" } })), []);
});

/* ——————————————————————— Ítems y preferencia ——————————————————————— */

type TestOrder = Parameters<typeof buildPreference>[0];

const line = (slug: string, unitPrice: number, quantity: number, option?: string) => ({
  slug,
  name: `Joya ${slug}`,
  option,
  unitPrice,
  quantity,
  lineTotal: unitPrice * quantity,
});

function order(patch: Partial<TestOrder> & { discount?: number } = {}): TestOrder {
  const lines = patch.lines ?? [line("aros-luz", 14990, 2), line("collar-inicial", 16990, 1, "A")];
  const shippingPrice = patch.shippingPrice ?? 3990;
  const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
  return {
    orderNumber: "CS-7K2M9Q",
    createdAt: "2026-11-29T15:00:00.000Z",
    customer: { email: "clienta@example.com" },
    shipment: { serviceName: "Chilexpress · Express" },
    lines,
    shippingPrice,
    total: patch.total ?? Math.max(0, subtotal - (patch.discount ?? 0) + shippingPrice),
  };
}

test("ítems: joyas + envío cuando calzan exacto con el total", () => {
  const o = order();
  const items = buildPreferenceItems(o);
  assert.equal(items.length, 3);
  assert.deepEqual(items.map((item) => [item.id, item.quantity, item.unit_price]), [["aros-luz", 2, 14990], ["collar-inicial", 1, 16990], ["envio", 1, 3990]]);
  assert.equal(items[1].title, "Joya collar-inicial · A");
  assert.ok(items.every((item) => item.currency_id === "CLP"));
  assert.equal(itemsTotal(items), o.total);
  assert.equal(o.total, 50960);
});

test("ítems: envío gratis no agrega línea de envío", () => {
  const o = order({ shippingPrice: 0 });
  const items = buildPreferenceItems(o);
  assert.deepEqual(items.map((item) => item.id), ["aros-luz", "collar-inicial"]);
  assert.equal(itemsTotal(items), o.total);
});

test("ítems: con descuento (o cualquier diferencia) va UN ítem por el total del pedido", () => {
  for (const o of [order({ discount: 4697 }), order({ total: 50959 }), order({ lines: [line("regalo", 0, 1), line("aros-luz", 14990, 1)] })]) {
    const items = buildPreferenceItems(o);
    assert.equal(items.length, 1);
    assert.deepEqual([items[0].quantity, items[0].unit_price, items[0].id], [1, o.total, o.orderNumber]);
    assert.match(items[0].title, /Pedido CS-7K2M9Q/);
  }
});

test("ítems: SIEMPRE suman el total (pedidos al azar, con y sin descuento y envío)", () => {
  let seed = 20261129;
  const random = (max: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % max;
  };
  for (let i = 0; i < 2000; i++) {
    const lines = Array.from({ length: 1 + random(5) }, (_, n) => line(`joya-${n}`, 990 + random(60) * 1000, 1 + random(4)));
    const o = order({ lines, shippingPrice: [0, 3990, 5990][random(3)], discount: random(3) === 0 ? 1 + random(9000) : 0 });
    if (o.total <= 0) continue;
    const items = buildPreferenceItems(o);
    assert.equal(itemsTotal(items), o.total);
    assert.ok(items.every((item) => Number.isSafeInteger(item.unit_price) && item.unit_price > 0 && Number.isSafeInteger(item.quantity) && item.quantity > 0));
  }
});

test("ítems: un total inválido no genera preferencia", () => {
  assert.throws(() => buildPreferenceItems(order({ total: 0 })));
  assert.throws(() => buildPreferenceItems(order({ total: 1990.5 })));
  assert.throws(() => buildPreferenceItems(order({ total: Number.NaN })));
});

test("preferencia: referencia, comprador, modo binario y vencimiento a los 30 minutos del pedido", () => {
  const body = buildPreference(order(), "https://carosaez.cl");
  assert.equal(body.external_reference, "CS-7K2M9Q");
  assert.deepEqual(body.payer, { email: "clienta@example.com" });
  assert.equal(body.binary_mode, true);
  assert.equal(body.statement_descriptor, "CAROSAEZ");
  assert.equal(body.expires, true);
  assert.equal(body.expiration_date_to, "2026-11-29T15:30:00.000Z");
  assert.equal(MP_PAYMENT_WINDOW_MINUTES, 30);
  assert.equal(itemsTotal(body.items), 50960);
});

test("preferencia: retorno automático y webhook solo con un APP_URL https público", () => {
  const live = buildPreference(order(), "https://carosaez.cl/");
  assert.deepEqual(live.back_urls, {
    success: "https://carosaez.cl/api/mercadopago/retorno",
    failure: "https://carosaez.cl/api/mercadopago/retorno",
    pending: "https://carosaez.cl/api/mercadopago/retorno",
  });
  assert.equal(live.auto_return, "approved");
  assert.equal(live.notification_url, "https://carosaez.cl/api/mercadopago/webhook?source_news=webhooks");

  for (const local of ["http://localhost:3300", "https://localhost:3300", "http://carosaez.cl", "https://192.168.1.20", "https://tienda.internal"]) {
    const body = buildPreference(order(), local);
    assert.equal(body.auto_return, undefined, local);
    assert.equal(body.notification_url, undefined, local);
    assert.equal(body.back_urls.success, `${local}/api/mercadopago/retorno`);
  }
  assert.equal(isPublicHttpsUrl("https://carosaez.cl"), true);
  assert.equal(isPublicHttpsUrl("https://www.carosaez.cl/x"), true);
  assert.equal(isPublicHttpsUrl("no es url"), false);
});

/* ——————————————————————— Decisión sobre un pago ——————————————————————— */

const pending: OrderForVerdict = { orderNumber: "CS-7K2M9Q", status: "pending_payment", total: 50960, payment: { provider: "mercadopago" } };
const withStatus = (status: OrderForVerdict["status"], paymentId?: string): OrderForVerdict => ({ ...pending, status, payment: { provider: "mercadopago", paymentId } });

const payment = (patch: Partial<MpPayment> = {}): MpPayment => ({
  id: "1320000001",
  status: "approved",
  statusDetail: "accredited",
  externalReference: "CS-7K2M9Q",
  transactionAmount: 50960,
  refundedAmount: 0,
  currencyId: "CLP",
  collectorId: ACCOUNT,
  dateApproved: "2026-11-29T15:05:00.000-04:00",
  paymentTypeId: "credit_card",
  paymentMethodId: "visa",
  installments: 3,
  authorizationCode: "123456",
  cardLast4: "4242",
  ...patch,
});

test("aprobado, monto exacto, CLP, nuestra cuenta, pedido pendiente → se acepta", () => {
  assert.deepEqual(assessPayment(pending, payment(), ACCOUNT), { action: "accept" });
});

test("el mismo pago avisado otra vez → nada que hacer, en cualquier estado del pedido", () => {
  for (const status of ["paid", "preparing", "shipped", "delivered", "cancelled", "refunded"] as const) {
    assert.deepEqual(assessPayment(withStatus(status, "1320000001"), payment(), ACCOUNT), { action: "already_paid" }, status);
  }
  // Aunque después tenga una devolución parcial hecha a mano: jamás se devuelve solo el pago que pagó el pedido.
  assert.deepEqual(assessPayment(withStatus("paid", "1320000001"), payment({ refundedAmount: 5000 }), ACCOUNT), { action: "already_paid" });
});

test("segundo pago aprobado de un pedido ya pagado por otro → se devuelve (duplicado)", () => {
  for (const status of ["paid", "preparing", "shipped", "delivered"] as const) {
    assert.deepEqual(assessPayment(withStatus(status, "1320000001"), payment({ id: "1320000002" }), ACCOUNT), { action: "refund", reason: "duplicate", closeOrder: false }, status);
  }
});

test("pago aprobado de un pedido cancelado, fallido o reembolsado → se devuelve", () => {
  for (const status of ["payment_failed", "cancelled", "refunded"] as const) {
    assert.deepEqual(assessPayment(withStatus(status), payment(), ACCOUNT), { action: "refund", reason: "order_closed", closeOrder: false }, status);
  }
});

test("monto, moneda o devolución parcial que no calzan → se devuelve y el pedido pendiente se cierra", () => {
  assert.deepEqual(assessPayment(pending, payment({ transactionAmount: 50959 }), ACCOUNT), { action: "refund", reason: "amount_mismatch", closeOrder: true });
  assert.deepEqual(assessPayment(pending, payment({ transactionAmount: 50960.5 }), ACCOUNT), { action: "refund", reason: "amount_mismatch", closeOrder: true });
  assert.deepEqual(assessPayment(pending, payment({ transactionAmount: Number.NaN }), ACCOUNT), { action: "refund", reason: "amount_mismatch", closeOrder: true });
  assert.deepEqual(assessPayment(pending, payment({ currencyId: "USD" }), ACCOUNT), { action: "refund", reason: "currency_mismatch", closeOrder: true });
  assert.deepEqual(assessPayment(pending, payment({ currencyId: undefined }), ACCOUNT), { action: "refund", reason: "currency_mismatch", closeOrder: true });
  assert.deepEqual(assessPayment(pending, payment({ refundedAmount: 1000 }), ACCOUNT), { action: "refund", reason: "partially_refunded", closeOrder: true });
  // Si el pedido ya no está pendiente, se devuelve sin tocarlo.
  assert.deepEqual(assessPayment(withStatus("paid", "1320000001"), payment({ id: "1320000002", transactionAmount: 1 }), ACCOUNT), { action: "refund", reason: "amount_mismatch", closeOrder: false });
});

test("lo que NO es un pago de un pedido de Mercado Pago de esta tienda se ignora (nunca se devuelve a ciegas)", () => {
  // Otra cuenta.
  assert.deepEqual(assessPayment(pending, payment({ collectorId: "999" }), ACCOUNT), { action: "none", reason: "foreign_collector" });
  assert.deepEqual(assessPayment(pending, payment(), ""), { action: "none", reason: "foreign_collector" });
  // Otra venta de la misma cuenta (link de pago, QR…): sin número de pedido.
  assert.deepEqual(assessPayment(null, payment({ externalReference: undefined }), ACCOUNT), { action: "none", reason: "no_reference" });
  assert.deepEqual(assessPayment(null, payment({ externalReference: "factura 33" }), ACCOUNT), { action: "none", reason: "no_reference" });
  // Pedido que no existe en esta base (otro ambiente con la misma cuenta): aprobado y todo, no se toca.
  assert.deepEqual(assessPayment(null, payment(), ACCOUNT), { action: "none", reason: "unknown_order" });
  assert.deepEqual(assessPayment({ ...pending, orderNumber: "CS-OTRO01" }, payment(), ACCOUNT), { action: "none", reason: "unknown_order" });
  // El pedido existe pero es de Webpay o transferencia.
  assert.deepEqual(assessPayment({ ...pending, payment: { provider: "webpay" } }, payment(), ACCOUNT), { action: "none", reason: "other_provider" });
});

test("rechazado, cancelado, sin resultado o revertido → ningún cambio automático", () => {
  for (const status of ["rejected", "cancelled"]) assert.deepEqual(assessPayment(pending, payment({ status }), ACCOUNT), { action: "none", reason: "rejected" });
  for (const status of ["pending", "in_process", "authorized"]) assert.deepEqual(assessPayment(pending, payment({ status }), ACCOUNT), { action: "none", reason: "pending" });
  for (const status of ["refunded", "charged_back", "in_mediation"]) assert.deepEqual(assessPayment(withStatus("paid", "1320000001"), payment({ status }), ACCOUNT), { action: "none", reason: "reversed" });
  assert.deepEqual(assessPayment(pending, payment({ status: "algo_nuevo" }), ACCOUNT), { action: "none", reason: "unknown_status" });
});

test("búsqueda por referencia: solo pagos de nuestra cuenta y de ese pedido; aprobados del más antiguo al más nuevo", () => {
  const found = paymentsForOrder(
    [
      payment({ id: "3", dateApproved: "2026-11-29T15:20:00.000-04:00" }),
      payment({ id: "1", dateApproved: "2026-11-29T19:10:00.000+00:00" }), // 15:10 en -04:00: el más antiguo
      payment({ id: "4", status: "rejected" }),
      payment({ id: "5", collectorId: "999" }),
      payment({ id: "6", externalReference: "CS-OTRO01" }),
    ],
    "CS-7K2M9Q",
    ACCOUNT,
  );
  assert.deepEqual(found.approved.map((p) => p.id), ["1", "3"]);
  assert.equal(found.unsettled, false);
  assert.equal(paymentsForOrder([payment({ status: "in_process" })], "CS-7K2M9Q", ACCOUNT).unsettled, true);
  assert.deepEqual(paymentsForOrder([], "CS-7K2M9Q", ACCOUNT), { approved: [], unsettled: false });
});

test("un pedido sin pago solo se puede cerrar pasado el vencimiento más el margen", () => {
  const created = "2026-11-29T15:00:00.000Z";
  const deadline = Date.parse("2026-11-29T15:30:00.000Z") + MP_CLOSE_GRACE_MINUTES * 60_000;
  const stored = { createdAt: created, payment: { preferenceExpiresAt: "2026-11-29T15:30:00.000Z" } };
  assert.equal(canCloseUnpaid(stored, Date.parse(created)), false);
  assert.equal(canCloseUnpaid(stored, deadline - 1), false);
  assert.equal(canCloseUnpaid(stored, deadline), true);
  // Sin preferencia guardada (falló antes de crearla): vale el plazo que le habría tocado.
  assert.equal(canCloseUnpaid({ createdAt: created, payment: {} }, deadline - 1), false);
  assert.equal(canCloseUnpaid({ createdAt: created, payment: {} }, deadline), true);
  // Fechas ilegibles: nunca se cierra a ciegas.
  assert.equal(canCloseUnpaid({ createdAt: "x", payment: {} }, Date.now()), false);
});

/* ——————————————————————— Lectura de lo que informa Mercado Pago ——————————————————————— */

test("normaliza el pago de la API y nunca guarda más que los últimos 4 dígitos", () => {
  const normalized = normalizePayment({
    id: 1320000001,
    status: "approved",
    status_detail: "accredited",
    external_reference: "CS-7K2M9Q",
    transaction_amount: 50960,
    transaction_amount_refunded: 0,
    currency_id: "CLP",
    collector_id: 225000001,
    date_approved: "2026-11-29T15:05:00.000-04:00",
    payment_type_id: "debit_card",
    payment_method_id: "debvisa",
    installments: 1,
    authorization_code: "301299",
    card: { last_four_digits: "4242", first_six_digits: "450995", cardholder: { name: "X" } },
    live_mode: true,
  });
  assert.equal(normalized?.id, "1320000001");
  assert.equal(normalized?.collectorId, ACCOUNT);
  assert.equal(normalized?.cardLast4, "4242");
  assert.ok(!JSON.stringify(normalized).includes("450995"));
  const record = paymentRecord(normalized!);
  assert.deepEqual(
    { provider: record.provider, paymentId: record.paymentId, paymentType: record.paymentType, cardLast4: record.cardLast4, authorizationCode: record.authorizationCode, installments: record.installments },
    { provider: "mercadopago", paymentId: "1320000001", paymentType: "debit_card", cardLast4: "4242", authorizationCode: "301299", installments: 1 },
  );
  // Forma vista en la cuenta real (29-nov-2026): sin `collector_id` arriba; el cobrador viene en `collector.id`.
  const nested = normalizePayment({ id: 132000000002, status: "approved", collector: { id: 225000001 }, transaction_amount: 50960, currency_id: "CLP", external_reference: "CS-7K2M9Q" });
  assert.equal(nested?.collectorId, ACCOUNT);
  assert.deepEqual(assessPayment(pending, nested!, ACCOUNT), { action: "accept" });
  // Sin cobrador informado no se descarta: deciden la referencia del pedido, el monto y la moneda
  // (descartarlo dejaría un pedido pagado sin marcar si la API cambia de forma otra vez).
  const noCollector = normalizePayment({ id: 132000000003, status: "approved", transaction_amount: 50960, currency_id: "CLP", external_reference: "CS-7K2M9Q" });
  assert.equal(noCollector?.collectorId, undefined);
  assert.deepEqual(assessPayment(pending, noCollector!, ACCOUNT), { action: "accept" });
  assert.deepEqual(assessPayment(pending, { ...noCollector!, transactionAmount: 1 }, ACCOUNT), { action: "refund", reason: "amount_mismatch", closeOrder: true });
  assert.deepEqual(assessPayment(pending, { ...noCollector!, externalReference: "CS-OTRO99" }, ACCOUNT), { action: "none", reason: "unknown_order" });
  assert.equal(normalizePayment(null), null);
  assert.equal(normalizePayment({ status: "approved" }), null);
  assert.equal(normalizePayment({ id: "abc", status: "approved" }), null);
  // Sin monto la comparación con el pedido falla (NaN nunca es igual al total).
  assert.ok(Number.isNaN(normalizePayment({ id: 1, status: "approved" })!.transactionAmount));
});

test("retorno: de la URL solo se toma qué consultar", () => {
  const ok = parseReturnParams(new URLSearchParams("collection_id=1320000001&collection_status=approved&payment_id=1320000001&status=approved&external_reference=cs-7k2m9q&preference_id=225000001-76e2849c-241a-4c69-a89a-0b71e30b3a10"));
  assert.deepEqual(ok, { paymentId: "1320000001", externalReference: "CS-7K2M9Q", preferenceId: "225000001-76e2849c-241a-4c69-a89a-0b71e30b3a10" });
  // Volver sin pagar: Mercado Pago manda la palabra "null".
  assert.deepEqual(parseReturnParams(new URLSearchParams("collection_id=null&payment_id=null&status=null&external_reference=CS-7K2M9Q&preference_id=abc12345")), {
    paymentId: null,
    externalReference: "CS-7K2M9Q",
    preferenceId: "abc12345",
  });
  assert.deepEqual(parseReturnParams(new URLSearchParams("payment_id=1%20OR%201&external_reference=../../x&preference_id=<script>")), { paymentId: null, externalReference: null, preferenceId: null });
  assert.equal(sameText("a-b", "a-b"), true);
  assert.equal(sameText("a-b", "a-c"), false);
  assert.equal(sameText(undefined, undefined), false);
  assert.equal(sameText("", ""), false);
});

test("avisos: formato Webhooks, formato IPN y lo que no es un pago", () => {
  assert.deepEqual(parseNotification(new URLSearchParams("data.id=1320000001&type=payment"), { action: "payment.updated", data: { id: "1320000001" }, type: "payment" }), { paymentId: "1320000001", signedId: "1320000001" });
  assert.deepEqual(parseNotification(new URLSearchParams(""), { type: "payment", data: { id: 1320000001 } }), { paymentId: "1320000001", signedId: null });
  assert.deepEqual(parseNotification(new URLSearchParams("topic=payment&id=1320000001"), null), { paymentId: "1320000001", signedId: null });
  assert.deepEqual(parseNotification(new URLSearchParams(""), { topic: "payment", resource: "https://api.mercadolibre.com/collections/notifications/1320000001" }).paymentId, "1320000001");
  assert.equal(parseNotification(new URLSearchParams("topic=merchant_order&id=555"), null).paymentId, null);
  assert.equal(parseNotification(new URLSearchParams("type=payment&data.id=abc"), { data: { id: "abc" } }).paymentId, null);
  assert.equal(parseNotification(new URLSearchParams(""), "texto").paymentId, null);
});

test("firma x-signature: HMAC-SHA256 de `id:…;request-id:…;ts:…;`", () => {
  const secret = "clave-de-prueba";
  const manifest = "id:1320000001;request-id:bb56a2f1-6aae-46ac-982e-9dcd3581d08e;ts:1742505638683;";
  assert.equal(signatureManifest({ dataId: "1320000001", requestId: "bb56a2f1-6aae-46ac-982e-9dcd3581d08e", ts: "1742505638683" }), manifest);
  const v1 = createHmac("sha256", secret).update(manifest).digest("hex");
  const input = { secret, header: `ts=1742505638683,v1=${v1}`, requestId: "bb56a2f1-6aae-46ac-982e-9dcd3581d08e", dataId: "1320000001" };
  assert.equal(verifyWebhookSignature(input), true);
  assert.equal(verifyWebhookSignature({ ...input, header: `ts=1742505638683, v1=${v1.toUpperCase()}` }), true);
  // Cualquier cambio la invalida: otro pago, otra petición, otra hora, otra clave, sin cabecera.
  assert.equal(verifyWebhookSignature({ ...input, dataId: "1320000002" }), false);
  assert.equal(verifyWebhookSignature({ ...input, requestId: "otro" }), false);
  assert.equal(verifyWebhookSignature({ ...input, header: `ts=1742505638684,v1=${v1}` }), false);
  assert.equal(verifyWebhookSignature({ ...input, secret: "otra" }), false);
  assert.equal(verifyWebhookSignature({ ...input, header: null }), false);
  assert.equal(verifyWebhookSignature({ ...input, header: "v1=abc" }), false);
  assert.equal(verifyWebhookSignature({ ...input, secret: "" }), false);
  // Las partes que no vienen se omiten del texto firmado.
  assert.equal(signatureManifest({ ts: "5" }), "ts:5;");
});

test("llave de idempotencia de la devolución: igual dentro de la misma ventana, distinta en un reintento posterior", () => {
  const at = Date.parse("2026-11-29T15:00:00.000Z");
  assert.equal(refundIdempotencyKey("1320000001", at), refundIdempotencyKey("1320000001", at + 5 * 60_000));
  assert.notEqual(refundIdempotencyKey("1320000001", at), refundIdempotencyKey("1320000001", at + 20 * 60_000));
  assert.notEqual(refundIdempotencyKey("1320000001", at), refundIdempotencyKey("1320000002", at));
});
