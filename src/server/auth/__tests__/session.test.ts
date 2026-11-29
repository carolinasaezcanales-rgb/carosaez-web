/**
 * Pruebas de la cookie de sesión de las compradoras (token firmado) y de lo que nunca debe llegar a los registros.
 * Sin red ni base; el reloj se pasa como parámetro.
 * Ejecutar: node --import ./src/lib/pricing/__tests__/register.mjs --test src/server/auth/__tests__/session.test.ts
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";

// `serverEnv` lee el entorno al cargarse: el secreto de prueba va antes de importar los módulos.
process.env.SESSION_SECRET = "secreto-de-prueba-con-mas-de-16-caracteres";
const { CUSTOMER_SESSION_SECONDS, OTP_TTL_SECONDS, deriveKey, normalizeEmail, readSessionToken, seal, signSessionToken, unseal } = await import(
  "../customer-shared"
);
const { maskCodes, maskEmail, scrubEmails } = await import("../../redact");
const { renderMail } = await import("../../mail/render");

const EMAIL = "valentina@correo.cl";
const NOW = Date.parse("2026-11-29T15:00:00.000Z");
const SEC = 1000;
const DAY = 24 * 60 * 60 * SEC;
const OTHER_SECRET = "otro-secreto-de-al-menos-16-caracteres";

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
const parts = (token: string) => token.split(".") as [string, string, string];

test("firma y lectura: la sesión lleva el correo y vence a los 30 días", () => {
  const token = signSessionToken(EMAIL, NOW);
  const session = readSessionToken(token, NOW);
  assert.deepEqual(session, { email: EMAIL, iat: Math.floor(NOW / 1000), exp: Math.floor(NOW / 1000) + 30 * 24 * 60 * 60 });
  assert.equal(CUSTOMER_SESSION_SECONDS, 30 * 24 * 60 * 60);
  assert.match(token, /^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/);
  // Dentro solo van el correo y dos fechas.
  assert.deepEqual(Object.keys(JSON.parse(Buffer.from(parts(token)[1], "base64url").toString("utf8"))).sort(), ["e", "exp", "iat"]);
});

test("el correo se normaliza igual que en el resto de la tienda", () => {
  assert.equal(readSessionToken(signSessionToken("  Valentina@Correo.CL ", NOW), NOW)?.email, EMAIL);
  assert.equal(normalizeEmail("  Valentina@Correo.CL "), EMAIL);
  assert.throws(() => signSessionToken("no-es-un-correo", NOW));
  assert.throws(() => signSessionToken("", NOW));
});

test("vencimiento: vale hasta el último segundo del día 30 y ni uno más", () => {
  const token = signSessionToken(EMAIL, NOW);
  assert.ok(readSessionToken(token, NOW + 29 * DAY));
  assert.ok(readSessionToken(token, NOW + 30 * DAY - SEC));
  assert.equal(readSessionToken(token, NOW + 30 * DAY), null);
  assert.equal(readSessionToken(token, NOW + 31 * DAY), null);
});

test("manipulación: cambiar el correo, la fecha o la firma invalida la sesión", () => {
  const token = signSessionToken(EMAIL, NOW);
  const [version, body, signature] = parts(token);
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { e: string; iat: number; exp: number };

  // Otro correo con la firma original.
  assert.equal(readSessionToken(`${version}.${b64({ ...payload, e: "atacante@correo.cl" })}.${signature}`, NOW), null);
  // Alargar el vencimiento con la firma original.
  assert.equal(readSessionToken(`${version}.${b64({ ...payload, exp: payload.exp + 365 * 86400 })}.${signature}`, NOW), null);
  // Un solo carácter distinto en la firma o en el cuerpo.
  const flip = (text: string, at: number) => text.slice(0, at) + (text[at] === "A" ? "B" : "A") + text.slice(at + 1);
  assert.equal(readSessionToken(`${version}.${body}.${flip(signature, 0)}`, NOW), null);
  assert.equal(readSessionToken(`${version}.${body}.${flip(signature, 20)}`, NOW), null);
  assert.equal(readSessionToken(`${version}.${flip(body, 5)}.${signature}`, NOW), null);
  // Firma vacía, recortada o con relleno añadido (solo se acepta la forma canónica).
  assert.equal(readSessionToken(`${version}.${body}.`, NOW), null);
  assert.equal(readSessionToken(`${version}.${body}.${signature.slice(0, 20)}`, NOW), null);
  assert.equal(readSessionToken(`${version}.${body}.${signature}=`, NOW), null);
  // Piezas de más o de menos, otra versión, basura.
  assert.equal(readSessionToken(`${body}.${signature}`, NOW), null);
  assert.equal(readSessionToken(`${token}.extra`, NOW), null);
  assert.equal(readSessionToken(`v2.${body}.${signature}`, NOW), null);
  for (const junk of ["", "v1..", "...", "a.b.c", "null", undefined, null, "x".repeat(5000)]) assert.equal(readSessionToken(junk, NOW), null);
  // El original sigue siendo válido (las pruebas anteriores no pasan por casualidad).
  assert.equal(readSessionToken(token, NOW)?.email, EMAIL);
});

test("una sesión firmada con otro secreto no vale (ni al revés)", () => {
  const foreign = signSessionToken(EMAIL, NOW, OTHER_SECRET);
  assert.equal(readSessionToken(foreign, NOW), null);
  assert.equal(readSessionToken(foreign, NOW, OTHER_SECRET)?.email, EMAIL);
  assert.equal(readSessionToken(signSessionToken(EMAIL, NOW), NOW, OTHER_SECRET), null);
  assert.throws(() => signSessionToken(EMAIL, NOW, "corto"), /SESSION_SECRET/);
});

test("no basta con conocer SESSION_SECRET a secas: la llave de firma es derivada", () => {
  // Quien firmara con el secreto en crudo (como otras cookies de la tienda) no produce una sesión válida.
  const iat = Math.floor(NOW / 1000);
  const body = b64({ e: EMAIL, iat, exp: iat + 3600 });
  const raw = createHmac("sha256", process.env.SESSION_SECRET!).update(`cs-session:v1.${body}`).digest("base64url");
  assert.equal(readSessionToken(`v1.${body}.${raw}`, NOW), null);
});

test("firma válida pero contenido inválido: tampoco entra", () => {
  // Se fabrica el token con la llave correcta para comprobar que el contenido se valida además de la firma.
  const key = deriveKey("customer-session-token-v1");
  const forge = (payload: unknown) => {
    const body = b64(payload);
    return `v1.${body}.${createHmac("sha256", key).update(`cs-session:v1.${body}`).digest("base64url")}`;
  };
  const iat = Math.floor(NOW / 1000);
  const good = { e: EMAIL, iat, exp: iat + CUSTOMER_SESSION_SECONDS };
  assert.equal(readSessionToken(forge(good), NOW)?.email, EMAIL); // el molde es correcto
  assert.equal(readSessionToken(forge({ ...good, exp: iat + CUSTOMER_SESSION_SECONDS + 1 }), NOW), null); // más de 30 días
  assert.equal(readSessionToken(forge({ ...good, e: "Valentina@Correo.CL" }), NOW), null); // correo sin normalizar
  assert.equal(readSessionToken(forge({ ...good, e: "no-es-correo" }), NOW), null);
  assert.equal(readSessionToken(forge({ iat, exp: good.exp }), NOW), null); // sin correo
  assert.equal(readSessionToken(forge({ ...good, iat: String(iat) }), NOW), null); // fechas que no son enteros
  assert.equal(readSessionToken(forge({ ...good, exp: good.exp + 0.5 }), NOW), null);
  assert.equal(readSessionToken(forge([EMAIL, iat, good.exp]), NOW), null);
  // Emitida «en el futuro»: se rechaza, con una tolerancia pequeña por desfase de reloj.
  assert.equal(readSessionToken(signSessionToken(EMAIL, NOW + 10 * 60 * SEC), NOW), null);
  assert.ok(readSessionToken(signSessionToken(EMAIL, NOW + 30 * SEC), NOW));
});

test("el desafío del código (cookie cs_otp) no sirve como sesión, ni la sesión como desafío", () => {
  const challenge = seal({ t: "otp", email: EMAIL, cid: "cid-1" }, OTP_TTL_SECONDS);
  assert.equal(unseal<{ email: string }>(challenge)?.email, EMAIL);
  assert.equal(readSessionToken(challenge), null);
  assert.equal(unseal(signSessionToken(EMAIL)), null);
  // Un sobre sellado y manipulado tampoco se abre. Se cambia un byte real (cambiar los últimos caracteres del texto
  // base64url podía tocar solo bits de relleno y dejar el mismo contenido: la prueba fallaba al azar).
  const bytes = Buffer.from(challenge, "base64url");
  for (const index of [bytes.length - 1, 20, 5]) {
    const copy = Buffer.from(bytes);
    copy[index] ^= 0x01;
    assert.equal(unseal(copy.toString("base64url")), null, `byte ${index}`);
  }
});

test("los registros no llevan correos completos", () => {
  assert.equal(maskEmail("valentina@correo.cl"), "v***@correo.cl");
  assert.equal(maskEmail(" Valentina@Correo.CL "), "v***@correo.cl");
  for (const bad of ["", "sin-arroba", "@correo.cl", "valentina@", null, undefined, 42]) assert.equal(maskEmail(bad), "***");
  const sesError = "Email address is not verified. The following identities failed the check in region US-EAST-1: valentina@correo.cl, Caro <hola@carosaez.cl>";
  const scrubbed = scrubEmails(sesError);
  assert.ok(!scrubbed.includes("valentina@") && !scrubbed.includes("hola@"), scrubbed);
  assert.ok(scrubbed.includes("v***@correo.cl") && scrubbed.includes("h***@carosaez.cl"), scrubbed);
  assert.equal(scrubEmails("sin correos aquí"), "sin correos aquí");
});

test("el correo del código lleva el código en el asunto, pero el registro de correos lo guarda tachado", () => {
  const mail = renderMail("otp", { code: "048213", minutes: 10 });
  assert.ok(mail.subject.startsWith("048213 "));
  assert.ok(mail.html.includes("048213") && mail.text.includes("048213"));
  assert.match(mail.text, /Vence en 10 minutos/);
  assert.match(mail.text, /Ignora este correo/);
  const logged = maskCodes(mail.subject);
  assert.ok(!/\d/.test(logged), logged);
  assert.equal(maskCodes("4829 es tu código de vendedoras"), "•••••• es tu código de vendedoras");
});
