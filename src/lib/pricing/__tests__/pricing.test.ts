/**
 * Pruebas del motor de precio sugerido (sin red, sin AWS). Los valores esperados están calculados a mano
 * con los parámetros por defecto (IVA 19 %, margen 55 %, mínimo 40 %, comisión 3,5 %, devoluciones 2 %, envío 0 %,
 * embalaje por pieza caja $1.200 + etiqueta $300 y bolsa kraft $500 por pedido → $2.000 con N = 1).
 * Ejecutar: node --import ./src/lib/pricing/__tests__/register.mjs --test src/lib/pricing/__tests__/pricing.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_PRICING_PARAMS,
  marginAtPrice,
  marginBand,
  marginTable,
  breakEvenPrice,
  packagingPerUnit,
  unitCost,
  nextAbove,
  priceLight,
  pricingParamsSchema,
  resolvePricing,
  roundNearest,
  roundUp,
  suggestPrice,
  type Comparable,
} from "../index";

const P = DEFAULT_PRICING_PARAMS;
const R = P.rounding;

test("redondeo psicológico: …990 sobre $12.000 y …490/…990 bajo $12.000", () => {
  assert.equal(roundNearest(37727.4, R), 37990);
  assert.equal(roundNearest(36990.4, R), 36990);
  assert.equal(roundNearest(37490, R), 37990); // empate → arriba
  assert.equal(roundNearest(5542.5, R), 5490);
  assert.equal(roundNearest(5800, R), 5990);
  assert.equal(roundNearest(100, R), 490);
  assert.equal(roundNearest(12100, R), 11990);
  assert.equal(roundNearest(12600, R), 12990);
  assert.equal(roundUp(24724.3, R), 24990);
  assert.equal(roundUp(24990, R), 24990);
  assert.equal(roundUp(3928.2, R), 3990);
  assert.equal(roundUp(11991, R), 12990);
  assert.equal(nextAbove(37990, R), 38990);
  assert.equal(roundNearest(1234.4, { ...R, enabled: false }), 1234);
});

test("Collar Latido Libre (acero quirúrgico, costo de compra $9.990): costo unitario $11.990", () => {
  // costo unitario = 9.990 + 1.200 + 300 + 500/1 = 11.990
  // sugerido: 11.990 / (1 − 0,55×1,00 − 0,035 − 0,02) = 11.990 / 0,395 = 30.354,4 → bruto 36.121,7 → 35.990
  // mínimo:   11.990 / (1 − 0,40 − 0,055) = 22.000 → bruto 26.180 → 26.990 (hacia arriba)
  // premium:  35.990 × 1,15 = 41.388,5 → 40.990
  const s = suggestPrice({ slug: "collar-latido-libre", category: "collares", material: "acero-quirurgico", costPrice: 9990, price: 9990 }, P);
  assert.equal(unitCost(9990, P), 11990);
  assert.equal(s.mode, "costo");
  assert.equal(s.suggested, 35990);
  assert.equal(s.minimum, 26990);
  assert.equal(s.premium, 40990);
  assert.equal(s.confidence, "media"); // política sin revisar
  assert.equal(s.delta, 35990 - 9990);
  // a $9.990 (= el costo) hay pérdida: neto 8.395,0 − 3,5 % − 2 % − 11.990 = −4.056,76 → margen −48,3 %
  assert.ok(Math.abs((s.currentMargin ?? 0) - -0.4832382382382383) < 1e-9);
  assert.equal(marginBand(9990, s), "bajo-minimo");
  assert.equal(priceLight(9990, s), "rojo");
  assert.equal(s.costWithVat, Math.ceil(11990 * 1.19));
});

test("con costo $10.000 (plata 925): sugerido, mínimo y premium a mano", () => {
  // 12.000 / 0,3675 = 32.653,1 → bruto 38.857,1 → 38.990 ; mínimo 12.000 / 0,545 = 22.018,3 → 26.201,8 → 26.990 ; premium 44.990
  const s = suggestPrice({ category: "aros", material: "plata-925", costPrice: 10000, price: 29990 }, P);
  assert.deepEqual([s.suggested, s.minimum, s.premium], [38990, 26990, 44990]);
  assert.ok(Math.abs((s.deltaPct ?? 0) - 9000 / 29990) < 1e-9);
});

test("acero quirúrgico ($4.000), plata con baño de oro ($15.000) y producto barato ($1.000)", () => {
  const acero = suggestPrice({ category: "aros", material: "acero-quirurgico", costPrice: 4000 }, P);
  assert.deepEqual([acero.suggested, acero.minimum, acero.premium], [17990, 13990, 20990]);
  const oro = suggestPrice({ category: "collares", material: "plata-925-bano-oro", costPrice: 15000 }, P);
  assert.deepEqual([oro.suggested, oro.minimum, oro.premium], [59990, 37990, 68990]);
  const barato = suggestPrice({ category: "aros", material: "acero-quirurgico", costPrice: 1000 }, P);
  assert.deepEqual([barato.suggested, barato.minimum, barato.premium], [8990, 6990, 10490]);
});

test("el factor de categoría multiplica el margen objetivo", () => {
  const params = resolvePricing({ ...P, categoryFactors: { ...P.categoryFactors, sets: 0.9 } });
  const s = suggestPrice({ category: "sets", material: "acero-quirurgico", costPrice: 4000 }, params);
  // margen efectivo 0,495 → 6.000 / (1 − 0,495 − 0,055) = 13.333,3 → bruto 15.866,7 → 15.990 (más cercano)
  assert.equal(s.suggested, 15990);
  assert.ok(Math.abs((s.margins?.effectiveTarget ?? 0) - 0.495) < 1e-12);
});

test("IVA recuperable (apagado por defecto): costo y embalaje se dividen por 1,19", () => {
  const on = resolvePricing({ ...P, vatRecoverable: true });
  assert.equal(P.vatRecoverable, false);
  assert.ok(Math.abs(unitCost(9990, on) - 11990 / 1.19) < 1e-9);
  const s = suggestPrice({ category: "collares", material: "acero-quirurgico", costPrice: 9990 }, on);
  // 10.075,6 / 0,395 = 25.508,1 → bruto 30.354,6 → 29.990 (más cercano)
  assert.equal(s.suggested, 29990);
  assert.ok(s.suggested < 35990);
});

test("la bolsa kraft se reparte entre las N unidades del pedido (N = 1 en la sugerencia)", () => {
  assert.equal(packagingPerUnit(P, 1), 2000);
  assert.equal(packagingPerUnit(P, 2), 1750);
  assert.equal(packagingPerUnit(P, 5), 1600);
  assert.equal(unitCost(9990, P, 5), 9990 + 1600);
});

test("margen actual: precio $37.990 con costo $10.000 → 56,91 %", () => {
  const s = suggestPrice({ category: "aros", material: "plata-925", costPrice: 10000, price: 37990 }, P);
  assert.ok(Math.abs((s.currentMargin ?? 0) - 0.5691116083179784) < 1e-9);
  assert.ok(Math.abs(marginAtPrice(37990, 10000, P) - 0.5691116083179784) < 1e-12);
  assert.equal(s.delta, 1000);
});

test("el desglose suma el precio final y el margen real sale del precio redondeado", () => {
  const s = suggestPrice({ category: "aros", material: "plata-925", costPrice: 10000 }, P);
  const get = (k: string) => s.breakdown.find((l) => l.key === k)?.amount ?? NaN;
  const sum = get("cost") + get("packaging") + get("bag") + get("fee") + get("returns") + get("margin");
  assert.ok(Math.abs(sum - get("net")) < 1e-6);
  assert.ok(Math.abs(get("net") + get("vat") - s.suggested) < 1e-6);
  assert.equal(get("total"), 38990);
  assert.equal(get("bag"), 500);
  assert.equal(get("packaging"), 1500);
  assert.equal(s.breakdown.some((l) => l.key === "shipping"), false); // 0 % de absorción: no se lista
});

test("nunca sugiere menos que el costo con IVA (aunque el redondeo caiga abajo)", () => {
  const params = resolvePricing({ ...P, boxCost: 0, labelCost: 0, bagCost: 0, targetMargin: 0, minMargin: 0, paymentFeeRate: 0, returnsRate: 0, freeShippingRate: 0, materialFactors: {}, categoryFactors: {} });
  // costo 10.300 → con IVA 12.257: el más cercano sería 11.990 (< costo); se sube a 12.990
  const s = suggestPrice({ category: "aros", material: "plata-925", costPrice: 10300 }, params);
  assert.equal(s.costWithVat, 12257);
  assert.ok(s.suggested >= 12257);
  assert.ok((s.minimum ?? 0) >= 12257);
  assert.equal(s.suggested, 12990);
});

test("el mínimo nunca supera al sugerido y el premium siempre lo supera", () => {
  for (const material of ["acero-quirurgico", "plata-925", "plata-925-bano-oro"]) {
    for (const cost of [1, 500, 999, 2500, 7000, 12000, 33000, 90000, 250000]) {
      const s = suggestPrice({ category: "aros", material, costPrice: cost }, P);
      assert.ok((s.minimum ?? 0) <= s.suggested, `${material} ${cost}`);
      assert.ok(s.premium > s.suggested, `${material} ${cost}`);
      assert.ok(s.suggested >= Math.ceil(cost * 1.19), `${material} ${cost}`);
    }
  }
});

test("costo 0 o vacío se trata como «sin costo»", () => {
  const comps: Comparable[] = [{ slug: "a", category: "aros", material: "plata-925", price: 19990 }];
  for (const costPrice of [0, undefined, null]) {
    const s = suggestPrice({ category: "aros", material: "plata-925", costPrice }, P, comps);
    assert.equal(s.mode, "referencia");
    assert.equal(s.confidence, "baja");
    assert.equal(s.minimum, null);
  }
});

const comps = (list: [string, string, number, number?, ("active" | "draft")?][]): Comparable[] =>
  list.map(([category, material, price, weightGrams, status], i) => ({ slug: `c${i}`, category, material, price, weightGrams, status }));

test("sin costo: mediana de la misma categoría y material, confianza baja y nota «ingresa el costo»", () => {
  const s = suggestPrice(
    { slug: "nuevo", category: "aros", material: "plata-925", price: 15000 },
    P,
    comps([["aros", "plata-925", 19990], ["aros", "plata-925", 24990], ["aros", "plata-925", 29990], ["aros", "acero-quirurgico", 9990]]),
  );
  assert.equal(s.mode, "referencia");
  assert.equal(s.confidence, "baja");
  assert.equal(s.suggested, 24990);
  assert.equal(s.reference?.basis, "categoria+material");
  assert.equal(s.reference?.count, 3);
  assert.ok(s.notes.some((n) => /ingresa el costo/i.test(n)));
  assert.equal(s.currentMargin, undefined);
});

test("sin costo: con pocos comparables usa la categoría, corrigiendo por factor de material", () => {
  // acero 9.990 → ajustado a plata: 9.990 × 1,05 / 1,00 = 10.489,5 ; plata 19.990 → 19.990 ; mediana = 15.239,75 → 14.990 (más cercano)
  const s = suggestPrice(
    { category: "aros", material: "plata-925" },
    P,
    comps([["aros", "plata-925", 19990], ["aros", "acero-quirurgico", 9990], ["collares", "plata-925", 59990]]),
  );
  assert.equal(s.reference?.basis, "categoria");
  assert.equal(s.reference?.count, 2);
  assert.equal(s.suggested, 14990);
});

test("sin costo: un solo comparable, sin comparables y sin precio", () => {
  const one = suggestPrice({ category: "aros", material: "plata-925" }, P, comps([["aros", "plata-925", 19990]]));
  assert.equal(one.suggested, 19990);
  assert.equal(one.reference?.count, 1);
  assert.ok(one.notes.some((n) => /un solo comparable/i.test(n)));

  const alone = suggestPrice({ category: "aros", material: "plata-925", price: 18990 }, P, comps([["collares", "plata-925", 59990]]));
  assert.equal(alone.reference?.basis, "precio-actual");
  assert.equal(alone.suggested, 18990);

  const none = suggestPrice({ category: "aros", material: "plata-925" }, P, []);
  assert.equal(none.suggested, 0);
  assert.equal(none.premium, 0);
  assert.equal(none.reference?.basis, "ninguna");
});

test("sin costo: ignora borradores, archivados, el propio producto y escala por peso (acotado)", () => {
  const list: Comparable[] = [
    { slug: "x", category: "aros", material: "plata-925", price: 10000, weightGrams: 10, status: "active" },
    { slug: "y", category: "aros", material: "plata-925", price: 99990, weightGrams: 10, status: "draft" },
    { slug: "z", category: "aros", material: "plata-925", price: 99990, weightGrams: 10, status: "archived" },
    { slug: "me", category: "aros", material: "plata-925", price: 99990, weightGrams: 10, status: "active" },
  ];
  const s = suggestPrice({ slug: "me", category: "aros", material: "plata-925", weightGrams: 20 }, P, list);
  assert.equal(s.reference?.count, 1);
  // 2^0,35 = 1,27 → tope 1,25 → 12.500 → 12.990
  assert.equal(s.reference?.weightFactor, 1.25);
  assert.equal(s.suggested, 12990);
  const light = suggestPrice({ slug: "me", category: "aros", material: "plata-925", weightGrams: 1 }, P, list);
  assert.equal(light.reference?.weightFactor, 0.8);
});

test("bandas y semáforo del precio actual", () => {
  const s = suggestPrice({ category: "aros", material: "plata-925", costPrice: 10000 }, P);
  assert.equal(marginBand(20000, s), "bajo-minimo");
  assert.equal(priceLight(20000, s), "rojo");
  assert.equal(marginBand(26990, s), "entre");
  assert.equal(priceLight(30000, s), "amarillo");
  assert.equal(marginBand(38990, s), "sobre-objetivo");
  assert.equal(priceLight(45000, s), "verde");
  const noCost = suggestPrice({ category: "aros", material: "plata-925" }, P, []);
  assert.equal(marginBand(20000, noCost), "sin-dato");
  assert.equal(priceLight(20000, noCost), "gris");
});

test("confianza: con costo sube a «alta» cuando la política fue revisada", () => {
  const reviewed = resolvePricing({ ...P, reviewed: true });
  assert.equal(suggestPrice({ category: "aros", material: "plata-925", costPrice: 5000 }, reviewed).confidence, "alta");
});

test("resolvePricing completa lo que falta y el esquema valida los límites", () => {
  const r = resolvePricing({ targetMargin: 0.6 });
  assert.equal(r.targetMargin, 0.6);
  assert.equal(r.vatRate, 0.19);
  assert.equal(r.materialFactors["plata-925-bano-oro"], 1.1);
  assert.equal(resolvePricing(undefined).bagCost, 500);
  assert.equal(resolvePricing(undefined).freeShippingRate, 0);
  assert.equal(pricingParamsSchema.safeParse(P).success, true);
  assert.equal(pricingParamsSchema.safeParse({ ...P, minMargin: 0.7 }).success, false);
  assert.equal(pricingParamsSchema.safeParse({ ...P, paymentFeeRate: 0.5 }).success, false);
  assert.equal(pricingParamsSchema.safeParse({ ...P, targetMargin: 0.9 }).success, false);
  assert.equal(pricingParamsSchema.safeParse({ ...P, boxCost: 10.5 }).success, false);
});

test("márgenes extremos no producen precios infinitos ni negativos", () => {
  const crazy = resolvePricing({ ...P, targetMargin: 0.9, paymentFeeRate: 0.2, returnsRate: 0.3, freeShippingRate: 0.3 });
  const s = suggestPrice({ category: "aros", material: "plata-925", costPrice: 10000 }, crazy);
  assert.ok(Number.isFinite(s.suggested) && s.suggested > 0);
  assert.ok(s.notes.some((n) => /casi 100/.test(n)));
});

test("tabla de margen del Collar Latido Libre: actual en pérdida, equilibrio y 3 puntos redondos", () => {
  const s = suggestPrice({ category: "collares", material: "acero-quirurgico", costPrice: 9990, price: 9990 }, P);
  const t = marginTable(9990, s, P, 9990);
  const prices = t.map((r) => r.price);
  assert.deepEqual([...prices].sort((a, b) => a - b), prices); // ordenada por precio
  const byTag = (tag: string) => t.find((r) => r.tags.includes(tag as never));
  assert.equal(byTag("actual")?.price, 9990);
  assert.equal(byTag("minimo")?.price, 26990);
  assert.equal(byTag("sugerido")?.price, 35990);
  assert.equal(byTag("premium")?.price, 40990);
  // equilibrio: 11.990 / 0,945 × 1,19 = 15.098,5 → 15.099
  assert.equal(breakEvenPrice(9990, P) | 0, 15098);
  assert.equal(byTag("equilibrio")?.price, 15099);
  assert.ok(Math.abs(byTag("equilibrio")?.profit ?? 99) < 1);
  const actual = byTag("actual")!;
  assert.equal(actual.loss, true);
  assert.ok(Math.abs(actual.profit - -4056.764705882353) < 1e-6);
  assert.equal(actual.cost, 9990);
  assert.equal(actual.packaging, 2000);
  assert.ok(Math.abs(actual.net - 8394.957983) < 1e-4);
  assert.ok(Math.abs(actual.paymentFee - actual.net * 0.035) < 1e-9);
  const extra = t.filter((r) => r.tags.length === 0);
  assert.ok(extra.length >= 1 && extra.length <= 3);
  for (const r of extra) assert.ok(r.price % 1000 === 990 || r.price % 1000 === 490);
  assert.equal(byTag("sugerido")?.loss, false);
  // cada fila cierra: neto − comisión − devoluciones − costo − embalaje = ganancia
  for (const r of t) assert.ok(Math.abs(r.net - r.paymentFee - r.returns - r.shipping - r.cost - r.packaging - r.profit) < 1e-6);
});
