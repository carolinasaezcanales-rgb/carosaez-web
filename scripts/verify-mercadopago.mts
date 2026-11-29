/**
 * Verificación del flujo de Mercado Pago contra la base LOCAL y con Mercado Pago SIMULADO: ningún llamado sale a la
 * red de Mercado Pago ni se usa la credencial real (se reemplaza por una falsa y `fetch` responde desde memoria).
 * Cubre lo que no se puede probar sin cobrar: pago aprobado, el mismo aviso varias veces, retorno y webhook a la vez,
 * dos pagos para un pedido, monto que no calza, pedido cancelado o vencido, tarjeta rechazada, volver sin pagar,
 * ids desconocidos, devolución que falla y reconciliación. Tras cada caso comprueba el pedido y el stock.
 *
 *   node --env-file=.env.local --import ./scripts/ts-register.mjs --import ./scripts/alias-register.mjs scripts/verify-mercadopago.mts
 *
 * Solo corre contra una base local (127.0.0.1 / localhost) y fuera de producción. Crea pedidos de prueba con el correo
 * verificacion-mercadopago@example.com (los deja cerrados) y devuelve el stock a como lo encontró.
 * Ojo: el último caso ejecuta `reconcilePendingOrders`, que revisa TODOS los pedidos pendientes de esa base
 * (también los de Webpay, contra el ambiente de integración de Transbank), igual que lo hace la tienda al comprar.
 */
import { randomUUID } from "node:crypto";

/* ——— Resguardos: antes de cargar cualquier módulo del servidor ——— */
let dbHost = "";
try {
  dbHost = new URL(process.env.DATABASE_URL ?? "").hostname;
} catch {
  /* sin base */
}
if (!["127.0.0.1", "localhost"].includes(dbHost) || process.env.APP_ENV === "production" || process.env.NODE_ENV === "production") {
  console.error("verify-mercadopago solo corre contra una base PostgreSQL local y fuera de producción.");
  process.exit(1);
}
const FAKE_TOKEN = "TEST-verificacion-sin-red";
process.env.MP_ACCESS_TOKEN = FAKE_TOKEN; // nunca la credencial real
delete process.env.MP_WEBHOOK_SECRET;
process.env.APP_URL = "https://verificacion.carosaez.cl"; // https público: la preferencia lleva retorno automático y webhook
process.env.MAIL_LOCAL_ALLOWLIST = ""; // ningún correo sale

