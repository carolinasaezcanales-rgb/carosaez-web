/**
 * Pruebas de la verificación de direcciones (sin red).
 * Ejecutar: node --import ./src/server/shipping/__tests__/register.mjs --test src/server/shipping/__tests__/address-check.test.ts
 */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { checkAddress, clearAddressCache, type AddressLookup } from "../address-check";
import { displayStreet, formatSuggestion, parseStreetAddress, rankStreets, streetCore, streetSimilarity } from "../address-rules";
import { chilexpressCountyName } from "../coverage";
import { ADDRESS_TTL_MS, signAddress, verifyAddressToken } from "../token";

beforeEach(() => clearAddressCache());

const first = (address: string) => parseStreetAddress(address)[0];

test("parseStreetAddress: calle, número y complemento", () => {
  assert.deepEqual(first("Av. Providencia 1234"), { street: "Av. Providencia", number: "1234", rest: "" });
  assert.deepEqual(first("Av. Providencia 1234, depto 52"), { street: "Av. Providencia", number: "1234", rest: "depto 52" });
  assert.deepEqual(first("Los Leones 1200 depto 5"), { street: "Los Leones", number: "1200", rest: "depto 5" });
  assert.deepEqual(first("  Los   Leones,  1200  "), { street: "Los Leones", number: "1200", rest: "" });
  assert.deepEqual(first("Av. Providencia N° 1234"), { street: "Av. Providencia", number: "1234", rest: "" });
  assert.deepEqual(first("Irarrázaval #3000B"), { street: "Irarrázaval", number: "3000B", rest: "" });
  assert.deepEqual(first("Calle Uno número 45"), { street: "Calle Uno", number: "45", rest: "" });
});

test("parseStreetAddress: calles con números en el nombre usan el último número", () => {
  assert.deepEqual(first("Pasaje 3 123"), { street: "Pasaje 3", number: "123", rest: "" });
  assert.deepEqual(first("Avenida 5 de Abril 1234"), { street: "Avenida 5 de Abril", number: "1234", rest: "" });
  assert.deepEqual(first("18 de Septiembre 250"), { street: "18 de Septiembre", number: "250", rest: "" });
  assert.deepEqual(first("3ra Avenida 450"), { street: "3ra Avenida", number: "450", rest: "" });
  assert.deepEqual(first("Pasaje 3 123 casa 4"), { street: "Pasaje 3", number: "123", rest: "casa 4" });
  // Segunda lectura: el primer número, por si el último era parte de una referencia.
  assert.deepEqual(parseStreetAddress("Pasaje 3 123")[1], { street: "Pasaje", number: "3", rest: "123" });
  assert.deepEqual(parseStreetAddress("Los Leones 1200 frente al 11 de Septiembre")[1], { street: "Los Leones", number: "1200", rest: "frente al 11 de Septiembre" });
});

test("parseStreetAddress: el complemento no se confunde con la calle", () => {
  assert.deepEqual(first("Villa Los Aromos 123"), { street: "Villa Los Aromos", number: "123", rest: "" });
  assert.deepEqual(first("Av. Italia 850 población Italia"), { street: "Av. Italia", number: "850", rest: "población Italia" });
  assert.deepEqual(first("Los Leones 1200 esquina Bilbao"), { street: "Los Leones", number: "1200", rest: "esquina Bilbao" });
});

test("parseStreetAddress: sin número no hay lecturas", () => {
  assert.deepEqual(parseStreetAddress("Av. Providencia"), []);
  assert.deepEqual(parseStreetAddress("Camino Los Robles s/n"), []);
  assert.deepEqual(parseStreetAddress("1234"), []);
  assert.deepEqual(parseStreetAddress(""), []);
});

