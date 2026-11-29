/**
 * Ingreso al panel de administración con código por correo, sobre PostgreSQL (Kilby), sin Cognito ni contraseñas.
 *
 *  - Solo entran los correos de `ADMIN_EMAILS` (admin-session.ts). Pedir un código con cualquier otro correo responde
 *    igual y demora parecido, pero no envía nada.
 *  - Código de 8 dígitos por correo: vence en 10 minutos, sirve una sola vez y admite 5 intentos. En la base solo
 *    queda su huella con llave (`store.auth_otp`, mismos mecanismos que el ingreso de compradoras: otp.ts / otp-store.ts).
 *  - El código queda ligado al navegador que lo pidió (cookie sellada `cs_admin_ch`): no sirve en otro navegador.
 *  - Sesión de 30 días: cookie `cs_admin` httpOnly, Secure en producción, SameSite=Lax, con un token firmado
 *    (HMAC-SHA256). En cada petición se verifica la firma, el vencimiento y que el correo siga en la lista.
 *  - Cada ingreso y cada salida quedan en la auditoría. Nunca se registran códigos, cookies ni correos completos.
 *
 * Las funciones que leen cookies solo se llaman bajo <Suspense>, en acciones o route handlers (Cache Components).
 */
import { cookies, headers } from "next/headers";
import { auditLog } from "@/server/admin/audit";
import { sendMail } from "@/server/mail";
import { maskEmail, scrubEmails } from "@/server/redact";
import {
  ADMIN_OTP_LENGTH,
  ADMIN_OTP_SESSION_SECONDS,
  ADMIN_OTP_TTL_SECONDS,
  adminOtpKey,
  isAdminEmail,
  readAdminToken,
  signAdminToken,
} from "./admin-session";
import { ADMIN_ACCESS_COOKIE, ADMIN_CHALLENGE_COOKIE, ADMIN_COOKIE, ADMIN_REFRESH_COOKIE } from "./admin-shared";
import { clientIpKey } from "./client-ip";
import { clearRateLimit, cookieBase, hasSessionSecret, normalizeEmail, rateLimit, seal, unseal } from "./customer-shared";
import { devEchoCode, devOtpEchoEnabled } from "./dev-otp";
import { generateOtpCode, isOtpCode, judgeOtp, newChallengeId, newOtpRecord } from "./otp";
import { consumeOtp, countOtpAttempt, discardOtp, putOtp } from "./otp-store";

/** Contenido de la cookie `cs_admin_ch`. `t` lo distingue de cualquier otro sobre sellado con la misma llave. */
type Challenge = { t: "admin-otp"; email: string; cid: string };

export type AdminCodeRequest = { ok: true; email: string } | { ok: false; error: string };
export type AdminCodeVerify = { ok: true; email: string } | { ok: false; error: string; /** Hay que pedir un código nuevo. */ restart?: boolean };

const UNAVAILABLE = "No pudimos enviar el código en este momento. Inténtalo de nuevo en unos minutos.";
const EXPIRED = "Ese código ya no sirve: venció, se usó o se agotaron los intentos. Pide uno nuevo.";
const MISMATCH = "El código no coincide. Revisa el correo más reciente e inténtalo de nuevo.";
const TOO_MANY = "Demasiados intentos. Espera unos minutos y vuelve a probar.";

const MIN = 60_000;
/**
 * Límites en memoria (la tienda corre en una sola instancia). El tope de 5 intentos POR CÓDIGO vive en la base.
 * Con 30 códigos por día y 5 intentos cada uno, quien solo conoce un correo autorizado tiene a lo más 150 intentos
 * diarios sobre 100 millones de códigos posibles.
 */
const LIMITS = {
  requestPerEmail: { limit: 5, windowMs: 15 * MIN },
  requestPerEmailDaily: { limit: 30, windowMs: 24 * 60 * MIN },
  requestPerIp: { limit: 10, windowMs: 15 * MIN },
  verifyPerEmail: { limit: 15, windowMs: 10 * MIN },
  verifyPerIp: { limit: 30, windowMs: 10 * MIN },
} as const;

type Limit = { allowed: boolean; retryAfterSec: number };
const pass: Limit = { allowed: true, retryAfterSec: 0 };
const check = (key: string, rule: { limit: number; windowMs: number }) => rateLimit(key, rule.limit, rule.windowMs);

const errText = (error: unknown) => {
  const e = error as { name?: string; message?: string } | undefined;
  return scrubEmails([e?.name, e?.message].filter(Boolean).join(": ") || "error").slice(0, 200);
};

/** Clave del límite por IP; null si no hay una dirección pública fiable (entonces no se aplica). */
async function clientIp(): Promise<string | null> {
  const h = await headers();
  return clientIpKey((name) => h.get(name));
}

export const isAdminOtpConfigured = () => hasSessionSecret();

/* ——— 1) Pedir el código ——— */

