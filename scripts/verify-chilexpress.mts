/**
 * Verificación de Chilexpress de punta a punta contra el ambiente de PRUEBA (testservices.wschilexpress.com).
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/verify-chilexpress.mts
 *
 * Crea pedidos sintéticos CS-TESTH1x en carosaez-orders (se borran al final), genera OT y etiquetas REALES de prueba
 * (sin costo, no existen físicamente), guarda las etiquetas en S3 `private/labels/…` y las borra al final. NUNCA corre en
 * producción: aborta si CHILEXPRESS_ENV no es "test". No imprime la clave.
 */
import { DeleteCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { PDFDocument } from "pdf-lib";
import { ddb, table } from "@/server/aws";
import { serverEnv } from "@/server/env";
import { renderMail, previewMailData } from "@/server/mail";
import { getOrder } from "@/server/repos/orders";
import { chilexpress, ChilexpressError, classifyStatus, normalizePhone } from "@/server/shipping/chilexpress";
import { closeCertificate, getCertificatePdf, getClosedCertificate, getOpenCertificate } from "@/server/shipping/certificates";
import { createShipment, getChilexpressStatus } from "@/server/shipping";
import { ensureShipment, getLabelPdf, mergeLabels, syncTracking } from "@/server/shipping/fulfillment";
import { deleteObject, isPdf, readLabel } from "@/server/shipping/labels";
import type { Order } from "@/server/types";

const cx = serverEnv.carriers.chilexpress;
if (cx.environment !== "test") throw new Error("Este script solo corre contra PRUEBA (CHILEXPRESS_ENV=test).");
if (!cx.shippingKey || !cx.card) throw new Error("Faltan CHILEXPRESS_SHIPPING_KEY / CHILEXPRESS_CARD_NUMBER en .env.local.");
if (!serverEnv.media.bucket) throw new Error("Falta MEDIA_BUCKET (las etiquetas se guardan en S3).");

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

const now = new Date().toISOString();
const makeOrder = (orderNumber: string, over: Partial<Order> = {}): Order => ({
  orderNumber,
  status: "paid",
  createdAt: now,
  updatedAt: now,
  customer: { email: "prueba-h1@example.com", firstName: "Valentina", lastName: "Rojas", phone: "+56 9 8765 4321" },
  address: { region: "RM", comuna: "Santiago", address: "Av. Libertador Bernardo O'Higgins 1000", apartment: "Depto 12", notes: "Prueba automática, no entregar" },
  lines: [{ slug: "collar-prueba", name: "Collar de prueba", unitPrice: 30000, quantity: 1, lineTotal: 30000 }],
  subtotal: 30000,
  shippingPrice: 3990,
  total: 33990,
  shipment: { carrier: "chilexpress", serviceCode: "CHX-3", serviceName: "Chilexpress · Express", price: 3990 },
  payment: { provider: "webpay" },
  stockReserved: false,
  newsletterOptIn: false,
  timeline: [{ at: now, status: "paid", note: "Pedido de prueba (verify-chilexpress)", by: "system" }],
  ...over,
});

const created: string[] = [];
const labelKeys = new Set<string>();
const certKeys = new Set<string>();
const counterItems = new Set<string>();
async function put(order: Order) {
  await ddb().send(new PutCommand({ TableName: table("orders"), Item: { ...order, customerEmail: order.customer.email } }));
  created.push(order.orderNumber);
}

async function main() {
  section("Estado");
  const st = getChilexpressStatus();
  console.log("  ", JSON.stringify(st));
  check("modo = test, TCC configurada, cotizador inactivo (clave de Envíos sola)", st.mode === "test" && st.tccConfigured && !st.quoterActive);

  section("Normalización (puro)");
  check("teléfono +56 9 8765 4321 → 987654321", normalizePhone("+56 9 8765 4321") === "987654321");
  check("teléfono corto → vacío", normalizePhone("123") === "");
  check("estado EN PRE-RECEPCION → pending", classifyStatus("EN PRE-RECEPCION") === "pending");
  check("estado ENTREGADO → delivered; NO ENTREGADO → incident", classifyStatus("ENTREGADO") === "delivered" && classifyStatus("NO ENTREGADO") === "incident");
  check("plantilla admin_shipping_notice se renderiza", renderMail("admin_shipping_notice", previewMailData("admin_shipping_notice")).html.includes("Etiqueta"));

  section("Errores de negocio (sin tocar la base)");
  const probe = makeOrder("CS-TESTH1P");
  const send = (order: Order, serviceCode = "CHX-3") => createShipment(order, { carrier: "chilexpress", serviceCode });
  const code = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      return "OK";
    } catch (e) {
      return e instanceof ChilexpressError ? e.code : `ERR:${(e as Error).message}`;
    }
  };
  check("comuna sin cobertura (O'Higgins, Aysén) → NO_COVERAGE", (await code(() => send(makeOrder("CS-TESTH1P", { address: { region: "AI", comuna: "O'Higgins", address: "Calle 1 123" } })))) === "NO_COVERAGE");
  check("teléfono inválido → INVALID_PHONE", (await code(() => send({ ...probe, customer: { ...probe.customer, phone: "123" } }))) === "INVALID_PHONE");
  check("servicio inválido → SERVICE_UNAVAILABLE", (await code(() => send(probe, "CHX-9"))) === "SERVICE_UNAVAILABLE");
  const realCard = cx.card;
  (cx as { card: string }).card = "0";
  check("TCC en 0 → INVALID_TCC", (await code(() => send(probe))) === "INVALID_TCC");
  (cx as { card: string }).card = realCard;

  section("ensureShipment: crear OT y etiqueta");
  const A = "CS-TESTH1A";
  const B = "CS-TESTH1B";
  await put(makeOrder(A));
  await put(makeOrder(B, { address: { region: "VS", comuna: "Viña del Mar", address: "Calle Valparaíso 100", apartment: "Oficina 4" } }));
  const r1 = await ensureShipment(A, { actor: "verify", reason: "manual" });
  console.log("  ", r1.ok ? JSON.stringify({ created: r1.created, ot: r1.shipment.trackingNumber, cert: r1.shipment.certificateNumber, warnings: r1.warnings }) : JSON.stringify(r1));
  check("OT creada", r1.ok && r1.created && /^\d{9,15}$/.test(r1.ok ? (r1.shipment.trackingNumber ?? "") : ""));
  const orderA = await getOrder(A);
  const otA = orderA?.shipment.trackingNumber ?? "";
  check("pedido pasó a preparing con nota «Etiqueta Chilexpress generada · OT …»", orderA?.status === "preparing" && Boolean(orderA.timeline.some((t) => t.note?.includes(`Etiqueta Chilexpress generada · OT ${otA}`))));
  check("labelKey en private/labels/chilexpress/ y labelFormat pdf", Boolean(orderA?.shipment.labelKey?.startsWith("private/labels/chilexpress/")) && orderA?.shipment.labelFormat === "pdf");
  if (orderA?.shipment.labelKey) labelKeys.add(orderA.shipment.labelKey);
  const stored = orderA?.shipment.labelKey ? await readLabel(orderA.shipment.labelKey) : null;
  check("el objeto en S3 es un PDF (%PDF-)", Boolean(stored && isPdf(stored.body)), stored ? Buffer.from(stored.body.subarray(0, 8)).toString("latin1") : "sin objeto");
  const doc = stored ? await PDFDocument.load(stored.body) : null;
  check("PDF A4 de 1 página", Boolean(doc && doc.getPageCount() === 1 && Math.abs(doc.getPage(0).getWidth() - 595) < 3));
  check("pedido sin labelPending ni labelError", !orderA?.shipment.labelPending && !orderA?.shipment.labelError);
  check("certificado registrado", Boolean(orderA?.shipment.certificateNumber) && (await getOpenCertificate())?.certificateNumber === orderA?.shipment.certificateNumber);

  section("Idempotencia");
  const r2 = await ensureShipment(A, { actor: "verify", reason: "manual" });
  check("segunda llamada no duplica (created:false, misma OT)", r2.ok && !r2.created && r2.shipment.trackingNumber === otA);
  const [c1, c2] = await Promise.all([ensureShipment(B, { actor: "verify", reason: "manual" }), ensureShipment(B, { actor: "verify", reason: "manual" })]);
  const orderB = await getOrder(B);
  console.log("  ", JSON.stringify([c1.ok ? { created: c1.created } : c1.code, c2.ok ? { created: c2.created } : c2.code]));
  check("dos llamadas simultáneas: una sola OT", Boolean(orderB?.shipment.trackingNumber) && [c1, c2].filter((r) => r.ok && r.created).length === 1);
  if (orderB?.shipment.labelKey) labelKeys.add(orderB.shipment.labelKey);
  check("misma OT en ambos resultados", [c1, c2].every((r) => !r.ok || r.shipment.trackingNumber === orderB?.shipment.trackingNumber));
  const r3 = await ensureShipment(A, { actor: "auto", reason: "auto" });
  check("modo auto con OT existente: created:false", r3.ok && !r3.created);

  section("Etiquetas: lectura, térmica, unión");
  const pdfA = await getLabelPdf(A);
  check("getLabelPdf devuelve PDF", pdfA.ok && isPdf(pdfA.body));
  const thermal = await getLabelPdf(A, { format: "thermal" });
  const thermalDoc = thermal.ok ? await PDFDocument.load(thermal.body) : null;
  check("formato térmico: 1 página recortada (< 400×220 pt)", Boolean(thermalDoc && thermalDoc.getPage(0).getWidth() < 400 && thermalDoc.getPage(0).getHeight() < 220), thermalDoc?.getPage(0).getSize());
  const merged = await mergeLabels([A, B, "CS-NOEXISTE"]);
  const mergedDoc = merged.ok ? await PDFDocument.load(merged.body) : null;
  check("mergeLabels: 2 páginas y el pedido inexistente queda en `missing`", Boolean(merged.ok && mergedDoc?.getPageCount() === 2 && merged.missing.length === 1));
  const sheet = await mergeLabels([A, B], { layout: "sheet" });
  const sheetDoc = sheet.ok ? await PDFDocument.load(sheet.body) : null;
  check("mergeLabels layout sheet: 2 etiquetas en 1 hoja A4", Boolean(sheetDoc?.getPageCount() === 1));

  section("Seguimiento");
  const tr = await chilexpress.track(otA, { reference: A });
  console.log("  ", JSON.stringify({ status: tr.status, phase: tr.phase, events: tr.events.length }));
  check("track devuelve estado y fase pending (OT recién creada)", tr.status.length > 0 && tr.phase === "pending");
  const sync = await syncTracking({ limit: 20 });
  console.log("  ", JSON.stringify({ checked: sync.checked, updated: sync.updated, shipped: sync.shipped, delivered: sync.delivered, errors: sync.errors }));
  check("syncTracking consulta nuestras OT sin errores", sync.checked >= 2 && sync.errors.length === 0, sync.errors);
  const afterSync = await getOrder(A);
  check("historial guardado (trackingStatus) y sin cambio de estado (pre-recepción)", Boolean(afterSync?.shipment.trackingStatus) && afterSync?.status === "preparing");

  section("Certificado de retiro");
  const openBefore = await getOpenCertificate();
  const certNumber = openBefore?.certificateNumber ?? "";
  check("certificado abierto con ≥ 2 piezas", Boolean(certNumber) && (openBefore?.pieces ?? 0) >= 2, openBefore);
  const closed = await closeCertificate(certNumber, { actor: "verify" });
  console.log("  ", JSON.stringify(closed.ok ? { cert: closed.certificateNumber, pieces: closed.pieces, key: closed.pdfKey } : closed));
  check("cierre OK con PDF en private/certificates/", closed.ok && Boolean(closed.pdfKey?.startsWith("private/certificates/")));
  if (closed.ok && closed.pdfKey) certKeys.add(closed.pdfKey);
  counterItems.add(`chilexpress-certificate:test:closed:${certNumber}`);
  const pdfCert = await getCertificatePdf(certNumber);
  check("PDF del certificado se lee", pdfCert.ok && isPdf(pdfCert.body));
  const closedAgain = await closeCertificate(certNumber, { actor: "verify", notify: false });
  check("cerrar de nuevo es idempotente", closedAgain.ok && closedAgain.alreadyClosed);
  check("registro cerrado guardado", Boolean((await getClosedCertificate(certNumber))?.pdfKey));
  const C = "CS-TESTH1C";
  await put(makeOrder(C));
  const r4 = await ensureShipment(C, { actor: "verify", reason: "manual" });
  const orderC = await getOrder(C);
  if (orderC?.shipment.labelKey) labelKeys.add(orderC.shipment.labelKey);
  check("tras el cierre, la siguiente OT abre un certificado NUEVO", r4.ok && Boolean(orderC?.shipment.certificateNumber) && orderC?.shipment.certificateNumber !== certNumber, { before: certNumber, after: orderC?.shipment.certificateNumber });

  section("Rechazos");
  const rEstado = await ensureShipment(A.replace("H1A", "H1Z"), { actor: "verify", reason: "manual" });
  check("pedido inexistente → ORDER_NOT_FOUND", !rEstado.ok && rEstado.code === "ORDER_NOT_FOUND");
  await put(makeOrder("CS-TESTH1R", { shipment: { carrier: "bluex", serviceCode: "BX", serviceName: "Blue", price: 0 } }));
  const rBlue = await ensureShipment("CS-TESTH1R", { actor: "verify", reason: "manual" });
  check("transportista distinto → NOT_CHILEXPRESS", !rBlue.ok && rBlue.code === "NOT_CHILEXPRESS");
}

try {
  await main();
} catch (error) {
  failures++;
  console.error("\nERROR inesperado:", error instanceof Error ? error.stack : error);
} finally {
  section("Limpieza");
  for (const key of [...labelKeys, ...certKeys]) await deleteObject(key).catch((e) => console.log("  no se pudo borrar", key, e.message));
  for (const n of created) await ddb().send(new DeleteCommand({ TableName: table("orders"), Key: { orderNumber: n } })).catch(() => undefined);
  const items = [...counterItems, "chilexpress-certificate:test:open", ...created.map((n) => `lock:label:${n}`)];
  for (const name of items) await ddb().send(new DeleteCommand({ TableName: table("counters"), Key: { name } })).catch(() => undefined);
  console.log(`  pedidos de prueba borrados: ${created.length}; objetos S3 borrados: ${labelKeys.size + certKeys.size}`);
  console.log(`\n${checks - failures}/${checks} verificaciones OK${failures ? ` · ${failures} FALLARON` : ""}`);
  process.exit(failures ? 1 : 0);
}
