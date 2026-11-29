/**
 * Pruebas del código de acceso de las compradoras (lógica pura: sin red, sin base y con el reloj como parámetro).
 * Ejecutar: node --import ./src/lib/pricing/__tests__/register.mjs --test src/server/auth/__tests__/otp.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";

// `serverEnv` lee el entorno al cargarse: el secreto de prueba va antes de importar los módulos.
process.env.SESSION_SECRET = "secreto-de-prueba-con-mas-de-16-caracteres";
const { OTP_MAX_ATTEMPTS, OTP_TTL_SECONDS } = await import("../customer-shared");
const { generateOtpCode, hashOtp, isOtpCode, judgeOtp, newChallengeId, newOtpRecord } = await import("../otp");
type OtpRecord = import("../otp").OtpRecord;

const EMAIL = "valentina@correo.cl";
const NOW = Date.parse("2026-11-29T15:00:00.000Z");
const SEC = 1000;

/** Imita a `countOtpAttempt`: la base suma el intento ANTES de que se compare el código. */
const counted = (record: OtpRecord, attempts: number): OtpRecord => ({ ...record, attempts });

test("el código son siempre 6 dígitos (con ceros a la izquierda) y no se repite de forma predecible", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 2000; i++) {
    const code = generateOtpCode();
    assert.match(code, /^\d{6}$/);
    assert.ok(isOtpCode(code));
    seen.add(code);
  }
  // 2000 extracciones de 10^6 valores: casi todas distintas (≈2 colisiones esperadas).
  assert.ok(seen.size > 1950, `solo ${seen.size} códigos distintos`);
  assert.equal(isOtpCode("12345"), false);
  assert.equal(isOtpCode("1234567"), false);
  assert.equal(isOtpCode("12a456"), false);
  assert.equal(isOtpCode(" 123456"), false);
});

test("la huella depende del código, del correo, del desafío y del secreto; nunca contiene el código", () => {
  const cid = "desafio-fijo-para-la-prueba";
  const hash = hashOtp(EMAIL, cid, "048213");
  assert.equal(hash, hashOtp(EMAIL, cid, "048213"));
  assert.match(hash, /^[A-Za-z0-9_-]{43}$/); // HMAC-SHA256 en base64url
  assert.ok(!hash.includes("048213"));
  assert.notEqual(hash, hashOtp(EMAIL, cid, "048214"));
  assert.notEqual(hash, hashOtp("otra@correo.cl", cid, "048213"));
  assert.notEqual(hash, hashOtp(EMAIL, newChallengeId(), "048213"));
  assert.notEqual(hash, hashOtp(EMAIL, cid, "048213", "otro-secreto-de-al-menos-16-caracteres"));
  // Los campos no se pueden correr de sitio para fabricar la misma huella.
  assert.notEqual(hashOtp("a@b.cl", "x", "123456"), hashOtp("a@b.cl", "x1", "23456"));
});

test("sin SESSION_SECRET utilizable no se generan huellas", () => {
  assert.throws(() => hashOtp(EMAIL, "cid", "123456", "corto"), /SESSION_SECRET/);
  assert.throws(() => hashOtp(EMAIL, "cid", "123456", ""), /SESSION_SECRET/);
});

test("lo que se guarda no lleva el código: solo la huella, el desafío y los tiempos", () => {
  const record = newOtpRecord(EMAIL, "cid-1", "048213", NOW);
  assert.deepEqual(Object.keys(record).sort(), ["attempts", "cid", "codeHash", "email", "expiresAt", "sentAt"]);
  assert.ok(!JSON.stringify(record).includes("048213"));
  assert.equal(record.attempts, 0);
  assert.equal(record.sentAt, Math.floor(NOW / 1000));
  assert.equal(record.expiresAt - record.sentAt, OTP_TTL_SECONDS);
  assert.equal(OTP_TTL_SECONDS, 600);
});

test("el código correcto entra; uno incorrecto dice cuántos intentos quedan", () => {
  const record = newOtpRecord(EMAIL, "cid-1", "048213", NOW);
  const attempt = { email: EMAIL, cid: "cid-1" };
  assert.deepEqual(judgeOtp(counted(record, 1), { ...attempt, code: "048213" }, NOW), { outcome: "ok" });
  assert.deepEqual(judgeOtp(counted(record, 1), { ...attempt, code: "048214" }, NOW), { outcome: "invalid", attemptsLeft: 4 });
  assert.deepEqual(judgeOtp(counted(record, 4), { ...attempt, code: "000000" }, NOW), { outcome: "invalid", attemptsLeft: 1 });
  // Algo que no son 6 dígitos nunca coincide (y el intento ya quedó contado).
  assert.deepEqual(judgeOtp(counted(record, 2), { ...attempt, code: "48213" }, NOW), { outcome: "invalid", attemptsLeft: 3 });
});

