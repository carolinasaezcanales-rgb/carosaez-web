/**
 * Pruebas del ingreso al panel con código por correo: lista de correos, token de sesión y código de 8 dígitos.
 * Ejecutar: node --import ./src/lib/pricing/__tests__/register.mjs --test src/server/auth/__tests__/admin-session.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ADMIN_EMAILS,
  ADMIN_OTP_LENGTH,
  ADMIN_OTP_SESSION_SECONDS,
  adminOtpKey,
  isAdminEmail,
  readAdminToken,
  signAdminToken,
} from "../admin-session";
import { jwtExp } from "../admin-shared";
import { normalizeEmail, readSessionToken, signSessionToken } from "../customer-shared";
import { generateOtpCode, isOtpCode, judgeOtp, newOtpRecord } from "../otp";

const SECRET = "secreto-de-prueba-con-mas-de-16-caracteres";
const OTHER = "otro-secreto-de-prueba-con-mas-de-16-caracteres";
const NOW = Date.UTC(2026, 10, 29, 20, 0, 0);
const ADMIN = "prfulle@gmail.com";

test("solo los tres correos definidos tienen acceso", () => {
  assert.deepEqual([...ADMIN_EMAILS].sort(), ["carolinasaezcanales@gmail.com", "hola@carosaez.cl", "prfulle@gmail.com"]);
  for (const email of ADMIN_EMAILS) assert.equal(isAdminEmail(email), true);
  for (const email of ["otra@carosaez.cl", "prfulle@gmail.com.cl", "prfulle+x@gmail.com", "p.rfulle@gmail.com", "PRFULLE@GMAIL.COM", "", null, undefined]) {
    assert.equal(isAdminEmail(email), false, String(email));
  }
  // Las mayúsculas se resuelven antes, al normalizar lo que escribe la persona.
  assert.equal(isAdminEmail(normalizeEmail("  PRFulle@Gmail.com ")), true);
});

test("token de sesión: ida y vuelta, 30 días", () => {
  const token = signAdminToken(ADMIN, NOW, SECRET);
  const read = readAdminToken(token, NOW, SECRET);
  assert.deepEqual(read, { email: ADMIN, iat: NOW / 1000, exp: NOW / 1000 + ADMIN_OTP_SESSION_SECONDS });
  assert.equal(ADMIN_OTP_SESSION_SECONDS, 30 * 24 * 60 * 60);
  // Vale hasta el último segundo del día 30 y ni uno más.
  assert.ok(readAdminToken(token, NOW + (ADMIN_OTP_SESSION_SECONDS - 1) * 1000, SECRET));
  assert.equal(readAdminToken(token, NOW + ADMIN_OTP_SESSION_SECONDS * 1000, SECRET), null);
});

test("token de sesión: no se puede emitir para un correo sin acceso", () => {
  assert.throws(() => signAdminToken("otra@carosaez.cl", NOW, SECRET));
  assert.throws(() => signAdminToken("no-es-correo", NOW, SECRET));
});

test("token de sesión: cualquier alteración lo invalida", () => {
  const token = signAdminToken(ADMIN, NOW, SECRET);
  const [version, body, signature] = token.split(".");
  const forge = (payload: object) => `${version}.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.${signature}`;
  assert.equal(readAdminToken(token, NOW, OTHER), null, "otra llave");
  assert.equal(readAdminToken(`${version}.${body}.${signature.slice(0, -2)}AA`, NOW, SECRET), null, "firma cambiada");
  assert.equal(readAdminToken(`${version}.${body}.`, NOW, SECRET), null, "sin firma");
  assert.equal(readAdminToken(forge({ e: "hola@carosaez.cl", iat: NOW / 1000, exp: NOW / 1000 + 60 }), NOW, SECRET), null, "otro correo con la firma ajena");
  assert.equal(readAdminToken(forge({ e: ADMIN, iat: NOW / 1000, exp: NOW / 1000 + 10 * ADMIN_OTP_SESSION_SECONDS }), NOW, SECRET), null, "vencimiento alargado");
  assert.equal(readAdminToken(`v2.${body}.${signature}`, NOW, SECRET), null, "otra versión");
  assert.equal(readAdminToken("", NOW, SECRET), null);
  assert.equal(readAdminToken(undefined, NOW, SECRET), null);
  assert.equal(readAdminToken("x".repeat(2000), NOW, SECRET), null);
});

test("una sesión de compradora no abre el panel, ni al revés", () => {
  const customer = signSessionToken(ADMIN, NOW, SECRET);
  assert.ok(readSessionToken(customer, NOW, SECRET), "es una sesión de compradora válida");
  assert.equal(readAdminToken(customer, NOW, SECRET), null);
  const admin = signAdminToken(ADMIN, NOW, SECRET);
  assert.equal(readSessionToken(admin, NOW, SECRET), null);
});

test("el proxy puede leer el vencimiento del token (misma forma que un JWT)", () => {
  const token = signAdminToken(ADMIN, NOW, SECRET);
  assert.equal(jwtExp(token), NOW / 1000 + ADMIN_OTP_SESSION_SECONDS);
});

test("la llave del código del panel nunca coincide con un correo de compradora", () => {
  const key = adminOtpKey(ADMIN);
  assert.equal(key, "admin prfulle@gmail.com");
  assert.equal(normalizeEmail(key), null);
});

test("código de 8 dígitos: formato y veredicto", () => {
  assert.equal(ADMIN_OTP_LENGTH, 8);
  for (let i = 0; i < 50; i++) assert.match(generateOtpCode(ADMIN_OTP_LENGTH), /^\d{8}$/);
  assert.equal(isOtpCode("48291573", 8), true);
  assert.equal(isOtpCode("482915", 8), false);
  assert.equal(isOtpCode("4829157a", 8), false);
  assert.equal(isOtpCode("482915"), true, "el de compradoras sigue siendo de 6");
  assert.equal(isOtpCode("48291573"), false);

  const key = adminOtpKey(ADMIN);
  const record = { ...newOtpRecord(key, "desafio-1", "48291573", NOW, SECRET), attempts: 1 };
  const attempt = { email: key, cid: "desafio-1", length: 8 };
  assert.deepEqual(judgeOtp(record, { ...attempt, code: "48291573" }, NOW, SECRET), { outcome: "ok" });
  assert.deepEqual(judgeOtp(record, { ...attempt, code: "48291574" }, NOW, SECRET), { outcome: "invalid", attemptsLeft: 4 });
  // Sin indicar el largo se espera uno de 6: un código de 8 no pasa.
  assert.deepEqual(judgeOtp(record, { email: key, cid: "desafio-1", code: "48291573" }, NOW, SECRET), { outcome: "invalid", attemptsLeft: 4 });
  // El mismo código no sirve para la cuenta de compradora del mismo correo (otra llave, otra huella).
  assert.deepEqual(judgeOtp(record, { email: ADMIN, cid: "desafio-1", code: "48291573", length: 8 }, NOW, SECRET), { outcome: "expired" });
  assert.deepEqual(judgeOtp({ ...record, attempts: 6 }, { ...attempt, code: "48291573" }, NOW, SECRET), { outcome: "locked" });
  assert.deepEqual(judgeOtp(record, { ...attempt, code: "48291573" }, NOW + 10 * 60_000, SECRET), { outcome: "expired" });
  assert.deepEqual(judgeOtp(record, { ...attempt, cid: "otro-navegador", code: "48291573" }, NOW, SECRET), { outcome: "expired" });
});
