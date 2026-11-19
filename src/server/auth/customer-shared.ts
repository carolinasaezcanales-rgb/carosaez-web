/**
 * Constantes y utilidades de la sesión de compradores que no dependen de `next/headers`
 * (se pueden importar desde acciones, route handlers y pruebas). Sin estado.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { serverEnv } from "@/server/env";

/** Sesión sellada (AES-256-GCM): { sub, email, rt (refresh token) }. 30 días. */
export const CUSTOMER_SESSION_COOKIE = "cs_session";
/** ID token de Cognito (JWT firmado), httpOnly. Dura lo que el token (1 h; se renueva con el refresh token). */
export const CUSTOMER_ID_COOKIE = "cs_at";
/** Desafío OTP en curso (sellado): correo + sesión de Cognito. 10 min. */
export const CUSTOMER_OTP_COOKIE = "cs_otp";

export const CUSTOMER_SESSION_SECONDS = 60 * 60 * 24 * 30;
export const OTP_TTL_SECONDS = 10 * 60;
export const OTP_MAX_ATTEMPTS = 5;
/** Espera mínima entre dos envíos de código (la Lambda reutiliza el código si se pide antes de 30 s). */
export const OTP_RESEND_SECONDS = 35;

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
  key = Buffer.from(hkdfSync("sha256", serverEnv.sessionSecret, "carosaez", "customer-session-v1", 32));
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

/** Límite en memoria por proceso (ventana fija). Suficiente para una sola instancia; la Lambda impone el límite duro. */
type Bucket = { count: number; resetAt: number };
const g = globalThis as unknown as { __csCustomerRate?: Map<string, Bucket> };
const buckets = (g.__csCustomerRate ??= new Map<string, Bucket>());

export function rateLimit(key: string, limit: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (buckets.size > 5000) for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  b.count += 1;
  return b.count > limit
    ? { allowed: false, retryAfterSec: Math.ceil((b.resetAt - now) / 1000) }
    : { allowed: true, retryAfterSec: 0 };
}
export const clearRateLimit = (key: string) => void buckets.delete(key);
