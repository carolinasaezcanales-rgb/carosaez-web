/**
 * Verificación de repositorios contra las tablas REALES (datos marcados `__test__`, se limpian al final).
 *   node --env-file=.env.local --import ./scripts/alias-register.mjs scripts/verify-repos.mts
 * Cubre: dominio puro, número de pedido, reserva atómica (carrera por la última unidad),
 * markPaid idempotente, cancelación que libera stock, transiciones inválidas, descuentos y estadísticas.
 */
import { DeleteCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import {
  ORDER_TRANSITIONS,
  canTransition,
  evaluateDiscount,
  orderNumberFromCounter,
  ORDER_NUMBER_PATTERN,
  santiagoDay,
  summarizeOrders,
} from "@/server/repos/domain";
import { InvalidTransitionError, OutOfStockError } from "@/server/repos/errors";
import { consumeDiscount, getDiscount, saveDiscount, validateDiscount } from "@/server/repos/discounts";
import { getCustomer } from "@/server/repos/customers";
import { addOrderNote, attachPayment, attachShipment, createOrder, expirePendingOrders, getOrder, listOrders, markPaid, setOrderStatus } from "@/server/repos/orders";
import { adjustStock, getProduct, saveProduct } from "@/server/repos/products";
import { getDashboardStats } from "@/server/repos/stats";
import { subscribe, unsubscribeByToken, getSubscriber } from "@/server/repos/subscribers";
import type { Order, StoredProduct } from "@/server/types";

let failures = 0;
let checks = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  checks++;
  if (ok) console.log(`  ok   ${name}`);
  else {
    failures++;
    console.log(`  FAIL ${name}`, detail ?? "");
  }
}
const section = (name: string) => console.log(`\n# ${name}`);

const TEST_SLUG = "zz-test-anillo";
const TEST_EMAIL = "__test__@example.com";
const createdOrders: string[] = [];

const testProduct = (stock: Record<string, number>): StoredProduct => ({
  slug: TEST_SLUG,
  id: "__test__",
  name: "__test__ Anillo de prueba",
  tagline: "x",
  description: "x",
  price: 10000,
  category: "anillos",
  collection: "luz",
  material: "plata-925",
  tone: "plateado",
  images: ["static:anillo-halo-1.jpg"],
  option: { name: "Talla", values: ["6", "7"] },
  stockByOption: stock,
  weightGrams: 7,
  details: [],
  badges: [],
  rating: 5,
  reviewCount: 0,
  status: "active",
  releasedAt: "2026-01-01",
  updatedAt: "2026-01-01T00:00:00.000Z",
});

const orderInput = (quantity: number, option = "6", extra: Partial<Parameters<typeof createOrder>[0]> = {}): Parameters<typeof createOrder>[0] => ({
  status: "pending_payment",
  customer: { email: TEST_EMAIL, firstName: "__test__", lastName: "Prueba", phone: "+56911111111" },
  address: { region: "RM", comuna: "Providencia", address: "Calle falsa 123" },
  lines: [{ slug: TEST_SLUG, name: "__test__ Anillo", option, unitPrice: 10000, quantity, lineTotal: 10000 * quantity }],
  subtotal: 10000 * quantity,
  shippingPrice: 3990,
  total: 10000 * quantity + 3990,
  shipment: { carrier: "chilexpress", serviceCode: "STD", serviceName: "Estándar", price: 3990 },
  payment: { provider: "webpay" },
  newsletterOptIn: false,
  ...extra,
});

async function stockOf(option: string) {
  return (await getProduct(TEST_SLUG))?.stockByOption[option] ?? NaN;
}

