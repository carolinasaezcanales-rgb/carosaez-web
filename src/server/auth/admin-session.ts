/**
 * Ingreso al panel con código por correo (PostgreSQL / Kilby, sin Cognito): quién puede entrar y el token de sesión.
 * Lógica pura, sin `next/headers` ni base de datos (se prueba con `node --test`); el flujo está en `admin-otp.ts`.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { deriveKey, normalizeEmail } from "./customer-shared";

/**
 * ÚNICOS correos que pueden entrar al panel (definido por Peter el 29-nov-2026). No hay otra forma de dar acceso:
 * agregar o quitar una persona es cambiar esta lista y desplegar. Quitar un correo invalida sus sesiones abiertas
 * al instante, porque la lista se revisa en cada petición.
 */
export const ADMIN_EMAILS: readonly string[] = ["carolinasaezcanales@gmail.com", "prfulle@gmail.com", "hola@carosaez.cl"];

export const isAdminEmail = (email: string | null | undefined): email is string =>
  typeof email === "string" && ADMIN_EMAILS.includes(email);

/** La sesión del panel dura 30 días en el navegador donde se ingresó. */
export const ADMIN_OTP_SESSION_SECONDS = 60 * 60 * 24 * 30;
/**
 * El código del panel tiene 8 dígitos (el de las compradoras, 6). Quien conoce un correo autorizado puede pedir
 * códigos y probar 5 veces cada uno sin ver el correo; con 8 dígitos y el tope diario de códigos, acertar es
 * prácticamente imposible (del orden de 6 en 10 millones por día de intentos al máximo permitido).
 */
export const ADMIN_OTP_LENGTH = 8;
export const ADMIN_OTP_TTL_SECONDS = 10 * 60;

/**
 * Llave del código pendiente en `store.auth_otp`. Lleva un espacio, que un correo de compradora nunca tiene:
 * así el código del panel y el de la cuenta de compradora del mismo correo no se pisan ni se confunden.
 */
export const adminOtpKey = (email: string) => `admin ${email}`;

const VERSION = "v1";
const sign = (body: string, secret?: string) =>
  createHmac("sha256", deriveKey("admin-session-token-v1", secret)).update(`cs-admin:${VERSION}.${body}`).digest();

export type AdminToken = { email: string; iat: number; exp: number };

/**
 * Sesión del panel: `v1.<base64url(JSON{e,iat,exp})>.<base64url(HMAC-SHA256)>`, firmada con una llave derivada de
 * SESSION_SECRET solo para esto. La parte del medio tiene `exp` en segundos, igual que un JWT: `src/proxy.ts` la lee
 * (sin verificarla) para su comprobación rápida; la verificación real es `readAdminToken`.
 */
export function signAdminToken(email: string, now: number = Date.now(), secret?: string): string {
  const normalized = normalizeEmail(email);
  if (!isAdminEmail(normalized)) throw new Error("Correo sin acceso al panel.");
  const iat = Math.floor(now / 1000);
  const body = Buffer.from(JSON.stringify({ e: normalized, iat, exp: iat + ADMIN_OTP_SESSION_SECONDS }), "utf8").toString("base64url");
  return `${VERSION}.${body}.${sign(body, secret).toString("base64url")}`;
}

/** La sesión si la firma es válida, no venció y el correo SIGUE autorizado; null en cualquier otro caso. */
export function readAdminToken(value: string | undefined | null, now: number = Date.now(), secret?: string): AdminToken | null {
  if (!value || value.length > 1024) return null;
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== VERSION) return null;
  const [, body, signature] = parts;
  try {
    const given = Buffer.from(signature, "base64url");
    const expected = sign(body, secret);
    // La firma se compara en tiempo constante y ANTES de interpretar el contenido.
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    if (given.toString("base64url") !== signature) return null; // solo la forma canónica
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { e?: unknown; iat?: unknown; exp?: unknown };
    const email = normalizeEmail(parsed.e);
    const { iat, exp } = parsed;
    if (!email || email !== parsed.e || !isAdminEmail(email)) return null;
    if (typeof iat !== "number" || typeof exp !== "number" || !Number.isInteger(iat) || !Number.isInteger(exp)) return null;
    const nowSec = Math.floor(now / 1000);
    if (exp <= nowSec || exp - iat > ADMIN_OTP_SESSION_SECONDS || iat > nowSec + 60) return null;
    return { email, iat, exp };
  } catch {
    return null;
  }
}
