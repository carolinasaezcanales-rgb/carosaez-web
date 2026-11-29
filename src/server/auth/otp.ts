/**
 * Código de acceso de un solo uso (OTP) de las compradoras: generación, huella y veredicto. Lógica pura, sin base de
 * datos ni `next/headers` (se prueba con `node --test`); quien guarda y cuenta los intentos es `otp-store.ts`.
 *
 *  - 6 dígitos del generador criptográfico del sistema (`crypto.randomInt`, sin sesgo).
 *  - Nunca se guarda el código: solo HMAC-SHA256(llave derivada de SESSION_SECRET, correo + desafío + código).
 *    Sin la llave del servidor, quien lea la base no puede probar los 10^6 códigos posibles.
 *  - Vence a los 10 minutos, sirve una sola vez y admite 5 intentos; al quinto error queda inutilizado.
 */
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { deriveKey, OTP_MAX_ATTEMPTS, OTP_TTL_SECONDS } from "./customer-shared";

export const OTP_LENGTH = 6;
/** true si el texto son exactamente los dígitos del código (6 para las compradoras; el panel usa 8). */
export const isOtpCode = (value: string, length: number = OTP_LENGTH) => value.length === length && /^\d+$/.test(value);

/** Documento de `store.auth_otp` (uno por correo: pedir otro código reemplaza al anterior). Tiempos en segundos. */
export type OtpRecord = {
  email: string;
  /** Identificador aleatorio del pedido de código; también viaja sellado en la cookie `cs_otp` del navegador que lo pidió. */
  cid: string;
  codeHash: string;
  /** Intentos de verificación ya contados (se incrementa en la base ANTES de comparar). */
  attempts: number;
  expiresAt: number;
  sentAt: number;
};

export type OtpVerdict =
  | { outcome: "ok" }
  | { outcome: "invalid"; attemptsLeft: number }
  /** Se agotaron los intentos: el código quedó inutilizado aunque después se escriba bien. */
  | { outcome: "locked" }
  /** No hay código vigente para este navegador (venció, se pidió otro o ya se usó). */
  | { outcome: "expired" };

export function generateOtpCode(length: number = OTP_LENGTH): string {
  return String(randomInt(0, 10 ** length)).padStart(length, "0");
}

export const newChallengeId = () => randomBytes(18).toString("base64url");

/** Huella con llave del código. `secret` solo se pasa en pruebas; por defecto usa SESSION_SECRET. */
export function hashOtp(email: string, cid: string, code: string, secret?: string): string {
  return createHmac("sha256", deriveKey("customer-otp-v1", secret))
    .update(JSON.stringify([email, cid, code]))
    .digest("base64url");
}

function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Nuevo documento para guardar al enviar un código. */
export function newOtpRecord(email: string, cid: string, code: string, now: number = Date.now(), secret?: string): OtpRecord {
  const sentAt = Math.floor(now / 1000);
  return { email, cid, codeHash: hashOtp(email, cid, code, secret), attempts: 0, expiresAt: sentAt + OTP_TTL_SECONDS, sentAt };
}

/**
 * Veredicto de un intento. `record` es el documento DESPUÉS de contar este intento (`attempts` ya incluye el actual),
 * o null si no hay código para ese correo y desafío. La comparación es en tiempo constante.
 */
export function judgeOtp(
  record: OtpRecord | null | undefined,
  attempt: { email: string; cid: string; code: string; /** Largo esperado del código (por defecto 6). */ length?: number },
  now: number = Date.now(),
  secret?: string,
): OtpVerdict {
  if (!record || record.email !== attempt.email || record.cid !== attempt.cid || typeof record.codeHash !== "string") {
    return { outcome: "expired" };
  }
  const attempts = Number(record.attempts);
  const expiresAt = Number(record.expiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= Math.floor(now / 1000)) return { outcome: "expired" };
  // Sin contador fiable no se compara nada; pasado el tope tampoco (aunque el código venga correcto).
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > OTP_MAX_ATTEMPTS) return { outcome: "locked" };
  if (isOtpCode(attempt.code, attempt.length) && sameHash(record.codeHash, hashOtp(attempt.email, attempt.cid, attempt.code, secret))) {
    return { outcome: "ok" };
  }
  const attemptsLeft = OTP_MAX_ATTEMPTS - attempts;
  return attemptsLeft > 0 ? { outcome: "invalid", attemptsLeft } : { outcome: "locked" };
}
