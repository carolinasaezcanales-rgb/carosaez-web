/**
 * Pruebas de las campañas de precio (sin red ni reloj: la hora se pasa como parámetro).
 * Ejecutar: node --import ./src/lib/pricing/__tests__/register.mjs --test src/lib/__tests__/campaign.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activeCampaign,
  campaignPercent,
  campaignPrice,
  campaigns,
  CHARGE_GRACE_MS,
  describeCampaign,
  lastSaleDay,
  nextCampaignBoundary,
  priceInCampaign,
  publicCampaign,
} from "../campaign";

const bf = campaigns.find((campaign) => campaign.id === "black-friday-2026")!;
const start = Date.parse(bf.startsAt);
const end = Date.parse(bf.endsAt);
const during = Date.parse("2026-12-02T12:00:00-03:00");

test("la campaña rige de [inicio, cierre): ni un milisegundo antes ni después", () => {
  assert.equal(activeCampaign(start - 1), null);
  assert.equal(activeCampaign(start)?.id, bf.id);
  assert.equal(activeCampaign(end - 1)?.id, bf.id);
  assert.equal(activeCampaign(end), null);
});

test("el cierre es la medianoche de Chile del domingo 6 al lunes 7 de diciembre", () => {
  assert.equal(new Date(end).toISOString(), "2026-12-07T03:00:00.000Z");
  assert.equal(activeCampaign(Date.parse("2026-12-06T23:59:59-03:00"))?.id, bf.id);
});

test("al cobrar se respeta el precio rebajado dos horas después del cierre, y no más", () => {
  assert.equal(activeCampaign(end + CHARGE_GRACE_MS - 1, CHARGE_GRACE_MS)?.id, bf.id);
  assert.equal(activeCampaign(end + CHARGE_GRACE_MS, CHARGE_GRACE_MS), null);
  // El margen solo alarga el cierre: no adelanta el inicio.
  assert.equal(activeCampaign(start - 1, CHARGE_GRACE_MS), null);
});

test("el precio rebajado se redondea hacia abajo a la decena (la rebaja real nunca es menor que la anunciada)", () => {
  assert.equal(campaignPrice(24990, 30), 17490);
  assert.equal(campaignPrice(19990, 30), 13990);
  assert.equal(campaignPrice(16990, 25), 12740);
  assert.equal(campaignPrice(12990, 20), 10390);
  assert.equal(campaignPrice(39990, 10), 35990);
  for (const [list, percent] of [[24990, 30], [16990, 25], [14990, 20], [37990, 15], [39990, 10]] as const) {
    const price = campaignPrice(list, percent);
    assert.ok(price % 10 === 0);
    assert.ok((list - price) / list >= percent / 100, `${list} con ${percent} %`);
  }
});

test("cada joya lleva su tramo y las que no están en la lista usan el tramo por defecto", () => {
  assert.equal(campaignPercent(bf, "kit-aleteo"), 30);
  assert.equal(campaignPercent(bf, "collar-inicial"), 25);
  assert.equal(campaignPercent(bf, "aros-claro-de-luna"), 20);
  assert.equal(campaignPercent(bf, "collar-corazon-de-miel"), 15);
  assert.equal(campaignPercent(bf, "collar-gota-aurora"), 10);
  assert.equal(campaignPercent(bf, "una-joya-nueva"), bf.defaultPercent);
  // Nombres heredados de Object.prototype no cuentan como productos de la lista.
  assert.equal(campaignPercent(bf, "constructor"), bf.defaultPercent);
});

test("priceInCampaign: rebaja durante la campaña y nada fuera de ella", () => {
  assert.deepEqual(priceInCampaign("kit-aleteo", 19990, during), {
    campaign: "black-friday-2026",
    name: "Black Friday",
    percent: 30,
    price: 13990,
    listPrice: 19990,
    startsAt: bf.startsAt,
    endsAt: bf.endsAt,
  });
  assert.equal(priceInCampaign("kit-aleteo", 19990, start - 1), null);
  assert.equal(priceInCampaign("kit-aleteo", 19990, end), null);
  assert.equal(priceInCampaign("kit-aleteo", 19990, end, CHARGE_GRACE_MS)?.price, 13990);
});

test("priceInCampaign: no rebaja el producto de prueba de $50 ni precios inválidos", () => {
  assert.equal(priceInCampaign("prueba-webpay-50", 50, during), null);
  assert.equal(priceInCampaign("kit-aleteo", Number.NaN, during), null);
  assert.equal(priceInCampaign("kit-aleteo", 19990.5, during), null);
  assert.equal(priceInCampaign("kit-aleteo", -100, during), null);
});

test("toda rebaja configurada está entre 10 % y 30 % y baja el precio de verdad", () => {
  for (const [slug, percent] of Object.entries(bf.percentBySlug)) {
    assert.ok(percent >= 10 && percent <= 30, `${slug}: ${percent} %`);
    const priced = priceInCampaign(slug, 19990, during);
    assert.ok(priced && priced.price < 19990 && priced.price > 0, slug);
  }
});

test("el último día de precio rebajado es el domingo 6 de diciembre (hora de Chile)", () => {
  assert.equal(lastSaleDay({ endsAt: bf.endsAt }), "2026-12-06");
});

test("datos públicos: «hasta 30 %», mínimo 10 % y sin códigos acumulables", () => {
  const info = publicCampaign(during);
  assert.equal(info?.maxPercent, 30);
  assert.equal(info?.minPercent, 10);
  assert.equal(info?.combinableWithCodes, false);
  assert.equal(info?.endsLabel, "domingo 6 de diciembre");
  assert.equal(publicCampaign(end), null);
  assert.deepEqual(describeCampaign(bf), info);
});

test("la caché de precios sabe cuándo es el próximo inicio o cierre", () => {
  assert.equal(nextCampaignBoundary(start - 1000), start);
  assert.equal(nextCampaignBoundary(during), end);
  // Después de Black Friday viene Navidad: su inicio y su cierre; luego no queda nada.
  assert.equal(nextCampaignBoundary(end), Date.parse(navidad.startsAt));
  assert.equal(nextCampaignBoundary(Date.parse(navidad.endsAt)), null);
});

const navidad = campaigns.find((campaign) => campaign.id === "navidad-2026")!;

test("Navidad rige del jueves 10 a la medianoche del 24 al 25 de diciembre (hora de Chile)", () => {
  assert.equal(activeCampaign(Date.parse("2026-12-09T23:59:59-03:00")), null);
  assert.equal(activeCampaign(Date.parse("2026-12-10T00:00:00-03:00"))?.id, "navidad-2026");
  assert.equal(activeCampaign(Date.parse("2026-12-24T23:59:59-03:00"))?.id, "navidad-2026");
  assert.equal(activeCampaign(Date.parse("2026-12-25T00:00:00-03:00")), null);
  assert.equal(lastSaleDay(navidad), "2026-12-24");
});

test("Navidad: ninguna joya se rebaja más que en Black Friday (que ya cuidaba el margen)", () => {
  for (const slug of Object.keys(bf.percentBySlug)) {
    assert.ok(campaignPercent(navidad, slug) <= campaignPercent(bf, slug), slug);
  }
  assert.ok(navidad.defaultPercent <= bf.defaultPercent);
  assert.equal(describeCampaign(navidad).maxPercent, 25);
});

test("las campañas no se traslapan", () => {
  const sorted = [...campaigns].sort((x, y) => Date.parse(x.startsAt) - Date.parse(y.startsAt));
  for (let i = 1; i < sorted.length; i++) assert.ok(Date.parse(sorted[i].startsAt) >= Date.parse(sorted[i - 1].endsAt));
});