/* ——— Mercado Pago simulado ——— */
const ACCOUNT = "225000001";
type Raw = Record<string, unknown>;
const mp = {
  payments: new Map<string, Raw>(),
  preferences: new Map<string, { body: Raw; expired: boolean }>(),
  refunds: [] as string[],
  calls: [] as string[],
  searchDown: false,
  refundDown: false,
  tamperPreference: false,
};
const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input));
  if (url.origin !== "https://api.mercadopago.com") throw new Error(`Llamado de red no permitido en la verificación: ${url.origin}`);
  const headers = (init?.headers ?? {}) as Record<string, string>;
  if (headers.Authorization !== `Bearer ${FAKE_TOKEN}`) throw new Error("La verificación solo usa la credencial falsa.");
  const method = init?.method ?? "GET";
  const path = url.pathname;
  mp.calls.push(`${method} ${path}`);
  let m: RegExpExecArray | null;

  if (method === "GET" && path === "/users/me") return reply(200, { id: Number(ACCOUNT), site_id: "MLC" });

  if (method === "POST" && path === "/checkout/preferences") {
    const body = JSON.parse(String(init?.body)) as Raw;
    const id = `${ACCOUNT}-${randomUUID()}`;
    mp.preferences.set(id, { body, expired: false });
    const items = (body.items as Raw[]).map((item) => (mp.tamperPreference ? { ...item, unit_price: Number(item.unit_price) + 1 } : item));
    return reply(201, { id, init_point: `https://www.mercadopago.cl/checkout/v1/redirect?pref_id=${id}`, items, collector_id: Number(ACCOUNT) });
  }
  if (method === "PUT" && (m = /^\/checkout\/preferences\/([\w-]+)$/.exec(path))) {
    const preference = mp.preferences.get(m[1]);
    if (!preference) return reply(404, { message: "not found", error: "not_found", status: 404 });
    preference.expired = true;
    return reply(200, { id: m[1], preference_expired: true });
  }
  if (method === "GET" && path === "/v1/payments/search") {
    if (mp.searchDown) return reply(503, { message: "service unavailable", error: "unavailable", status: 503 });
    const reference = url.searchParams.get("external_reference");
    const results = [...mp.payments.values()].filter((payment) => payment.external_reference === reference).reverse();
    return reply(200, { results, paging: { total: results.length, offset: 0, limit: 50 } });
  }
  if (method === "GET" && (m = /^\/v1\/payments\/(\d+)$/.exec(path))) {
    const payment = mp.payments.get(m[1]);
    return payment ? reply(200, payment) : reply(404, { message: "Payment not found", error: "not_found", status: 404 });
  }
  if (method === "POST" && (m = /^\/v1\/payments\/(\d+)\/refunds$/.exec(path))) {
    if (!headers["X-Idempotency-Key"]) return reply(400, { message: "Header X-Idempotency-Key can't be null", error: "bad_request", status: 400 });
    if (mp.refundDown) return reply(500, { message: "internal error", error: "internal_error", status: 500 });
    const payment = mp.payments.get(m[1]);
    if (!payment) return reply(404, { message: "Payment not found", error: "not_found", status: 404 });
    if (payment.status !== "approved") return reply(400, { message: "The action requested is not valid for the current payment state", error: "bad_request", status: 400 });
    // Como la pasarela real: la devolución es atómica; una segunda sobre el mismo pago se rechaza.
    const amount = Number(payment.transaction_amount) - Number(payment.transaction_amount_refunded ?? 0);
    payment.status = "refunded";
    payment.transaction_amount_refunded = payment.transaction_amount;
    mp.refunds.push(m[1]);
    return reply(201, { id: 9000000 + mp.refunds.length, payment_id: Number(m[1]), amount, status: "approved" });
  }
  return reply(404, { message: `sin simular: ${method} ${path}`, error: "not_found", status: 404 });
}) as typeof fetch;

/* ——— Consola: se guarda para contar correos; se muestra solo lo que imprime este script ——— */
const captured: string[] = [];
const out = console.log.bind(console);
for (const level of ["info", "warn", "error", "log"] as const) {
  console[level] = (...args: unknown[]) => void captured.push(args.map(String).join(" "));
}

/* ——— Módulos del servidor (después de fijar el entorno) ——— */
const { createOrder, getOrder, setOrderStatus } = await import("@/server/repos/orders");
const { getProduct, listProducts } = await import("@/server/repos/products");
const { postgres } = await import("@/server/postgres");
const { createPreference } = await import("@/server/payments/mercadopago");
const { buildPreference, itemsTotal, paymentDeadline } = await import("@/server/payments/mercadopago-rules");
const flow = await import("@/server/payments/mercadopago-flow");
const { notifyOrderPaid, reconcilePendingOrders } = await import("@/server/payments/flow");
type Order = NonNullable<Awaited<ReturnType<typeof getOrder>>>;

const EMAIL = "verificacion-mercadopago@example.com";
let failures = 0;
let checks = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  checks++;
  if (!ok) failures++;
  out(`  ${ok ? "✔" : "✖ FALLÓ"} ${name}${ok || detail === undefined ? "" : ` → ${JSON.stringify(detail)}`}`);
}
const section = (title: string) => out(`\n${title}`);

// Joya de prueba: la activa, sin opciones, con más unidades (se usa 1 por pedido y se devuelve al final).
const product = (await listProducts({ status: "active" }))
  .filter((p) => !p.option && (p.stockByOption._ ?? 0) >= 5)
  .sort((a, b) => (b.stockByOption._ ?? 0) - (a.stockByOption._ ?? 0))[0];