export async function requestAdminCode(rawEmail: unknown): Promise<AdminCodeRequest> {
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false, error: "Revisa el correo, parece incompleto." };
  if (!isAdminOtpConfigured()) {
    console.error("[admin-auth] SESSION_SECRET no está configurado: el ingreso al panel está apagado.");
    return { ok: false, error: UNAVAILABLE };
  }

  // Los límites se aplican a cualquier correo, autorizado o no: la respuesta no delata la lista.
  const ip = await clientIp();
  const limits = [check(`adm:req:email:${email}`, LIMITS.requestPerEmail), ip ? check(`adm:req:ip:${ip}`, LIMITS.requestPerIp) : pass];
  if (limits.some((limit) => !limit.allowed)) return { ok: false, error: "Pediste varios códigos seguidos. Espera unos minutos antes de intentar de nuevo." };
  if (!check(`adm:req:email-day:${email}`, LIMITS.requestPerEmailDaily).allowed) {
    return { ok: false, error: "Ya se enviaron muchos códigos a este correo hoy. Vuelve a intentar más tarde." };
  }

  const cid = newChallengeId();
  if (isAdminEmail(email)) {
    try {
      const code = generateOtpCode(ADMIN_OTP_LENGTH);
      const key = adminOtpKey(email);
      await putOtp(newOtpRecord(key, cid, code));
      const mail = await sendMail("admin_otp", email, { code, minutes: Math.round(ADMIN_OTP_TTL_SECONDS / 60) });
      if (!mail.ok) {
        // El motivo quedó en el registro de correos; sin correo no tiene sentido dejar un código vivo.
        await discardOtp(key, cid).catch(() => undefined);
        return { ok: false, error: UNAVAILABLE };
      }
      if (devOtpEchoEnabled()) await devEchoCode(email, code);
    } catch (error) {
      console.error("[admin-auth] no se pudo enviar el código:", errText(error));
      return { ok: false, error: UNAVAILABLE };
    }
  } else {
    // Demora parecida a un envío real, y la misma respuesta: no se revela qué correos tienen acceso.
    await new Promise((resolve) => setTimeout(resolve, 350 + Math.random() * 450));
    console.warn("[admin-auth] código pedido para un correo sin acceso:", maskEmail(email));
  }

  const challenge: Challenge = { t: "admin-otp", email, cid };
  (await cookies()).set(ADMIN_CHALLENGE_COOKIE, seal(challenge, ADMIN_OTP_TTL_SECONDS), { ...cookieBase, maxAge: ADMIN_OTP_TTL_SECONDS });
  return { ok: true, email };
}

/* ——— 2) Verificar el código ——— */

export async function verifyAdminCode(rawCode: unknown): Promise<AdminCodeVerify> {
  if (!isAdminOtpConfigured()) return { ok: false, error: UNAVAILABLE };
  const jar = await cookies();
  const challenge = unseal<Challenge>(jar.get(ADMIN_CHALLENGE_COOKIE)?.value);
  if (!challenge || challenge.t !== "admin-otp" || typeof challenge.email !== "string" || typeof challenge.cid !== "string") {
    return { ok: false, restart: true, error: "Tu código venció. Pide uno nuevo para continuar." };
  }
  const code = String(rawCode ?? "").replace(/[\s-]+/g, "");
  if (!isOtpCode(code, ADMIN_OTP_LENGTH)) return { ok: false, error: `Escribe los ${ADMIN_OTP_LENGTH} dígitos del código.` };

  const { email, cid } = challenge;
  const ip = await clientIp();
  const limits = [check(`adm:verify:email:${email}`, LIMITS.verifyPerEmail), ip ? check(`adm:verify:ip:${ip}`, LIMITS.verifyPerIp) : pass];
  if (limits.some((limit) => !limit.allowed)) return { ok: false, error: TOO_MANY };
  // Correo sin acceso: nunca hubo un código que comparar.
  if (!isAdminEmail(email)) return { ok: false, error: MISMATCH };

  const key = adminOtpKey(email);
  try {
    // El intento se cuenta en la base ANTES de comparar; el veredicto usa el documento ya actualizado.
    const record = await countOtpAttempt(key, cid);
    const verdict = judgeOtp(record, { email: key, cid, code, length: ADMIN_OTP_LENGTH });
    if (verdict.outcome === "invalid") return { ok: false, error: MISMATCH };
    // Un solo uso: solo sigue quien logra borrar el código (dos envíos a la vez no abren dos sesiones).
    if (verdict.outcome !== "ok" || !record || !(await consumeOtp(key, cid, record.codeHash))) {
      jar.delete(ADMIN_CHALLENGE_COOKIE);
      return { ok: false, restart: true, error: EXPIRED };
    }
  } catch (error) {
    console.error("[admin-auth] no se pudo verificar el código:", errText(error));
    return { ok: false, error: "No pudimos verificar el código ahora. Inténtalo de nuevo." };
  }

  jar.set(ADMIN_COOKIE, signAdminToken(email), { ...cookieBase, maxAge: ADMIN_OTP_SESSION_SECONDS });
  // Fuera el desafío y cualquier resto de una sesión anterior con Cognito.
  for (const name of [ADMIN_CHALLENGE_COOKIE, ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE]) jar.delete(name);
  for (const name of ["adm:req:email", "adm:req:email-day", "adm:verify:email"]) clearRateLimit(`${name}:${email}`);
  await auditLog(email, "login", "admin", email, { method: "otp" });
  return { ok: true, email };
}

/* ——— Sesión ——— */

/** Sesión del panel a partir de la cookie `cs_admin`, o null (firma inválida, vencida o correo ya sin acceso). */
export function adminOtpSession(cookieValue: string | undefined): { email: string; sub: string; groups: string[] } | null {
  if (!isAdminOtpConfigured()) return null;
  const token = readAdminToken(cookieValue);
  return token ? { email: token.email, sub: `otp:${token.email}`, groups: ["admin"] } : null;
}

/** Cierra la sesión en este navegador (el token no guarda estado en el servidor). */
export async function signOutAdminOtp(): Promise<void> {
  const jar = await cookies();
  const session = adminOtpSession(jar.get(ADMIN_COOKIE)?.value);
  for (const name of [ADMIN_COOKIE, ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE, ADMIN_CHALLENGE_COOKIE]) jar.delete(name);
  if (session) await auditLog(session.email, "logout", "admin", session.email, { method: "otp" });
}