test("streetCore y parecido: ignoran tildes, signos y el tipo de vía", () => {
  assert.equal(streetCore("Av. Providencia"), "PROVIDENCIA");
  assert.equal(streetCore("AVENIDA PROVIDENCIA"), "PROVIDENCIA");
  assert.equal(streetCore("Pasaje Irarrázaval"), "IRARRAZAVAL");
  assert.equal(streetCore("Avellaneda"), "AVELLANEDA");
  assert.equal(streetSimilarity("Av. Providencia", "AVENIDA PROVIDENCIA"), 1);
  assert.ok(streetSimilarity("Provdencia", "AV. PROVIDENCIA") > 0.8);
  assert.ok(streetSimilarity("Los Leones", "LOS NOGALES") < streetSimilarity("Los Leones", "LOS LEONES - AVENIDA"));
  assert.ok(streetSimilarity("Providencia", "ELIECER PARADA") < 0.5);
});

test("rankStreets: sin repetidas, sin las que se parecen poco, las más parecidas primero", () => {
  const found = ["AV. NUEVA PROVIDENCIA", "AV. PROVIDENCIA", "AV PROVIDENCIA", "AVENIDA PROVIDENCIA", "AV. ELIECER PARADA", "AV. ANDRES BELLO"];
  assert.deepEqual(rankStreets("Provdencia", found), ["AV. PROVIDENCIA", "AV. NUEVA PROVIDENCIA"]);
  assert.deepEqual(rankStreets("Xqzxqz", found), []);
});

test("displayStreet y formatSuggestion", () => {
  assert.equal(displayStreet("AV. PEDRO DE VALDIVIA"), "Av. Pedro de Valdivia");
  assert.equal(displayStreet("LOS ESPAÑOLES"), "Los Españoles");
  assert.equal(displayStreet("LIBERTADOR BERNARDO O'HIGGINS"), "Libertador Bernardo O'Higgins");
  assert.equal(displayStreet("DE LA PAZ"), "De la Paz");
  assert.equal(formatSuggestion("AV. PROVIDENCIA", { number: "1234", rest: "depto 52" }), "Av. Providencia 1234, depto 52");
  assert.equal(formatSuggestion("AV. PROVIDENCIA", { number: "1234", rest: "" }), "Av. Providencia 1234");
});

test("chilexpressCountyName: el nombre que usa el transportista", () => {
  assert.equal(chilexpressCountyName("RM", "Santiago"), "SANTIAGO CENTRO");
  assert.equal(chilexpressCountyName("RM", "Ñuñoa"), "NUNOA");
  assert.equal(chilexpressCountyName("VS", "Viña del Mar"), "VINA DEL MAR");
  assert.equal(chilexpressCountyName("RM", "Comuna Inventada"), null);
});

/** Mapa de mentira: calles con sus números válidos, por comuna. */
function fakeLookup(streets: Record<string, string[]>, calls: string[] = []): AddressLookup {
  return {
    async locate(county, street, number) {
      calls.push(`locate ${county} | ${street} | ${number}`);
      const key = Object.keys(streets).find((name) => streetCore(name) === streetCore(street));
      return key ? streets[key].includes(number) : false;
    },
    async searchStreets(county, street) {
      calls.push(`search ${county} | ${street}`);
      return Object.keys(streets);
    },
  };
}

const PROVIDENCIA = { region: "RM" as const, comuna: "Providencia" };

test("checkAddress: dirección que existe → verificada con una sola consulta", async () => {
  const calls: string[] = [];
  const result = await checkAddress({ ...PROVIDENCIA, address: "Av. Providencia 1234, depto 52" }, fakeLookup({ "AV. PROVIDENCIA": ["1234"] }, calls));
  assert.deepEqual(result, { status: "verified" });
  assert.deepEqual(calls, ["locate PROVIDENCIA | Av. Providencia | 1234"]);
});

test("checkAddress: calle mal escrita → ofrece la que sí existe con ese número", async () => {
  const lookup = fakeLookup({ "AV. PROVIDENCIA": ["1234"], "AV. NUEVA PROVIDENCIA": ["9"], "AV. ANDRES BELLO": ["1234"] });
  const result = await checkAddress({ ...PROVIDENCIA, address: "Provdencia 1234, depto 52" }, lookup);
  assert.deepEqual(result, { status: "not_found", reason: "street", suggestions: ["Av. Providencia 1234, depto 52"] });
});