if (!product) {
  out("No hay una joya activa sin opciones con 5 o más unidades para la verificación (llega a tener 5 tomadas a la vez).");
  process.exit(1);
}
const stock = async () => (await getProduct(product.slug))?.stockByOption._ ?? -1;
const initialStock = await stock();
const created: string[] = [];
let held = 0; // unidades que la verificación tiene tomadas (pedidos pendientes o pagados)

async function newOrder(options: { shipping?: number } = {}): Promise<Order> {
  const shippingPrice = options.shipping ?? 0;
  const order = await createOrder({
    status: "pending_payment",
    customer: { email: EMAIL, firstName: "Verificación", lastName: "Mercado Pago", phone: "+56900000000" },
    address: { region: "RM", comuna: "Providencia", address: "Calle de prueba 123" },
    lines: [{ slug: product.slug, name: product.name, unitPrice: product.price, quantity: 1, lineTotal: product.price }],
    subtotal: product.price,
    shippingPrice,
    total: product.price + shippingPrice,
    shipment: { carrier: "propio", serviceCode: "estandar", serviceName: "Envío estándar", price: shippingPrice },
    payment: { provider: "mercadopago" },
    newsletterOptIn: false,
  });
  created.push(order.orderNumber);
  held++;
  await flow.startMercadoPago(order);
  return (await getOrder(order.orderNumber))!;
}

let paymentSeq = 1_320_000_000_000 + (Date.now() % 1_000_000) * 100;
function fakePayment(order: Pick<Order, "orderNumber" | "total">, patch: Raw = {}): string {
  const id = String(++paymentSeq);
  mp.payments.set(id, {
    id: Number(id),
    status: "approved",
    status_detail: "accredited",
    external_reference: order.orderNumber,
    transaction_amount: order.total,
    transaction_amount_refunded: 0,
    currency_id: "CLP",
    collector: { id: Number(ACCOUNT) }, // forma real de la API: el cobrador viene anidado
    date_created: new Date().toISOString(),
    date_approved: new Date().toISOString(),
    payment_type_id: "credit_card",
    payment_method_id: "visa",
    installments: 1,
    authorization_code: "301299",
    card: { last_four_digits: "4242", first_six_digits: "450995" },
    live_mode: true,
    ...patch,
  });
  return id;
}

const fresh = async (orderNumber: string) => (await getOrder(orderNumber))!;
const paidEntries = (order: Order) => order.timeline.filter((entry) => entry.status === "paid").length;
const notes = (order: Order, fragment: string) => order.timeline.filter((entry) => entry.note?.includes(fragment)).length;
const backParams = (order: Order, paymentId: string | null = null, preferenceId = order.payment.preferenceId ?? null) => ({
  paymentId,
  externalReference: order.orderNumber,
  preferenceId,
});
const expired = (order: Order) => mp.preferences.get(order.payment.preferenceId ?? "")?.expired === true;
const refundsOf = (paymentId: string) => mp.refunds.filter((id) => id === paymentId).length;
const customerOrders = async () =>
  Number((await postgres().query("SELECT document->>'ordersCount' AS n FROM store.customers WHERE email = $1", [EMAIL])).rows[0]?.n ?? 0);
/** Correos de confirmación que la tienda intentó enviar a la clienta de prueba (en local quedan bloqueados, pero se registran). */
const confirmationMails = () => captured.filter((line) => line.includes("[mail]") && line.includes("order_confirmation") && line.includes(EMAIL)).length;
async function show(label: string, orderNumber: string) {
  const order = await fresh(orderNumber);
  out(`  · ${label}: ${order.orderNumber} ${order.status} · stock reservado=${order.stockReserved} · pago=${order.payment.paymentId ?? "—"} · stock de la joya=${await stock()} (inicial ${initialStock}, tomadas ${held})`);
}
const stockOk = async () => (await stock()) === initialStock - held;