async function main() {
  section("Dominio puro");
  check("transiciones: pending→paid", canTransition("pending_payment", "paid"));
  check("transiciones: paid→delivered inválida", !canTransition("paid", "delivered"));
  check("transiciones: delivered→refunded", canTransition("delivered", "refunded"));
  check("transiciones: cancelled terminal", ORDER_TRANSITIONS.cancelled.length === 0);
  const nums = new Set<string>();
  for (let i = 1; i <= 50_000; i++) nums.add(orderNumberFromCounter(i));
  check("50.000 números únicos", nums.size === 50_000);
  check("formato CS-XXXXXX sin letras confusas", [...nums].every((n) => ORDER_NUMBER_PATTERN.test(n)));
  const d = { code: "X", kind: "percent" as const, value: 10, label: "x", active: true, uses: 0, createdAt: "" };
  check("descuento 10% de 20.000 = 2.000", (evaluateDiscount(d, 20000) as { amount: number }).amount === 2000);
  check("descuento agotado", !evaluateDiscount({ ...d, maxUses: 1, uses: 1 }, 20000).ok);
  check("descuento vencido", !evaluateDiscount({ ...d, endsAt: "2020-01-01T00:00:00Z" }, 20000).ok);
  check("descuento fijo no supera el subtotal", (evaluateDiscount({ ...d, kind: "fixed", value: 99999 }, 5000) as { amount: number }).amount === 5000);
  check("día en Santiago (UTC 02:00 del 2 = día 1)", santiagoDay("2026-07-02T02:00:00Z") === "2026-07-01", santiagoDay("2026-07-02T02:00:00Z"));
  const s = summarizeOrders(
    [
      { status: "paid", createdAt: "2026-07-02T02:00:00Z", total: 1000, lines: [{ slug: "a", name: "A", unitPrice: 1000, quantity: 1, lineTotal: 1000 }] },
      { status: "pending_payment", createdAt: "2026-07-01T15:00:00Z", total: 5000, lines: [] },
      { status: "refunded", createdAt: "2026-07-01T15:00:00Z", total: 7000, lines: [] },
    ],
    { from: "2026-07-01", to: "2026-07-02" },
  );
  check("stats: solo cobrados, agrupa por día de Santiago", s.revenue === 1000 && s.byDay[0].revenue === 1000 && s.byDay[1].revenue === 0 && s.byStatus.pending_payment === 1, s);

  section("Productos y stock");
  await saveProduct(testProduct({ "6": 1, "7": 5 }), "__test__");
  check("saveProduct/getProduct", (await getProduct(TEST_SLUG))?.name.startsWith("__test__") === true);
  check("adjustStock +2", (await adjustStock(TEST_SLUG, "7", 2, "__test__")) === 7);
  let rejected = false;
  try {
    await adjustStock(TEST_SLUG, "7", -50, "__test__");
  } catch {
    rejected = true;
  }
  check("adjustStock nunca < 0", rejected && (await stockOf("7")) === 7);
  await adjustStock(TEST_SLUG, "7", -2, "__test__");

  section("Pedidos: reserva, pago, cancelación");
  const o1 = await createOrder(orderInput(1, "7"));
  createdOrders.push(o1.orderNumber);
  check("número de pedido con formato", ORDER_NUMBER_PATTERN.test(o1.orderNumber), o1.orderNumber);
  check("stock reservado (7: 5→4)", o1.stockReserved && (await stockOf("7")) === 4, await stockOf("7"));
  check("timeline inicial", o1.timeline.length === 1 && o1.timeline[0].status === "pending_payment");
  check("getOrder minúsculas", (await getOrder(o1.orderNumber.toLowerCase()))?.orderNumber === o1.orderNumber);

  const paid = await markPaid(o1.orderNumber, { provider: "webpay", authorizationCode: "123456", cardLast4: "6623" });
  check("markPaid → paid", paid.status === "paid" && paid.payment.cardLast4 === "6623");
  const paidAgain = await markPaid(o1.orderNumber, { provider: "webpay" });
  check("markPaid idempotente (timeline igual)", paidAgain.timeline.length === paid.timeline.length);
  const cust = await getCustomer(TEST_EMAIL);
  check("cliente: 1 pedido y total gastado una sola vez", cust?.ordersCount === 1 && cust.totalSpent === o1.total, cust);

  let bad = false;
  try {
    await setOrderStatus(o1.orderNumber, "delivered");
  } catch (e) {
    bad = e instanceof InvalidTransitionError;
  }
  check("paid→delivered rechazada", bad);

  await attachPayment(o1.orderNumber, { provider: "webpay", installments: 3 });
  await attachShipment(o1.orderNumber, { trackingNumber: "TRK123" }, "__test__");
  await addOrderNote(o1.orderNumber, "nota de prueba", "__test__");
  const shipped = await setOrderStatus(o1.orderNumber, "shipped", "Despachado", "__test__");
  check("shipped con tracking y shippedAt", shipped.shipment.trackingNumber === "TRK123" && !!shipped.shipment.shippedAt && shipped.payment.installments === 3 && shipped.payment.cardLast4 === "6623");

  const o2 = await createOrder(orderInput(2, "7"));
  createdOrders.push(o2.orderNumber);
  check("segundo pedido reserva 2 (4→2)", (await stockOf("7")) === 2);
  const cancelled = await setOrderStatus(o2.orderNumber, "cancelled", "Prueba", "__test__");
  check("cancelar libera stock (2→4)", cancelled.status === "cancelled" && !cancelled.stockReserved && (await stockOf("7")) === 4, await stockOf("7"));
  const again = await setOrderStatus(o2.orderNumber, "cancelled");
  check("cancelar dos veces no libera doble", again.timeline.length === cancelled.timeline.length && (await stockOf("7")) === 4);

  const o3 = await createOrder(orderInput(1, "7"));
  createdOrders.push(o3.orderNumber);
  await setOrderStatus(o3.orderNumber, "payment_failed", "Rechazado", "__test__");
  check("payment_failed libera stock", (await stockOf("7")) === 4);

  const paidThenCancel = await createOrder(orderInput(1, "7"));
  createdOrders.push(paidThenCancel.orderNumber);
  await markPaid(paidThenCancel.orderNumber, { provider: "webpay" });
  await setOrderStatus(paidThenCancel.orderNumber, "cancelled", "Devuelto", "__test__");
  const cust2 = await getCustomer(TEST_EMAIL);
  check("cancelar pedido pagado: stock y métricas vuelven", (await stockOf("7")) === 4 && cust2?.ordersCount === 1, cust2);

  section("Carrera por la última unidad");
  // talla 6 tiene 1 unidad: 6 pedidos simultáneos, solo uno puede ganar.
  const results = await Promise.allSettled(Array.from({ length: 6 }, () => createOrder(orderInput(1, "6"))));
  const won = results.filter((r): r is PromiseFulfilledResult<Order> => r.status === "fulfilled");
  const lost = results.filter((r) => r.status === "rejected");
  won.forEach((r) => createdOrders.push(r.value.orderNumber));
  check("exactamente 1 ganador", won.length === 1, won.length);
  check("los demás fallan con OutOfStockError", lost.length === 5 && lost.every((r) => (r as PromiseRejectedResult).reason instanceof OutOfStockError), lost.map((r) => String((r as PromiseRejectedResult).reason)));
  check("stock queda en 0, no negativo", (await stockOf("6")) === 0, await stockOf("6"));

  // varias unidades en un mismo pedido con dos opciones distintas del mismo producto
  const multi = await createOrder(
    orderInput(1, "7", {
      lines: [
        { slug: TEST_SLUG, name: "x", option: "7", unitPrice: 10000, quantity: 2, lineTotal: 20000 },
        { slug: TEST_SLUG, name: "x", option: "6", unitPrice: 10000, quantity: 1, lineTotal: 10000 },
      ],
    }),
  ).catch((e) => e);
  check("pedido con opciones mezcladas sin stock en una → falla entero", multi instanceof OutOfStockError && (await stockOf("7")) === 4, String(multi));

  section("Expiración de pedidos sin pago");
  const stale = await createOrder(orderInput(1, "7"));
  createdOrders.push(stale.orderNumber);
  const before = await stockOf("7");
  await ddb().send(
    new UpdateCommand({ TableName: table("orders"), Key: { orderNumber: stale.orderNumber }, UpdateExpression: "SET createdAt = :c", ExpressionAttributeValues: { ":c": "2020-01-01T00:00:00.000Z" } }),
  );
  const expired = await expirePendingOrders({ webpayMinutes: 5, filter: (o) => o.customer.email === TEST_EMAIL });
  check("expirePendingOrders cancela y libera stock", expired.includes(stale.orderNumber) && (await getOrder(stale.orderNumber))?.status === "payment_failed" && (await stockOf("7")) === before + 1, expired);

  section("Listados");
  const byEmail = await listOrders({ email: TEST_EMAIL, limit: 3 });
  check("listOrders por email (paginado)", byEmail.items.length === 3 && !!byEmail.cursor && byEmail.items.every((o) => o.customer.email === TEST_EMAIL));
  const page2 = await listOrders({ email: TEST_EMAIL, limit: 3, cursor: byEmail.cursor });
  check("página 2 distinta", page2.items.length > 0 && page2.items[0].orderNumber !== byEmail.items[0].orderNumber);
  const byStatus = await listOrders({ status: "paid", limit: 5 });
  check("listOrders por estado", byStatus.items.every((o) => o.status === "paid"));
  const all = await listOrders({ limit: 2 });
  const all2 = await listOrders({ limit: 2, cursor: all.cursor });
  check("listOrders global con cursor", all.items.length === 2 && all2.items.every((o) => !all.items.some((x) => x.orderNumber === o.orderNumber)));

  section("Descuentos, suscriptores, estadísticas");
  await saveDiscount({ code: "__test__10", kind: "percent", value: 10, label: "Prueba", active: true, maxUses: 2 });
  check("getDiscount mayúsculas", (await getDiscount("__test__10"))?.code === "__TEST__10");
  const v = await validateDiscount("__test__10", 20000);
  check("validateDiscount ok 2.000", v.ok && v.amount === 2000, v);
  const usedBy = await Promise.all([1, 2, 3, 4].map(() => consumeDiscount("__test__10")));
  check("consumo atómico respeta maxUses=2", usedBy.filter(Boolean).length === 2, usedBy);
  check("validateDiscount agotado", !(await validateDiscount("__test__10", 20000)).ok);
  const sub = await subscribe("__test__@example.com", "admin");
  check("subscribe idempotente", (await subscribe("__test__@example.com", "footer")).unsubscribeToken === sub.unsubscribeToken);
  check("token inválido no da de baja", (await unsubscribeByToken(sub.unsubscribeToken + "x")) === null);
  check("unsubscribeByToken", (await unsubscribeByToken(sub.unsubscribeToken))?.status === "unsubscribed" && (await getSubscriber(sub.email))?.status === "unsubscribed");

  const today = santiagoDay(new Date());
  const stats = await getDashboardStats({ from: today, to: today });
  check("getDashboardStats devuelve estructura", Array.isArray(stats.byDay) && stats.byDay.length === 1 && typeof stats.revenue === "number" && Array.isArray(stats.lowStock), stats.byDay);
  check("stats incluye el pedido enviado de prueba", stats.orders >= 1 && stats.topProducts.some((p) => p.slug === TEST_SLUG), stats.topProducts);
}