test("al quinto error el código queda inutilizado, aunque después llegue el correcto", () => {
  assert.equal(OTP_MAX_ATTEMPTS, 5);
  const record = newOtpRecord(EMAIL, "cid-1", "048213", NOW);
  const attempt = { email: EMAIL, cid: "cid-1" };
  // El quinto intento todavía puede acertar…
  assert.deepEqual(judgeOtp(counted(record, 5), { ...attempt, code: "048213" }, NOW), { outcome: "ok" });
  // …pero si falla, ya no quedan intentos.
  assert.deepEqual(judgeOtp(counted(record, 5), { ...attempt, code: "111111" }, NOW), { outcome: "locked" });
  // Del sexto en adelante no se compara nada.
  assert.deepEqual(judgeOtp(counted(record, 6), { ...attempt, code: "048213" }, NOW), { outcome: "locked" });
  assert.deepEqual(judgeOtp(counted(record, 60), { ...attempt, code: "048213" }, NOW), { outcome: "locked" });
});

test("secuencia completa: cinco errores seguidos y luego el código bueno => bloqueado", () => {
  let stored = newOtpRecord(EMAIL, "cid-1", "048213", NOW);
  const tryCode = (code: string) => {
    stored = counted(stored, stored.attempts + 1);
    return judgeOtp(stored, { email: EMAIL, cid: "cid-1", code }, NOW + 30 * SEC).outcome;
  };
  assert.deepEqual(["100000", "100001", "100002", "100003", "100004"].map(tryCode), ["invalid", "invalid", "invalid", "invalid", "locked"]);
  assert.equal(tryCode("048213"), "locked");
});

test("vence a los 10 minutos exactos", () => {
  const record = counted(newOtpRecord(EMAIL, "cid-1", "048213", NOW), 1);
  const attempt = { email: EMAIL, cid: "cid-1", code: "048213" };
  assert.equal(judgeOtp(record, attempt, NOW + 599 * SEC).outcome, "ok");
  assert.equal(judgeOtp(record, attempt, NOW + 600 * SEC).outcome, "expired");
  assert.equal(judgeOtp(record, attempt, NOW + 3600 * SEC).outcome, "expired");
  // Un documento sin vencimiento legible (p. ej. importado de la tienda anterior) nunca vale.
  assert.equal(judgeOtp({ ...record, expiresAt: undefined as unknown as number }, attempt, NOW).outcome, "expired");
});

test("pedir otro código invalida el anterior: el desafío viejo ya no encuentra su código", () => {
  const second = counted(newOtpRecord(EMAIL, "cid-2", "777777", NOW + 60 * SEC), 1);
  // El navegador que aún tiene el primer desafío (cid-1) y el primer código no entra…
  assert.equal(judgeOtp(second, { email: EMAIL, cid: "cid-1", code: "048213" }, NOW + 61 * SEC).outcome, "expired");
  // …ni siquiera con el código nuevo si no es quien lo pidió.
  assert.equal(judgeOtp(second, { email: EMAIL, cid: "cid-1", code: "777777" }, NOW + 61 * SEC).outcome, "expired");
  assert.equal(judgeOtp(second, { email: EMAIL, cid: "cid-2", code: "777777" }, NOW + 61 * SEC).outcome, "ok");
});

test("sin código guardado, con otro correo o con un contador ilegible no se entra", () => {
  const record = newOtpRecord(EMAIL, "cid-1", "048213", NOW);
  const attempt = { email: EMAIL, cid: "cid-1", code: "048213" };
  assert.equal(judgeOtp(null, attempt, NOW).outcome, "expired");
  assert.equal(judgeOtp(undefined, attempt, NOW).outcome, "expired");
  assert.equal(judgeOtp(counted(record, 1), { ...attempt, email: "otra@correo.cl" }, NOW).outcome, "expired");
  // Si el intento no quedó contado (attempts = 0) o el contador no es un número, se rechaza sin comparar.
  assert.equal(judgeOtp(record, attempt, NOW).outcome, "locked");
  assert.equal(judgeOtp({ ...record, attempts: Number.NaN }, attempt, NOW).outcome, "locked");
  // Una huella hecha con otro secreto (p. ej. tras rotar SESSION_SECRET) no coincide.
  const foreign = counted(newOtpRecord(EMAIL, "cid-1", "048213", NOW, "otro-secreto-de-al-menos-16-caracteres"), 1);
  assert.deepEqual(judgeOtp(foreign, attempt, NOW), { outcome: "invalid", attemptsLeft: 4 });
});