try {
  out(`Verificación de Mercado Pago (simulado) · base ${dbHost} · joya ${product.slug} · stock inicial ${initialStock}`);
  const customersBefore = await customerOrders();

  /* 1 */ section("1. Preferencia: cobra exactamente el total del pedido");
  const a = await newOrder({ shipping: 3990 });
  const prefA = mp.preferences.get(a.payment.preferenceId ?? "")?.body as Raw;
  check("la preferencia se guardó en el pedido", Boolean(a.payment.preferenceId) && a.payment.provider === "mercadopago");
  check("los ítems suman el total del pedido", itemsTotal(prefA.items as { quantity: number; unit_price: number }[]) === a.total, { items: prefA.items, total: a.total });
  check("external_reference = número de pedido; modo binario; correo del comprador", prefA.external_reference === a.orderNumber && prefA.binary_mode === true && (prefA.payer as Raw).email === EMAIL);
  check("vence 30 minutos después de crear el pedido y queda guardado", prefA.expiration_date_to === paymentDeadline(a) && a.payment.preferenceExpiresAt === paymentDeadline(a));
  check("con APP_URL https público lleva retorno automático y webhook", prefA.auto_return === "approved" && String(prefA.notification_url).endsWith("/api/mercadopago/webhook?source_news=webhooks"));
  check("el stock quedó reservado", (await stockOk()) && a.stockReserved);

  /* 2 */ section("2. Pago aprobado: webhook, retorno y webhook repetido AL MISMO TIEMPO");
  const p1 = fakePayment(a);
  const [w1, r1, w2] = await Promise.all([flow.processMercadoPagoWebhook(p1), flow.processMercadoPagoReturn(backParams(a, p1)), flow.processMercadoPagoWebhook(p1)]);
  let orderA = await fresh(a.orderNumber);
  check("el pedido quedó pagado con ese pago", orderA.status === "paid" && orderA.payment.paymentId === p1, orderA.status);
  check("se marcó pagado UNA sola vez", paidEntries(orderA) === 1, paidEntries(orderA));
  check("guardó tipo de pago, autorización y solo los últimos 4 dígitos", orderA.payment.paymentType === "credit_card" && orderA.payment.cardLast4 === "4242" && !JSON.stringify(orderA.payment).includes("450995"));
  check("los avisos respondieron bien y piden notificar", w1.ok && w2.ok && w1.notifyOrder === a.orderNumber);
  check("el retorno lleva a la confirmación y acredita el navegador (trae la preferencia del pedido)", r1.to === `/checkout/confirmacion?pedido=${a.orderNumber}` && r1.orderNumber === a.orderNumber && r1.notify === true, r1);
  check("no hubo devoluciones", mp.refunds.length === 0);
  check("el stock sigue descontado una sola vez", await stockOk());
  check("la clienta suma UNA compra", (await customerOrders()) === customersBefore + 1, await customerOrders());
  await Promise.all([notifyOrderPaid(a.orderNumber), notifyOrderPaid(a.orderNumber), notifyOrderPaid(a.orderNumber)]);
  check("tres notificaciones a la vez → UN solo correo de confirmación", confirmationMails() === 1, confirmationMails());
  const again = await flow.processMercadoPagoWebhook(p1);
  await notifyOrderPaid(a.orderNumber);
  orderA = await fresh(a.orderNumber);
  check("el mismo aviso más tarde no cambia nada (ni otro correo)", again.ok && paidEntries(orderA) === 1 && confirmationMails() === 1 && (await customerOrders()) === customersBefore + 1);
  const stranger = await flow.processMercadoPagoReturn(backParams(a, p1, "225000001-00000000-0000-0000-0000-000000000000"));
  check("retorno con el id de pago pero SIN la preferencia del pedido: no entrega la cookie", stranger.orderNumber === undefined && stranger.to.startsWith("/checkout/confirmacion"), stranger);
  await show("pedido", a.orderNumber);

  /* 3 */ section("3. Segundo pago aprobado para un pedido ya pagado (duplicado)");
  const p2 = fakePayment(a);
  const dup = await flow.processMercadoPagoWebhook(p2);
  const dupAgain = await flow.processMercadoPagoWebhook(p2);
  const dupBack = await flow.processMercadoPagoReturn(backParams(a, p2));
  orderA = await fresh(a.orderNumber);
  check("el duplicado se devolvió UNA vez", refundsOf(p2) === 1 && dup.ok && dupAgain.ok, mp.refunds);
  check("el pedido sigue pagado con el primer pago; el primero no se tocó", orderA.status === "paid" && orderA.payment.paymentId === p1 && refundsOf(p1) === 0);
  check("queda UNA nota en el historial del pedido", notes(orderA, `se devolvió automáticamente el pago ${p2}`) === 1, orderA.timeline.map((t) => t.note));
  check("el retorno del duplicado lleva a la confirmación", dupBack.to.startsWith("/checkout/confirmacion"), dupBack);
  check("stock sin cambios", await stockOk());

  /* 4 */ section("4. Dos pagos distintos aprobados a la vez para un pedido pendiente");
  const b = await newOrder();
  const p3 = fakePayment(b);
  const p4 = fakePayment(b);
  await Promise.all([flow.processMercadoPagoWebhook(p3), flow.processMercadoPagoWebhook(p4)]);
  const orderB = await fresh(b.orderNumber);
  const winner = orderB.payment.paymentId;
  const loser = winner === p3 ? p4 : p3;
  check("uno solo pagó el pedido", orderB.status === "paid" && (winner === p3 || winner === p4) && paidEntries(orderB) === 1, { winner });
  check("el otro se devolvió, el ganador no", refundsOf(loser) === 1 && refundsOf(winner ?? "") === 0, mp.refunds);
  check("stock descontado una vez", await stockOk());
  await show("pedido", b.orderNumber);

  /* 5 */ section("5. Pago aprobado por un monto distinto al del pedido");
  const c = await newOrder();
  const p5 = fakePayment(c, { transaction_amount: c.total - 1 });
  const mismatch = await flow.processMercadoPagoWebhook(p5);
  held--; // el pedido se cierra: su unidad vuelve
  const orderC = await fresh(c.orderNumber);
  check("se devolvió el cargo", refundsOf(p5) === 1 && mismatch.ok);
  check("el pedido quedó como pago fallido, sin pago asociado", orderC.status === "payment_failed" && !orderC.payment.paymentId, orderC.status);
  check("su stock volvió y su página de pago quedó vencida", (await stockOk()) && orderC.stockReserved === false && expired(orderC));
  const mismatchBack = await flow.processMercadoPagoReturn(backParams(c, p5));
  check("el retorno avisa que se devolvió (pedido expirado)", mismatchBack.to === `/checkout/pago-fallido?pedido=${c.orderNumber}&motivo=expirado`, mismatchBack);
  await show("pedido", c.orderNumber);

  /* 6 */ section("6. Pago aprobado para un pedido que el equipo ya canceló");
  const d = await newOrder();
  await setOrderStatus(d.orderNumber, "cancelled", "Cancelado por la verificación", "verificacion");
  held--;
  check("al cancelar volvió el stock", await stockOk());
  const p6 = fakePayment(d);
  const late = await flow.processMercadoPagoWebhook(p6);
  const lateAgain = await flow.processMercadoPagoWebhook(p6);
  const orderD = await fresh(d.orderNumber);
  check("el pago se devolvió una vez y el pedido sigue cancelado", refundsOf(p6) === 1 && late.ok && lateAgain.ok && orderD.status === "cancelled");
  check("el stock no se liberó dos veces", await stockOk());

  /* 7 */ section("7. Reconciliación de un pedido sin pago: espera el plazo, luego lo cierra; un pago tardío se devuelve");
  const e = await newOrder();
  const young = await flow.reconcileMercadoPagoOrder(e, Date.now());
  check("dentro del plazo no se toca (aunque no haya pago)", young.result === "unpaid" && (await fresh(e.orderNumber)).status === "pending_payment" && (await stockOk()), young);
  mp.searchDown = true;
  const later = Date.parse(e.createdAt) + 41 * 60_000;
  let threw = false;
  try {
    await flow.reconcileMercadoPagoOrder(e, later);
  } catch {
    threw = true;
  }
  mp.searchDown = false;
  check("vencido pero Mercado Pago no responde: NO se cierra a ciegas", threw && (await fresh(e.orderNumber)).status === "pending_payment" && (await stockOk()));
  const closed = await flow.reconcileMercadoPagoOrder(e, later);
  held--;
  const orderE = await fresh(e.orderNumber);
  check("vencido y sin pago: se cierra, vuelve el stock y caduca la preferencia", closed.result === "closed" && orderE.status === "payment_failed" && (await stockOk()) && expired(orderE), closed);
  const closedAgain = await flow.reconcileMercadoPagoOrder(orderE, later);
  check("repetir la reconciliación no libera stock otra vez", closedAgain.result === "closed" && (await stockOk()));
  const p7 = fakePayment(e);
  const tardy = await flow.processMercadoPagoReturn(backParams(e, p7));
  check("pago aprobado después del cierre → devuelto; el retorno lo explica", refundsOf(p7) === 1 && tardy.to === `/checkout/pago-fallido?pedido=${e.orderNumber}&motivo=expirado`, tardy);
  check("el pedido sigue cerrado y el stock igual", (await fresh(e.orderNumber)).status === "payment_failed" && (await stockOk()));

  /* 8 */ section("8. Tarjeta rechazada");
  const f = await newOrder();
  const p8 = fakePayment(f, { status: "rejected", status_detail: "cc_rejected_insufficient_amount", date_approved: null });
  const rejected = await flow.processMercadoPagoWebhook(p8);
  check("el aviso de rechazo NO cierra el pedido (puede pagar con otra tarjeta)", rejected.ok && (await fresh(f.orderNumber)).status === "pending_payment" && (await stockOk()));
  const guess = await flow.processMercadoPagoReturn(backParams(f, p8, "225000001-11111111-1111-1111-1111-111111111111"));
  check("volver con una preferencia que no es la del pedido no cambia nada", (await fresh(f.orderNumber)).status === "pending_payment" && guess.orderNumber === undefined && guess.to === "/checkout/pago-fallido?motivo=rechazado", guess);
  const back = await flow.processMercadoPagoReturn(backParams(f, p8));
  held--;
  const orderF = await fresh(f.orderNumber);
  check("al volver a la tienda el pedido se cierra y vuelve el stock", orderF.status === "payment_failed" && (await stockOk()) && expired(orderF) && back.to === `/checkout/pago-fallido?pedido=${f.orderNumber}&motivo=rechazado`, back);
  check("el motivo del rechazo queda en el historial", notes(orderF, "cc_rejected_insufficient_amount") === 1);
  await flow.processMercadoPagoReturn(backParams(f, p8));
  check("recargar el retorno no libera stock otra vez", await stockOk());

  /* 9 */ section("9. Volver sin pagar");
  const g = await newOrder();
  const lie = await flow.processMercadoPagoReturn(backParams(g, null, null));
  check("sin la preferencia del pedido (solo el número) no se cierra nada", (await fresh(g.orderNumber)).status === "pending_payment" && lie.to === "/checkout/pago-fallido?motivo=anulado", lie);
  const cancel = await flow.processMercadoPagoReturn(backParams(g));
  held--;
  const orderG = await fresh(g.orderNumber);
  check("con la preferencia del pedido: se cierra, vuelve el stock y caduca la preferencia", orderG.status === "payment_failed" && (await stockOk()) && expired(orderG) && cancel.to === `/checkout/pago-fallido?pedido=${g.orderNumber}&motivo=anulado`, cancel);
  const h = await newOrder();
  const p9 = fakePayment(h);
  const hidden = await flow.processMercadoPagoReturn(backParams(h));
  const orderH = await fresh(h.orderNumber);
  check("la URL dice «sin pago» pero Mercado Pago tiene uno aprobado: el pedido queda pagado, no cerrado", orderH.status === "paid" && orderH.payment.paymentId === p9 && hidden.to.startsWith("/checkout/confirmacion") && hidden.notify === true, hidden);

  /* 10 */ section("10. Ids desconocidos y pagos que no son de esta tienda");
  const before = { refunds: mp.refunds.length, stock: await stock() };
  const unknown = await flow.processMercadoPagoWebhook("99999999999");
  const unknownBack = await flow.processMercadoPagoReturn({ paymentId: "99999999999", externalReference: null, preferenceId: null });
  check("id de pago inexistente: el webhook responde bien y no hace nada", unknown.ok && unknown.notifyOrder === undefined && unknownBack.to === "/checkout/pago-fallido?motivo=anulado", unknownBack);
  const p10 = fakePayment({ orderNumber: "CS-ZZZZZ9", total: 19990 });
  const noOrder = await flow.processMercadoPagoWebhook(p10);
  check("pago aprobado de un pedido que no existe en esta base: se ignora y NO se devuelve", noOrder.ok && refundsOf(p10) === 0);
  const p11 = fakePayment(orderH, { collector: { id: 111111 } });
  const foreign = await flow.processMercadoPagoWebhook(p11);
  check("pago de otra cuenta con nuestro número de pedido: se ignora", foreign.ok && refundsOf(p11) === 0 && (await fresh(h.orderNumber)).payment.paymentId === p9);
  const webpayOrder = (await postgres().query("SELECT document FROM store.orders WHERE document->'payment'->>'provider' = 'webpay' AND document->>'status' <> 'pending_payment' LIMIT 1")).rows[0]?.document as Order | undefined;
  if (webpayOrder) {
    const p12 = fakePayment(webpayOrder);
    const other = await flow.processMercadoPagoWebhook(p12);
    check("pago con el número de un pedido de Webpay: se ignora, sin devolver ni tocar el pedido", other.ok && refundsOf(p12) === 0 && (await fresh(webpayOrder.orderNumber)).status === webpayOrder.status);
  }
  check("nada de lo anterior movió dinero ni stock", mp.refunds.length === before.refunds && (await stock()) === before.stock);

  /* 11 */ section("11. La devolución automática falla y después se recupera");
  const i = await newOrder();
  await setOrderStatus(i.orderNumber, "cancelled", "Cancelado por la verificación", "verificacion");
  held--;
  const p13 = fakePayment(i);
  mp.refundDown = true;
  const failed = await flow.processMercadoPagoWebhook(p13);
  const failedAgain = await flow.processMercadoPagoWebhook(p13);
  let orderI = await fresh(i.orderNumber);
  check("el webhook informa que quedó pendiente (5xx → Mercado Pago reintenta)", failed.ok === false && failedAgain.ok === false && refundsOf(p13) === 0);
  check("queda UN aviso de atención en el historial", notes(orderI, "ATENCIÓN: no se pudo devolver automáticamente") === 1, orderI.timeline.map((t) => t.note));
  mp.refundDown = false;
  const recovered = await flow.processMercadoPagoWebhook(p13);
  orderI = await fresh(i.orderNumber);
  check("al reintentar, la devolución se hace una vez", recovered.ok && refundsOf(p13) === 1 && notes(orderI, `se devolvió automáticamente el pago ${p13}`) === 1);

  /* 12 */ section("12. Devolución desde el admin y pago devuelto por fuera");
  const refund = await flow.refundMercadoPagoOrder(await fresh(h.orderNumber));
  const refundAgain = await flow.refundMercadoPagoOrder(await fresh(h.orderNumber));
  check("devuelve el pago del pedido una vez; repetir informa que ya estaba devuelto", refundsOf(p9) === 1 && refund.amount === h.total && refundAgain.alreadyRefunded === true, { refund, refundAgain });
  const reversed = await flow.processMercadoPagoWebhook(p9);
  await flow.processMercadoPagoWebhook(p9);
  check("aviso de que el pago de un pedido vigente fue devuelto: nota de atención, una vez, sin cambiar el estado", reversed.ok && notes(await fresh(h.orderNumber), "quedó en estado «refunded»") === 1 && (await fresh(h.orderNumber)).status === "paid");

  /* 13 */ section("13. Si Mercado Pago registra otro monto que el enviado, no se crea el pago");
  mp.tamperPreference = true;
  const preferencesBefore = mp.preferences.size;
  let rejectedPreference = false;
  try {
    await createPreference(buildPreference(orderH, "https://verificacion.carosaez.cl"), "verificacion");
  } catch {
    rejectedPreference = true;
  }
  mp.tamperPreference = false;
  const tampered = [...mp.preferences.values()].at(-1);
  check("la preferencia se rechaza y queda vencida", rejectedPreference && mp.preferences.size === preferencesBefore + 1 && tampered?.expired === true);

  /* 14 */ section("14. El trabajo de reconciliación de la tienda (reconcilePendingOrders) también resuelve Mercado Pago");
  const j = await newOrder();
  const k = await newOrder();
  const p14 = fakePayment(j);
  const mailsBefore = confirmationMails();
  const stats = await reconcilePendingOrders({ force: true, olderThanMinutes: 0 });
  const orderJ = await fresh(j.orderNumber);
  check("un pedido pendiente con pago aprobado que nadie avisó queda pagado", orderJ.status === "paid" && orderJ.payment.paymentId === p14 && stats.paid >= 1, stats);
  check("y sale su correo de confirmación (uno)", confirmationMails() === mailsBefore + 1, { before: mailsBefore, after: confirmationMails() });
  check("un pedido pendiente sin pago y dentro del plazo sigue pendiente, aunque la pasada sea forzada", (await fresh(k.orderNumber)).status === "pending_payment" && (await stockOk()));
  await reconcilePendingOrders({ force: true, olderThanMinutes: 0 });
  check("repetir el trabajo no cambia nada", paidEntries(await fresh(j.orderNumber)) === 1 && confirmationMails() === mailsBefore + 1 && (await stockOk()));
  await show("pedido pagado por la reconciliación", j.orderNumber);

  check("la clienta de prueba suma solo sus pedidos pagados (A, B, H, J)", (await customerOrders()) === customersBefore + 4, { before: customersBefore, now: await customerOrders() });
  check("ningún pago aceptado fue devuelto por el flujo automático", [p1, winner ?? "", p14].every((id) => refundsOf(id) === 0));
} finally {
  /* ——— Limpieza: los pedidos de la verificación quedan cerrados y el stock como estaba ——— */
  for (const orderNumber of created) {
    const order = await getOrder(orderNumber);
    if (!order) continue;
    if (order.status === "pending_payment") await setOrderStatus(orderNumber, "payment_failed", "Cierre de la verificación", "verificacion").catch(() => undefined);
    else if (order.status === "paid") await setOrderStatus(orderNumber, "cancelled", "Cierre de la verificación", "verificacion").catch(() => undefined);
  }
  const finalStock = await stock();
  section("Cierre");
  check(`el stock de la joya quedó como estaba (${initialStock})`, finalStock === initialStock, finalStock);
  out(`\n${checks - failures}/${checks} comprobaciones correctas · ${created.length} pedidos de prueba (${created.join(", ")})`);
  out(`Llamados a Mercado Pago simulado: ${mp.calls.length} · devoluciones: ${mp.refunds.length} · llamados reales: 0`);
}
process.exit(failures ? 1 : 0);
