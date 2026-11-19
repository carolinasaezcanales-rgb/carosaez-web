/**
 * Pruebas de generación de OT, errores de negocio, seguimiento y reglas puras de remitente/etiquetas (con `fetch` simulado;
 * el contrato real se verificó contra PRUEBA con scripts/verify-chilexpress.mts).
 * Ejecutar: node --import ./src/server/shipping/__tests__/register.mjs --test src/server/shipping/__tests__/ship.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";

process.env.CHILEXPRESS_SHIPPING_KEY = "test-ship";
process.env.CHILEXPRESS_CARD_NUMBER = "18578680";
process.env.CHILEXPRESS_ENV = "test";
process.env.CHILEXPRESS_ORIGIN_COUNTY = "PROV";
delete process.env.MEDIA_BUCKET;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Call = { url: string; method?: string; headers: Record<string, string>; body?: any };
const calls: Call[] = [];
const realFetch = globalThis.fetch;

function mockFetch(handler: (c: Call) => { status?: number; json: unknown }) {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: Call = { url: String(input), method: init?.method, headers: (init?.headers ?? {}) as Record<string, string>, body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    const out = handler(call);
    return new Response(JSON.stringify(out.json), { status: out.status ?? 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
}

const geo = { coverageAreas: [{ countyCode: "STGO", countyName: "SANTIAGO CENTRO" }, { countyCode: "PROV", countyName: "PROVIDENCIA" }], statusCode: 0 };

const order = (over: Record<string, unknown> = {}) =>
  ({
    orderNumber: "CS-ABC123",
    status: "paid",
    createdAt: "",
    updatedAt: "",
    customer: { email: "c@example.com", firstName: "Valentina", lastName: "Rojas Álvarez", phone: "+56 9 8765 4321" },
    address: { region: "RM", comuna: "Santiago", address: "Av. Libertador Bernardo O'Higgins 1000", apartment: "Depto 12 torre norte" },
    lines: [],
    subtotal: 30000,
    shippingPrice: 0,
    total: 30000,
    shipment: { carrier: "chilexpress", serviceCode: "CHX-3", serviceName: "Express", price: 0 },
    payment: { provider: "webpay" },
    stockReserved: false,
    newsletterOptIn: false,
    timeline: [],
    ...over,
  }) as never;

const input = (over: Record<string, unknown> = {}) => ({
  order: order(),
  serviceCode: "CHX-3",
  billableKg: 0.295,
  dimensionsCm: { l: 16, w: 12, h: 6 },
  declaredValue: 30000,
  certificateNumber: "712678919536",
  sender: { name: "Caro Sáez Joyas", phone: "+56 9 1111 2222", email: "hola@carosaez.cl", address: "Av. Providencia 1234" },
  ...over,
});

const okOt = { statusCode: 0, data: { header: { certificateNumber: 712678919536, countOfGeneratedOrders: 1 }, detail: [{ transportOrderNumber: 712678919680, statusCode: 0, label: { labelType: "PDF", labelData: "" } }] } };

test("createShipment: payload con labelType 4 (PDF), certificado, teléfonos de 9 dígitos, peso a 2 decimales y referencia = pedido", async () => {
  calls.length = 0;
  mockFetch((c) => (c.url.includes("/georeference/") ? { json: geo } : { json: okOt }));
  try {
    const { chilexpress } = await import("../chilexpress");
    assert.equal(chilexpress.canShip(), true);
    const out = await chilexpress.createShipment(input() as never);
    const post = calls.find((c) => c.url.endsWith("/transport-orders/api/v1.0/transport-orders"))!;
    assert.equal(post.headers["Ocp-Apim-Subscription-Key"], "test-ship");
    const { header, details } = post.body;
    assert.deepEqual(header, { certificateNumber: 712678919536, customerCardNumber: "18578680", countyOfOriginCoverageCode: "PROV", labelType: 4 });
    const d = details[0];
    assert.equal(d.packages[0].weight, "0.30");
    assert.equal(d.packages[0].serviceDeliveryCode, "3");
    assert.equal(d.packages[0].deliveryReference, "CS-ABC123");
    assert.equal(d.packages[0].declaredValue, "30000");
    assert.deepEqual(d.contacts.map((c: { phoneNumber: string }) => c.phoneNumber), ["911112222", "987654321"]);
    const dest = d.addresses.find((a: { addressType: string }) => a.addressType === "DEST");
    assert.equal(dest.countyCoverageCode, "STGO");
    assert.ok(dest.streetName.length + dest.streetNumber.length + dest.supplement.length <= 47);
    assert.equal(out.trackingNumber, "712678919680");
    assert.equal(out.certificateNumber, "712678919536");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("createShipment: error por OT (statusCode 99 en cabecera, motivo en detail[0]) se traduce a un código estable", async () => {
  mockFetch((c) =>
    c.url.includes("/georeference/")
      ? { json: geo }
      : { json: { statusCode: 99, statusDescription: "Ninguno de los detalles de generación de OT fue exitoso", data: { header: { countOfGeneratedOrders: 0 }, detail: [{ transportOrderNumber: 0, statusCode: -4, statusDescription: "Dimensiones y/o peso de la pieza son inválidos" }] } } },
  );
  try {
    const { chilexpress } = await import("../chilexpress");
    await assert.rejects(() => chilexpress.createShipment(input() as never), (e: { code?: string }) => e.code === "INVALID_PACKAGE");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("createShipment: HTTP 400 con -3 (TCC) → INVALID_TCC no reintentable; HTTP 503 → CARRIER_UNAVAILABLE reintentable; 401 → CARRIER_AUTH", async () => {
  const { chilexpress } = await import("../chilexpress");
  const cases: [number, unknown, string, boolean][] = [
    [400, { data: null, statusCode: -3, statusDescription: "La Tarjeta Chilexpress (TCC) se encuentra vacía o en 0." }, "INVALID_TCC", false],
    [503, { message: "Service Unavailable" }, "CARRIER_UNAVAILABLE", true],
    [401, { statusCode: 401, message: "Access denied" }, "CARRIER_AUTH", false],
  ];
  for (const [status, json, code, retryable] of cases) {
    mockFetch((c) => (c.url.includes("/georeference/") ? { json: geo } : { status, json }));
    try {
      await assert.rejects(
        () => chilexpress.createShipment(input() as never),
        (e: { code?: string; retryable?: boolean }) => e.code === code && e.retryable === retryable,
        `${status} → ${code}`,
      );
    } finally {
      globalThis.fetch = realFetch;
    }
  }
});

test("createShipment: validaciones locales (teléfono, servicio, cobertura) sin llamar a la API de envíos", async () => {
  calls.length = 0;
  mockFetch((c) => (c.url.includes("/georeference/") ? { json: geo } : { json: okOt }));
  try {
    const { chilexpress } = await import("../chilexpress");
    const codeOf = (p: Promise<unknown>) => p.then(() => "OK", (e: { code?: string }) => e.code);
    assert.equal(await codeOf(chilexpress.createShipment(input({ order: order({ customer: { email: "c@example.com", firstName: "A", lastName: "B", phone: "123" } }) }) as never)), "INVALID_PHONE");
    assert.equal(await codeOf(chilexpress.createShipment(input({ serviceCode: "CHX-9" }) as never)), "SERVICE_UNAVAILABLE");
    assert.equal(await codeOf(chilexpress.createShipment(input({ sender: { name: "X", phone: "", email: "a@b.cl" } }) as never)), "SENDER_INCOMPLETE");
    assert.equal(calls.filter((c) => c.url.includes("/transport-orders/")).length, 0);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("track: usa el RUT de PRUEBA, fase pending para «EN PRE-RECEPCION» y delivered con fecha de entrega", async () => {
  calls.length = 0;
  const base = { transportOrderData: { transportOrderNumber: "712678919455", status: "EN PRE-RECEPCION" }, deliveryData: { deliveryDateTime: "" }, trackingEvents: [] };
  mockFetch(() => ({ json: { statusCode: 0, data: base } }));
  try {
    const { chilexpress } = await import("../chilexpress");
    const t = await chilexpress.track("712678919455", { reference: "CS-ABC123" });
    assert.equal(calls[0].body.rut, 96756430);
    assert.equal(calls[0].body.transportOrderNumber, 712678919455);
    assert.equal(t.status, "EN PRE-RECEPCION");
    assert.equal(t.phase, "pending");
    mockFetch(() => ({ json: { statusCode: 0, data: { ...base, transportOrderData: { status: "ENTREGADO" }, deliveryData: { deliveryDateTime: "2026-11-03T15:00:00", receptorName: "ANA" }, trackingEvents: [{ eventDate: "03/11/2026", eventHour: "15:00", description: "ENTREGADO", location: "SANTIAGO" }] } } }));
    const d = await chilexpress.track("712678919455");
    assert.equal(d.phase, "delivered");
    assert.equal(d.receiver, "ANA");
    assert.deepEqual(d.events, [{ at: "03/11/2026 15:00", text: "ENTREGADO", location: "SANTIAGO" }]);
    mockFetch(() => ({ status: 400, json: { data: null, statusCode: -41, statusDescription: "La OT no se encuentra disponible para consultar" } }));
    await assert.rejects(() => chilexpress.track("1"), (e: { code?: string }) => e.code === "TRACKING_NOT_AVAILABLE");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("clasificación de estados: pendiente, en tránsito, entregado e incidencias", async () => {
  const { classifyStatus } = await import("../chilexpress");
  assert.equal(classifyStatus("EN PRE-RECEPCION"), "pending");
  assert.equal(classifyStatus("EN RUTA DE REPARTO"), "in_transit");
  assert.equal(classifyStatus("Recepcionado en centro de distribución"), "in_transit");
  assert.equal(classifyStatus("ENTREGADO"), "delivered");
  assert.equal(classifyStatus("EN TRANSITO", { deliveredAt: "2026-11-03" }), "delivered");
  for (const s of ["NO ENTREGADO", "DEVUELTO AL REMITENTE", "Dirección incorrecta"]) assert.equal(classifyStatus(s), "incident", s);
});

test("fitAddress: calle + número + complemento ≤ 47 caracteres y el número nunca se corta", async () => {
  const { fitAddress, splitStreet } = await import("../address");
  const parts = fitAddress(splitStreet("Avenida Libertador General Bernardo O'Higgins Riquelme 12345, departamento 1203 torre norte edificio central", "oficina 77"));
  assert.ok(parts.street.length + parts.number.length + parts.supplement.length <= 47, JSON.stringify(parts));
  assert.equal(parts.number, "12345");
  const short = fitAddress({ street: "Los Leones", number: "100", supplement: "Depto 4" });
  assert.deepEqual(short, { street: "Los Leones", number: "100", supplement: "Depto 4" });
});

test("normalizePhone y contactName", async () => {
  const { normalizePhone, contactName } = await import("../chilexpress");
  assert.equal(normalizePhone("+56 9 8765 4321"), "987654321");
  assert.equal(normalizePhone("56987654321"), "987654321");
  assert.equal(normalizePhone("9 8765 4321"), "987654321");
  assert.equal(normalizePhone("12345"), "");
  assert.equal(contactName("  Valentina  Rojas Álvarez "), "VALENTINA ROJAS ALVAREZ");
  assert.equal(contactName("", "CLIENTE"), "CLIENTE");
});

test("remitente: datos de ejemplo o incompletos se detectan; los reales pasan", async () => {
  const { senderProblems, resolveShipping, DEFAULT_SHIPPING_SETTINGS } = await import("../settings");
  const placeholder = resolveShipping(undefined, { phone: "+56 9 1234 5678", address: "Providencia, Santiago", contactEmail: "hola@carosaez.cl", storeName: "Caro Sáez Joyas" });
  assert.deepEqual(senderProblems(placeholder), ["teléfono", "dirección (calle y número)"]);
  const real = resolveShipping({ autoLabel: true, senderName: "Caro Sáez Joyas", senderPhone: "+56 9 4444 5555", senderEmail: "hola@carosaez.cl", senderAddress: "Av. Providencia 1234, of. 2" });
  assert.deepEqual(senderProblems(real), []);
  assert.equal(DEFAULT_SHIPPING_SETTINGS.autoLabel, true);
  assert.equal(resolveShipping({ ...real, certificateCloseHour: 17 }).certificateCloseHour, 17);
  assert.equal(resolveShipping({ ...real, certificateCloseHour: 40 }).certificateCloseHour, null);
});

test("hasRealShipment: SIM- y SIMULADO no cuentan como OT real", async () => {
  const { hasRealShipment } = await import("../fulfillment");
  const base = { carrier: "chilexpress", serviceCode: "CHX-3", serviceName: "x", price: 0 } as const;
  assert.equal(hasRealShipment({ ...base }), false);
  assert.equal(hasRealShipment({ ...base, trackingNumber: "SIM-123456789", reference: "SIMULADO" }), false);
  assert.equal(hasRealShipment({ ...base, trackingNumber: "712678919680", reference: "712678919680" }), true);
});

test("isPdf distingue PDF de JPEG (labelType 2 entrega un JPEG de baja resolución)", async () => {
  const { isPdf } = await import("../labels");
  assert.equal(isPdf(Buffer.from("%PDF-1.4 ...")), true);
  assert.equal(isPdf(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])), false);
});
