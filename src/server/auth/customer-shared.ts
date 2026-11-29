/**
 * Constantes y utilidades de la sesión de compradores que no dependen de `next/headers`
 * (se pueden importar desde acciones, route handlers y pruebas). Sin estado.
 */
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/server/env";

/**
 * Sesión del comprador, 30 días. Con PostgreSQL es un token firmado (HMAC-SHA256) con el correo y el vencimiento
 * (`signSessionToken`); con Cognito es un sobre sellado (AES-256-GCM) con { sub, email, rt (refresh token) }.
 */
export const CUSTOMER_SESSION_COOKIE = "cs_session";
/** Solo Cognito: ID token (JWT firmado), httpOnly. Dura lo que el token (1 h; se renueva con el refresh token). */
export const CUSTOMER_ID_COOKIE = "cs_at";
/** Desafío OTP en curso (sellado): correo + identificador del código pedido (o la sesión de Cognito). 10 min. */
export const CUSTOMER_OTP_COOKIE = "cs_otp";

export const CUSTOMER_SESSION_SECONDS = 60 * 60 * 24 * 30;
export const OTP_TTL_SECONDS = 10 * 60;
export const OTP_MAX_ATTEMPTS = 5;
/** Espera que muestra la interfaz antes de ofrecer «Reenviar código». */
export const OTP_RESEND_SECONDS = 35;

export const cookieBase = {
  httpOnly: true,
  secure: serverEnv.isProduction,
  sameSite: "lax" as const,
  path: "/",
};

/** true si hay un SESSION_SECRET utilizable (sin él no se firman sesiones ni códigos). */
export const hasSessionSecret = (secret: string = serverEnv.sessionSecret) => typeof secret === "string" && secret.length >= 16;

/**
 * Llave de 32 bytes derivada de SESSION_SECRET con HKDF-SHA256. Cada uso tiene su propia `info`, así una llave
 * nunca sirve para otro fin (un desafío de código no puede pasar por una sesión, ni al revés).
 */
const derived = new Map<string, Buffer>();
export function deriveKey(info: string, secret: string = serverEnv.sessionSecret): Buffer {
  if (!hasSessionSecret(secret)) throw new Error("SESSION_SECRET no está configurado (mínimo 16 caracteres).");
  const make = () => Buffer.from(hkdfSync("sha256", secret, "carosaez", info, 32));
  // Solo se memoriza la llave del secreto del servidor (las pruebas pasan otros secretos).
  if (secret !== serverEnv.sessionSecret) return make();
  let key = derived.get(info);
  if (!key) derived.set(info, (key = make()));
  return key;
}

const sealKey = () => deriveKey("customer-session-v1");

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

/* ——— Token de sesión firmado (PostgreSQL) ——— */

const SESSION_TOKEN_VERSION = "v1";
const sessionKey = (secret?: string) => deriveKey("customer-session-token-v1", secret);
const signSession = (body: string, secret?: string) =>
  createHmac("sha256", sessionKey(secret)).update(`cs-session:${SESSION_TOKEN_VERSION}.${body}`).digest();

export type SessionToken = { email: string; iat: number; exp: number };

/**
 * Sesión del comprador: `v1.<base64url(JSON{e,iat,exp})>.<base64url(HMAC-SHA256)>`. Mismo esquema que la cookie
 * `cs_last_order` (payments/session.ts): carga útil + vencimiento + firma con SESSION_SECRET, aquí con una llave
 * derivada solo para este fin. No guarda nada más que el correo y dos fechas (en segundos).
 */
export function signSessionToken(email: string, now: number = Date.now(), secret?: string): string {
  const normalized = normalizeEmail(email);
  if (!normalized) throw new Error("Correo inválido para la sesión.");
  const iat = Math.floor(now / 1000);
  const body = Buffer.from(JSON.stringify({ e: normalized, iat, exp: iat + CUSTOMER_SESSION_SECONDS }), "utf8").toString("base64url");
  return `${SESSION_TOKEN_VERSION}.${body}.${signSession(body, secret).toString("base64url")}`;
}

/** Devuelve la sesión si la firma es válida y no venció; null si falta, fue alterada, venció o no es de este tipo. */
export function readSessionToken(value: string | undefined | null, now: number = Date.now(), secret?: string): SessionToken | null {
  if (!value || value.length > 1024) return null;
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== SESSION_TOKEN_VERSION) return null;
  const [, body, signature] = parts;
  try {
    const given = Buffer.from(signature, "base64url");
    const expected = signSession(body, secret);
    // La firma se compara en tiempo constante y ANTES de interpretar el contenido.
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    if (given.toString("base64url") !== signature) return null; // solo la forma canónica
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { e?: unknown; iat?: unknown; exp?: unknown };
    const email = normalizeEmail(parsed.e);
    const { iat, exp } = parsed;
    if (!email || email !== parsed.e) return null;
    if (typeof iat !== "number" || typeof exp !== "number" || !Number.isInteger(iat) || !Number.isInteger(exp)) return null;
    const nowSec = Math.floor(now / 1000);
    if (exp <= nowSec || exp - iat > CUSTOMER_SESSION_SECONDS || iat > nowSec + 60) return null;
    return { email, iat, exp };
  } catch {
    return null;
  }
}

/** Límite en memoria por proceso (ventana fija). Suficiente para una sola instancia. */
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