test("checkAddress: la calle existe pero el número no", async () => {
  const lookup = fakeLookup({ "AV. PROVIDENCIA": ["1234"], "AV. NUEVA PROVIDENCIA": ["99999"] });
  const result = await checkAddress({ ...PROVIDENCIA, address: "Providencia 99999" }, lookup);
  assert.deepEqual(result, { status: "not_found", reason: "number", suggestions: ["Av. Nueva Providencia 99999"] });
});

test("checkAddress: prueba la segunda lectura antes de darla por perdida", async () => {
  const calls: string[] = [];
  const result = await checkAddress({ ...PROVIDENCIA, address: "Los Leones 1200 frente al 11 de Septiembre" }, fakeLookup({ "LOS LEONES": ["1200"] }, calls));
  assert.deepEqual(result, { status: "verified" });
  assert.equal(calls.length, 2);
});

test("checkAddress: sin número no consulta al transportista", async () => {
  const calls: string[] = [];
  const result = await checkAddress({ ...PROVIDENCIA, address: "Av. Providencia" }, fakeLookup({}, calls));
  assert.deepEqual(result, { status: "not_found", reason: "no_number", suggestions: [] });
  assert.deepEqual(calls, []);
});

test("checkAddress: si el transportista falla, no se pudo verificar (y no se guarda)", async () => {
  let fail = true;
  const lookup: AddressLookup = {
    async locate() {
      if (fail) throw new Error("timeout");
      return true;
    },
    async searchStreets() {
      return [];
    },
  };
  const input = { ...PROVIDENCIA, address: "Av. Providencia 1234" };
  assert.deepEqual(await checkAddress(input, lookup), { status: "unavailable" });
  fail = false;
  assert.deepEqual(await checkAddress(input, lookup), { status: "verified" });
});

test("checkAddress: si falla la búsqueda de parecidas, igual avisa que no la encontró (y no lo guarda)", async () => {
  let searches = 0;
  const lookup: AddressLookup = {
    async locate() {
      return false;
    },
    async searchStreets() {
      searches++;
      if (searches === 1) throw new Error("timeout");
      return ["AV. PROVIDENCIA"];
    },
  };
  const input = { ...PROVIDENCIA, address: "Providencia 99999" };
  assert.deepEqual(await checkAddress(input, lookup), { status: "not_found", reason: "street", suggestions: [] });
  assert.deepEqual(await checkAddress(input, lookup), { status: "not_found", reason: "number", suggestions: [] });
  assert.equal(searches, 2);
});

test("checkAddress: comuna sin cobertura → no se pudo verificar", async () => {
  assert.deepEqual(await checkAddress({ region: "RM", comuna: "Comuna Inventada", address: "Calle 1" }, fakeLookup({})), { status: "unavailable" });
});

test("checkAddress: recuerda el resultado y no vuelve a consultar", async () => {
  const calls: string[] = [];
  const lookup = fakeLookup({ "AV. PROVIDENCIA": ["1234"] }, calls);
  const input = { ...PROVIDENCIA, address: "Av. Providencia 1234" };
  await checkAddress(input, lookup);
  await checkAddress({ ...input, address: "  av. providencia   1234 " }, lookup);
  assert.equal(calls.length, 1);
});

test("comprobante de dirección: vale para esa dirección y vence", () => {
  const address = { region: "RM", comuna: "Providencia", address: "Av. Providencia 1234" };
  const now = Date.UTC(2026, 10, 29);
  const token = signAddress(address, now);
  assert.equal(verifyAddressToken(token, address, now), true);
  // Mayúsculas, tildes y espacios no cambian la dirección; otra calle, otro número u otra comuna sí.
  assert.equal(verifyAddressToken(token, { ...address, address: "  AV PROVIDENCIA 1234" }, now), true);
  assert.equal(verifyAddressToken(token, { ...address, address: "Av. Providencia 1235" }, now), false);
  assert.equal(verifyAddressToken(token, { ...address, comuna: "Ñuñoa" }, now), false);
  assert.equal(verifyAddressToken(token, address, now + ADDRESS_TTL_MS + 1), false);
  assert.equal(verifyAddressToken(undefined, address, now), false);
  assert.equal(verifyAddressToken("abc", address, now), false);
  assert.equal(verifyAddressToken(`${now + 1000}.firma-falsa`, address, now), false);
});