async function cleanup() {
  const db = ddb();
  for (const n of createdOrders) await db.send(new DeleteCommand({ TableName: table("orders"), Key: { orderNumber: n } }));
  // Por si alguna creación falló a medias: barrer pedidos de prueba por correo.
  const sweep = await db.send(new ScanCommand({ TableName: table("orders"), FilterExpression: "customerEmail = :e", ExpressionAttributeValues: { ":e": TEST_EMAIL } }));
  for (const o of sweep.Items ?? []) await db.send(new DeleteCommand({ TableName: table("orders"), Key: { orderNumber: o.orderNumber } }));
  await db.send(new DeleteCommand({ TableName: table("products"), Key: { slug: TEST_SLUG } }));
  await db.send(new DeleteCommand({ TableName: table("customers"), Key: { email: TEST_EMAIL } }));
  await db.send(new DeleteCommand({ TableName: table("discounts"), Key: { code: "__TEST__10" } }));
  await db.send(new DeleteCommand({ TableName: table("subscribers"), Key: { email: TEST_EMAIL } }));
  const ids = [...createdOrders, TEST_SLUG, "__TEST__10"];
  const audit = await db.send(
    new ScanCommand({
      TableName: table("audit"),
      FilterExpression: "actor = :a OR entityId IN (" + ids.map((_, i) => `:i${i}`).join(",") + ")",
      ExpressionAttributeValues: { ":a": "__test__", ...Object.fromEntries(ids.map((id, i) => [`:i${i}`, id])) },
    }),
  );
  for (const a of audit.Items ?? []) await db.send(new DeleteCommand({ TableName: table("audit"), Key: { id: a.id } }));
}

try {
  await main();
} catch (error) {
  failures++;
  console.error("\nExcepción:", error);
} finally {
  await cleanup().catch((e) => console.error("limpieza falló:", e));
}
console.log(`\n${checks - failures}/${checks} comprobaciones OK${failures ? ` · ${failures} FALLARON` : ""}`);
process.exit(failures ? 1 : 0);
