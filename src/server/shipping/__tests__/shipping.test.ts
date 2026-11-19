/**
 * Pruebas de unidad del módulo de envíos (sin red, sin AWS).
 * Ejecutar: node --import ./src/server/shipping/__tests__/register.mjs --test src/server/shipping/__tests__/shipping.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { regions } from "@/lib/chile";
import { CHILEXPRESS_REGION_CODE, chilexpressCoversSnapshot, findCountyCode, snapshotAreas } from "../coverage";
import { fallbackServices } from "../fallback";
import { normalizeName } from "../normalize";
import { signRate, verifyRateToken, RATE_TTL_MS, type TokenContext } from "../token";
import { estimateParcel, weightBand } from "../weight";
import { zoneFor } from "../zones";
import { splitStreet } from "../address";

test("normalizeName quita tildes, mayúsculas y signos", () => {
  assert.equal(normalizeName("Ñuñoa"), "nunoa");
  assert.equal(normalizeName("O'Higgins"), "ohiggins");
  assert.equal(normalizeName("  San José de Maipo "), "sanjosedemaipo");
});

test("mapeo de comunas: las 346 comunas se resuelven en Chilexpress salvo las 2 sin cobertura", () => {
  const missing: string[] = [];
  let total = 0;
  for (const region of regions) {
    const areas = snapshotAreas(CHILEXPRESS_REGION_CODE[region.id]);
    assert.ok(areas.length > 0, `sin áreas para ${region.id}`);
    for (const comuna of region.comunas) {
      total++;
      if (!findCountyCode(areas, comuna)) missing.push(`${region.id}:${comuna}`);
    }
  }
  assert.equal(total, 346);
  assert.deepEqual(missing.sort(), ["AI:O'Higgins", "NB:San Fabián"].sort());
});

test("mapeo de comunas: casos puntuales y alias", () => {
  const rm = snapshotAreas("RM");
  assert.equal(findCountyCode(rm, "Providencia"), "PROV");
  assert.equal(findCountyCode(rm, "Santiago"), "STGO");
  assert.equal(findCountyCode(rm, "PROVIDENCIA"), "PROV");
  assert.equal(findCountyCode(snapshotAreas("R5"), "Llaillay"), findCountyCode(snapshotAreas("R5"), "Llay-Llay"));
  assert.ok(findCountyCode(snapshotAreas("R5"), "Llaillay"));
  assert.ok(findCountyCode(snapshotAreas("R12"), "Punta Arenas"));
  assert.ok(findCountyCode(snapshotAreas("R2"), "Antofagasta"));
  assert.equal(chilexpressCoversSnapshot("NB", "San Fabián"), false);
});

test("peso facturable: real vs volumétrico + 60 g de embalaje", () => {
  // 1 aro de 15 g + 60 g = 75 g reales; caja 16x12x6 → 0,288 kg volumétrico → manda el volumétrico.
  const small = estimateParcel({ itemsGrams: 15, packaging: { weightGrams: 60, l: 16, w: 12, h: 6 } });
  assert.equal(small.realKg, 0.08);
  assert.equal(small.volumetricKg, 0.29);
  assert.equal(small.billableKg, 0.29);
  // Un envío pesado: manda el peso real (3 kg de producto + 60 g).
  const heavy = estimateParcel({ itemsGrams: 3000, packaging: { weightGrams: 60, l: 16, w: 12, h: 6 } });
  assert.equal(heavy.realKg, 3.06);
  assert.equal(heavy.billableKg, 3.06);
  assert.equal(weightBand(heavy.billableKg), 4);
  assert.equal(weightBand(0.29), 1);
  // Mínimo 0,1 kg.
  assert.ok(estimateParcel({ itemsGrams: 0, packaging: { weightGrams: 0, l: 1, w: 1, h: 1 } }).billableKg >= 0.1);
});

const ctx: TokenContext = { region: "AN", comuna: "Antofagasta", freeEligible: false, weightBand: 1 };
const rate = { carrier: "chilexpress" as const, serviceCode: "CHX-4", price: 6490 };

test("HMAC: token válido se acepta", () => {
  const token = signRate(rate, ctx, 1_000);
  assert.equal(verifyRateToken({ ...rate, token }, ctx, 2_000), true);
});

test("HMAC: alterar el precio, el servicio, el transportista, la comuna o el tramo → rechazo", () => {
  const token = signRate(rate, ctx, 1_000);
  assert.equal(verifyRateToken({ ...rate, price: 0, token }, ctx, 2_000), false);
  assert.equal(verifyRateToken({ ...rate, price: 6489, token }, ctx, 2_000), false);
  assert.equal(verifyRateToken({ ...rate, serviceCode: "CHX-3", token }, ctx, 2_000), false);
  assert.equal(verifyRateToken({ ...rate, carrier: "bluex", token }, ctx, 2_000), false);
  assert.equal(verifyRateToken({ ...rate, token }, { ...ctx, comuna: "Calama" }, 2_000), false);
  assert.equal(verifyRateToken({ ...rate, token }, { ...ctx, region: "RM" }, 2_000), false);
  assert.equal(verifyRateToken({ ...rate, token }, { ...ctx, freeEligible: true }, 2_000), false);
  assert.equal(verifyRateToken({ ...rate, token }, { ...ctx, weightBand: 2 }, 2_000), false);
});

test("HMAC: comuna con otra grafía (tildes/mayúsculas) sigue siendo la misma", () => {
  const token = signRate(rate, { ...ctx, comuna: "Antofagasta" }, 1_000);
  assert.equal(verifyRateToken({ ...rate, token }, { ...ctx, comuna: "ANTOFAGASTA" }, 2_000), true);
});

test("HMAC: token expirado (30 min) → rechazo", () => {
  const token = signRate(rate, ctx, 1_000);
  assert.equal(verifyRateToken({ ...rate, token }, ctx, 1_000 + RATE_TTL_MS - 1), true);
  assert.equal(verifyRateToken({ ...rate, token }, ctx, 1_000 + RATE_TTL_MS + 1), false);
});

test("HMAC: no se puede extender la expiración editando el token", () => {
  const token = signRate(rate, ctx, 1_000);
  const sig = token.slice(token.indexOf(".") + 1);
  assert.equal(verifyRateToken({ ...rate, token: `${1_000 + RATE_TTL_MS * 100}.${sig}` }, ctx, 1_000 + RATE_TTL_MS + 5), false);
});

test("HMAC: tokens ausentes o mal formados → rechazo", () => {
  assert.equal(verifyRateToken({ ...rate, token: undefined }, ctx), false);
  assert.equal(verifyRateToken({ ...rate, token: "" }, ctx), false);
  assert.equal(verifyRateToken({ ...rate, token: "abc" }, ctx), false);
  assert.equal(verifyRateToken({ ...rate, token: "9999999999999.xxxx" }, ctx), false);
  assert.equal(verifyRateToken({ ...rate, token: "x".repeat(500) }, ctx), false);
});

test("zonas", () => {
  assert.equal(zoneFor("RM", "Providencia"), "rm");
  assert.equal(zoneFor("LL", "Puerto Montt"), "sur");
  assert.equal(zoneFor("AN", "Antofagasta"), "norte");
  assert.equal(zoneFor("MA", "Punta Arenas"), "extremo");
  assert.equal(zoneFor("VS", "Isla de Pascua"), "insular");
  assert.equal(zoneFor("VS", "Viña del Mar"), "central");
});

test("respaldo: tabla por zona, express solo RM, overrides desde settings, seguro", () => {
  const base = { billableKg: 0.5, declaredValue: 30000 };
  const rm = fallbackServices("chilexpress", { region: "RM", zone: "rm", ...base }, { fallbackShipping: [] });
  assert.deepEqual(rm.map((s) => [s.tier, s.price]), [["standard", 3990], ["express", 5990]]);
  const sur = fallbackServices("bluex", { region: "LL", zone: "sur", ...base }, { fallbackShipping: [] });
  assert.deepEqual(sur.map((s) => [s.tier, s.price]), [["standard", 6490]]);
  // Settings: una fila por región pisa el precio de la zona.
  const custom = fallbackServices("chilexpress", { region: "LL", zone: "sur", ...base }, {
    fallbackShipping: [{ id: "sur", name: "Sur", price: 7000, regions: ["AR", "LR", "LL"] }],
  });
  assert.equal(custom[0].price, 7000);
  // Override por transportista.
  const perCarrier = fallbackServices("bluex", { region: "LL", zone: "sur", ...base }, {
    fallbackShipping: [{ id: "bluex:sur", name: "x", price: 5900 }, { id: "sur", name: "Sur", price: 7000, regions: ["LL"] }],
  });
  assert.equal(perCarrier[0].price, 5900);
  // Bluex no llega a la isla; Chilexpress sí (tarifa alta).
  assert.equal(fallbackServices("bluex", { region: "VS", zone: "insular", ...base }, { fallbackShipping: [] }).length, 0);
  assert.equal(fallbackServices("chilexpress", { region: "VS", zone: "insular", ...base }, { fallbackShipping: [] })[0].price, 14990);
  // Kg adicionales y seguro (0,4% sobre $60.000).
  const heavy = fallbackServices("chilexpress", { region: "RM", zone: "rm", billableKg: 2.4, declaredValue: 100000 }, { fallbackShipping: [] });
  assert.equal(heavy[0].price, 3990 + 2 * 1000 + 400);
});

test("direcciones: calle, número y complemento", () => {
  assert.deepEqual(splitStreet("Av. Providencia 1234", "Depto. 52"), { street: "Av. Providencia", number: "1234", supplement: "Depto. 52" });
  assert.deepEqual(splitStreet("Los Aromos 45 depto 3"), { street: "Los Aromos", number: "45", supplement: "depto 3" });
  assert.equal(splitStreet("Camino sin número").number, "0");
});
