/**
 * Constantes y utilidades de la sesión de vendedoras que no dependen de `next/headers`
 * (se pueden importar desde acciones, route handlers y pruebas). Mismo patrón que `customer-shared.ts`,
 * con otra clave derivada (la cookie de una clienta nunca sirve como sesión de vendedora).
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { serverEnv } from "@/server/env";
import { hit, reset } from "./rate-limit";

/** Sesión sellada (AES-256-GCM): { sub, email, rt (refresh token) }. 30 días. */
export const SELLER_SESSION_COOKIE = "cs_seller_session";
/** ID token de Cognito (JWT firmado), httpOnly. */
export const SELLER_ID_COOKIE = "cs_seller_at";
/** Desafío OTP en curso (sellado). 10 min. */
export const SELLER_OTP_COOKIE = "cs_seller_otp";

export const SELLER_SESSION_SECONDS = 60 * 60 * 24 * 30;
export const SELLER_OTP_TTL_SECONDS = 10 * 60;
export const SELLER_OTP_MAX_ATTEMPTS = 5;
export const SELLER_OTP_RESEND_SECONDS = 35;
export const SELLER_OTP_LENGTH = serverEnv.sellers.otpLength;

export const cookieBase = {
  httpOnly: true,
  secure: serverEnv.isProduction,
  sameSite: "lax" as const,
  path: "/",
};

let key: Buffer | undefined;
function sealKey() {
  if (key) return key;
  if (!serverEnv.sessionSecret || serverEnv.sessionSecret.length < 16) {
    throw new Error("SESSION_SECRET no está configurado (mínimo 16 caracteres).");
  }
  key = Buffer.from(hkdfSync("sha256", serverEnv.sessionSecret, "carosaez", "seller-session-v1", 32));
  return key;
}

/** Cifra y autentica un objeto JSON (AES-256-GCM). Resultado: base64url(iv | tag | ciphertext). */
export function seal(payload: Record<string, unknown>, ttlSeconds: number): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sealKey(), iv);
  const body = JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds });
  const enc = Buffer.concat([cipher.update(body, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString("base64url");
}

/** Descifra; devuelve null si fue manipulado, está mal formado o venció. */
export function unseal<T extends Record<string, unknown>>(value: string | undefined): (T & { exp: number }) | null {
  if (!value) return null;
  try {
    const raw = Buffer.from(value, "base64url");
    if (raw.length < 29) return null;
    const decipher = createDecipheriv("aes-256-gcm", sealKey(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const body = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(body) as T & { exp: number };
    return parsed.exp > Math.floor(Date.now() / 1000) ? parsed : null;
  } catch {
    return null;
  }
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null;
}

/** Límite de intentos (ver rate-limit.ts). */
export const rateLimit = hit;
export const clearRateLimit = reset;
