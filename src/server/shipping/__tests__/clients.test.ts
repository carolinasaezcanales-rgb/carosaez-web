/**
 * Pruebas de los clientes con `fetch` simulado (el contrato de las respuestas NO está verificado con credenciales reales:
 * estas pruebas solo aseguran que el código interpreta la forma documentada).
 * Ejecutar: node --import ./src/server/shipping/__tests__/register.mjs --test src/server/shipping/__tests__/clients.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";

process.env.CHILEXPRESS_RATES_KEY = "test-rates";
process.env.CHILEXPRESS_SHIPPING_KEY = "test-ship";
process.env.CHILEXPRESS_CARD_NUMBER = "18578680";
process.env.CHILEXPRESS_ENV = "test";
process.env.BLUEX_API_KEY = "test-bx";
process.env.BLUEX_DOMAIN = "carosaez.cl";
process.env.BLUEX_ORIGIN_COMUNA = "SCL";

type Call = { url: string; method?: string; headers: Record<string, string>; body?: unknown };
const calls: Call[] = [];
const realFetch = globalThis.fetch;

function mockFetch(handler: (c: Call) => unknown) {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: Call = {
      url: String(input),
      method: init?.method,
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(call);
    const out = handler(call);
    return new Response(JSON.stringify(out), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
}

const base = {
  region: "LL" as const,
  comuna: "Puerto Montt",
  zone: "sur" as const,
  billableKg: 0.29,
  dimensionsCm: { l: 16, w: 12, h: 6 },
  declaredValue: 25000,
};

test("Chilexpress: cotiza con la clave en Ocp-Apim-Subscription-Key y elige el estándar más barato", async () => {
  calls.length = 0;
  mockFetch((c) => {
    if (c.url.includes("/georeference/")) {
      return {
        coverageAreas: [
          { countyCode: "PMNT", countyName: "PUERTO MONTT", regionCode: "R10" },
          { countyCode: "PROV", countyName: "PROVIDENCIA", regionCode: "RM" },
        ],
        statusCode: 0,
      };
    }
    return {
      statusCode: 0,
      data: {
        courierServiceOptions: [
          { serviceTypeCode: 2, serviceDescription: "PRIORITARIO", serviceValue: "9500" },
          { serviceTypeCode: 4, serviceDescription: "EXTENDIDO", serviceValue: "5200" },
          { serviceTypeCode: 3, serviceDescription: "EXPRESS", serviceValue: "6100" },
          { serviceTypeCode: "LDEV", serviceDescription: "DEVOLUCION", serviceValue: "1000" },
        ],
      },
    };
  });
  try {
    const { chilexpress } = await import("../chilexpress");
    assert.equal(chilexpress.canQuote(), true);
    const rows = await chilexpress.quote(base);
    const rating = calls.find((c) => c.url.includes("/rating/"))!;
    assert.equal(rating.url, "https://testservices.wschilexpress.com/rating/api/v1.0/rates/courier");
    assert.equal(rating.headers["Ocp-Apim-Subscription-Key"], "test-rates");
    const body = rating.body as Record<string, unknown>;
    assert.equal(body.originCountyCode, "PROV");
    assert.equal(body.destinationCountyCode, "PMNT");
    assert.deepEqual(body.package, { weight: "0.29", height: "6", width: "12", length: "16" });
    assert.equal(rows.length, 1); // Prioritario solo en la RM
    assert.deepEqual([rows[0].serviceCode, rows[0].price, rows[0].live, rows[0].tier], ["CHX-4", 5200, true, "standard"]);
    const rm = await chilexpress.quote({ ...base, region: "RM", comuna: "Providencia", zone: "rm" });
    assert.deepEqual(rm.map((r) => r.serviceCode).sort(), ["CHX-2", "CHX-4"]);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("Chilexpress: statusCode distinto de 0 es error (para que el índice use el respaldo)", async () => {
  mockFetch((c) =>
    c.url.includes("/georeference/")
      ? { coverageAreas: [{ countyCode: "PMNT", countyName: "PUERTO MONTT" }], statusCode: 0 }
      : { statusCode: 99, statusDescription: "Cobertura no válida", data: null },
  );
  try {
    const { chilexpress } = await import("../chilexpress");
    await assert.rejects(() => chilexpress.quote(base), /Cobertura no válida/);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("Blue Express: geolocaliza, cotiza EX (y PY en RM) con x-api-key y valor declarado", async () => {
  calls.length = 0;
  mockFetch((c) => {
    if (c.url.endsWith("/bxgeo")) return { regionCode: "LL", districtCode: "PMT", porcentageDeExito: "95%" };
    const b = c.body as { serviceType: string };
    return { code: "00", data: { total: b.serviceType === "EX" ? 5890 : 8990, promiseDay: "3", nameService: "x", isShipmentFree: false } };
  });
  try {
    const { bluex } = await import("../bluex");
    assert.equal(bluex.canQuote(), true);
    const rows = await bluex.quote(base);
    const pricing = calls.find((c) => c.url.endsWith("/eplin/pricing/v1"))!;
    assert.equal(pricing.url, "https://eplin.api.blue.cl/eplin/pricing/v1");
    assert.equal(pricing.headers["x-api-key"], "test-bx");
    assert.equal(pricing.headers.price, "25000");
    const body = pricing.body as { from: unknown; to: unknown; datosProducto: { bultos: unknown[] } };
    assert.deepEqual(body.from, { country: "CL", district: "SCL" });
    assert.deepEqual(body.to, { country: "CL", state: "LL", district: "PMT" });
    assert.deepEqual(body.datosProducto.bultos, [{ ancho: 12, largo: 16, alto: 6, pesoFisico: 0.29 }]);
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].serviceCode, rows[0].price, rows[0].etaDays], ["BX-EX", 5890, { min: 3, max: 3 }]);
    const rm = await bluex.quote({ ...base, region: "RM", comuna: "Providencia", zone: "rm" });
    assert.deepEqual(rm.map((r) => r.serviceCode).sort(), ["BX-EX", "BX-PY"]);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("Blue Express: código de respuesta de error o geolocalización baja → rechaza", async () => {
  mockFetch((c) => (c.url.endsWith("/bxgeo") ? { regionCode: "LL", districtCode: "XXX", porcentageDeExito: "40%" } : { code: "99" }));
  try {
    const { bluex } = await import("../bluex");
    await assert.rejects(() => bluex.quote({ ...base, comuna: "Calbuco" }), /no reconoció/);
  } finally {
    globalThis.fetch = realFetch;
  }
});
