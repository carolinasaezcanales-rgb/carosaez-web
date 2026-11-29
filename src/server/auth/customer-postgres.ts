/**
 * Cuentas de compradoras SIN contraseña sobre PostgreSQL (Kilby), sin Cognito ni Lambdas. Se usa cuando hay `DATABASE_URL`.
 *
 *  - Ingreso solo con código: correo -> 6 dígitos por correo (10 min, 5 intentos, un solo uso) -> sesión. La cuenta se
 *    crea con el primer código verificado. El código se genera aquí, se envía con el motor de correos de la tienda
 *    (plantilla `otp`) y en `store.auth_otp` solo queda su huella con llave (ver `otp.ts` / `otp-store.ts`).
 *  - Pedir un código responde igual exista o no una cuenta con ese correo (no se consulta la ficha antes de verificar).
 *  - El código queda ligado al navegador que lo pidió (cookie sellada `cs_otp`): un tercero que solo conoce el correo no
 *    puede gastar los intentos de un código ajeno.
 *  - Sesión: cookie `cs_session` httpOnly, SameSite=Lax y Secure en producción, con un token firmado (HMAC-SHA256, llave
 *    derivada de SESSION_SECRET) que lleva el correo y el vencimiento (30 días). Se verifica en cada uso y, además,
 *    la ficha debe seguir existiendo: eliminar la cuenta invalida las sesiones abiertas en otros dispositivos.
 *  - Nunca se registran códigos, cookies ni correos completos.
 *
 * Las funciones que leen cookies solo deben llamarse bajo <Suspense> (Cache Components), en acciones o route handlers.
 */
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { sendMail } from "@/server/mail";
import { scrubEmails } from "@/server/redact";
import { getCustomer, upsertCustomer } from "@/server/repos/customers";
import { clientIpKey } from "./client-ip";
import {
  clearRateLimit,
  CUSTOMER_ID_COOKIE,
  CUSTOMER_OTP_COOKIE,
  CUSTOMER_SESSION_COOKIE,
  CUSTOMER_SESSION_SECONDS,
  OTP_RESEND_SECONDS,
  OTP_TTL_SECONDS,
  cookieBase,
  hasSessionSecret,
  normalizeEmail,
  rateLimit,
  readSessionToken,
  seal,
  signSessionToken,
  unseal,
} from "./customer-shared";
import type { CustomerSession, OtpRequestResult, OtpVerifyResult } from "./customer-types";
import { devEchoCode, devOtpEchoEnabled } from "./dev-otp";
import { generateOtpCode, isOtpCode, judgeOtp, newChallengeId, newOtpRecord } from "./otp";
import { consumeOtp, countOtpAttempt, discardOtp, purgeExpiredOtps, putOtp } from "./otp-store";

/** Contenido de la cookie `cs_otp`. `t` distingue este sobre de cualquier otro sellado con la misma llave. */
type OtpChallenge = { t: "otp"; email: string; cid: string };

const GENERIC_UNAVAILABLE = "No pudimos enviar el código en este momento. Inténtalo de nuevo en unos minutos.";
const EXPIRED = "Tu código venció. Pide uno nuevo para continuar.";

const MIN = 60_000;
/** Margen al comparar la fecha de la sesión con la de la ficha (ambas las pone este mismo servidor). */
const CLOCK_SKEW_SECONDS = 60;
/** Límites en memoria (la tienda corre en una sola instancia). El tope de intentos POR CÓDIGO vive en la base. */
const LIMITS = {
  requestPerEmail: { limit: 5, windowMs: 15 * MIN },
  requestPerEmailDaily: { limit: 20, windowMs: 24 * 60 * MIN },
  requestPerIp: { limit: 12, windowMs: 15 * MIN },
  verifyPerEmail: { limit: 12, windowMs: 10 * MIN },
  verifyPerIp: { limit: 40, windowMs: 10 * MIN },
} as const;

/** Texto de un error para la consola: tipo y mensaje, sin correos y acotado. */
const errText = (error: unknown) => {
  const e = error as { name?: string; message?: string } | undefined;
  return scrubEmails([e?.name, e?.message].filter(Boolean).join(": ") || "error").slice(0, 200);
};

export const isCustomerAuthConfigured = () => hasSessionSecret();

/** Clave del límite por IP (ver `client-ip.ts`); null si no hay una dirección pública fiable: entonces no se aplica. */
async function clientIp(): Promise<string | null> {
  const h = await headers();
  return clientIpKey((name) => h.get(name));
}

type Limit = { allowed: boolean; retryAfterSec: number };
const pass: Limit = { allowed: true, retryAfterSec: 0 };
const check = (key: string, rule: { limit: number; windowMs: number }) => rateLimit(key, rule.limit, rule.windowMs);
const blocked = (...limits: Limit[]) => limits.some((l) => !l.allowed);
const retryAfter = (...limits: Limit[]) => Math.max(...limits.map((l) => l.retryAfterSec));

/* ——— 1) Solicitar código ——— */

export async function requestOtp(rawEmail: string): Promise<OtpRequestResult> {
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false, code: "invalid_email", message: "Revisa tu correo, parece incompleto." };
  if (!isCustomerAuthConfigured()) {
    console.error("[auth] SESSION_SECRET no está configurado: el ingreso de clientas está apagado.");
    return { ok: false, code: "unavailable", message: GENERIC_UNAVAILABLE };
  }

  const ip = await clientIp();
  const limits = [check(`otp:req:email:${email}`, LIMITS.requestPerEmail), ip ? check(`otp:req:ip:${ip}`, LIMITS.requestPerIp) : pass];
  if (blocked(...limits)) {
    return {
      ok: false,
      code: "rate_limited",
      retryAfter: retryAfter(...limits),
      message: "Pediste varios códigos seguidos. Espera unos minutos antes de intentar de nuevo.",
    };
  }
  // El tope diario solo cuenta pedidos que pasaron el límite anterior (los frenados no lo gastan).
  const daily = check(`otp:req:email-day:${email}`, LIMITS.requestPerEmailDaily);
  if (!daily.allowed) {
    return {
      ok: false,
      code: "throttled",
      retryAfter: daily.retryAfterSec,
      message: "Ya enviamos varios códigos a este correo. Vuelve a intentar en un rato.",
    };
  }

  try {
    const now = Date.now();
    const code = generateOtpCode();
    const cid = newChallengeId();
    // Mismo camino para cualquier correo: no se mira si ya existe una cuenta (no revela quién es clienta).
    await putOtp(newOtpRecord(email, cid, code, now));
    const mail = await sendMail("otp", email, { code, minutes: Math.round(OTP_TTL_SECONDS / 60) });
    if (!mail.ok) {
      // El motivo ya quedó en el registro de correos; sin correo no tiene sentido dejar un código vivo.
      await discardOtp(email, cid).catch(() => undefined);
      return { ok: false, code: "unavailable", message: GENERIC_UNAVAILABLE };
    }

    const jar = await cookies();
    const challenge: OtpChallenge = { t: "otp", email, cid };
    jar.set(CUSTOMER_OTP_COOKIE, seal(challenge, OTP_TTL_SECONDS), { ...cookieBase, maxAge: OTP_TTL_SECONDS });

    if (devOtpEchoEnabled()) await devEchoCode(email, code);
    await purgeExpiredOtps(now);
    return { ok: true, resendIn: OTP_RESEND_SECONDS };
  } catch (error) {
    console.error("[auth] requestOtp falló:", errText(error));
    return { ok: false, code: "unavailable", message: GENERIC_UNAVAILABLE };
  }
}

/* ——— 2) Verificar código ——— */

export async function verifyOtp(rawEmail: string, rawCode: string): Promise<OtpVerifyResult> {
  const email = normalizeEmail(rawEmail);
  const code = String(rawCode ?? "").replace(/\s+/g, "");
  if (!email || !isOtpCode(code)) {
    return { ok: false, code: "invalid_format", message: "Ingresa los 6 dígitos del código." };
  }
  if (!isCustomerAuthConfigured()) return { ok: false, code: "unavailable", message: GENERIC_UNAVAILABLE };

  const ip = await clientIp();
  const limits = [check(`otp:verify:email:${email}`, LIMITS.verifyPerEmail), ip ? check(`otp:verify:ip:${ip}`, LIMITS.verifyPerIp) : pass];
  if (blocked(...limits)) {
    return {
      ok: false,
      code: "rate_limited",
      retryAfter: retryAfter(...limits),
      message: "Demasiados intentos. Espera unos minutos y vuelve a probar.",
    };
  }

  const jar = await cookies();
  const challenge = unseal<OtpChallenge>(jar.get(CUSTOMER_OTP_COOKIE)?.value);
  if (!challenge || challenge.t !== "otp" || challenge.email !== email || typeof challenge.cid !== "string") {
    return { ok: false, code: "expired", message: EXPIRED };
  }

  try {
    // El intento se cuenta en la base ANTES de comparar; el veredicto usa el documento ya actualizado.
    const record = await countOtpAttempt(email, challenge.cid);
    const verdict = judgeOtp(record, { email, cid: challenge.cid, code });

    if (verdict.outcome === "invalid") {
      const left = verdict.attemptsLeft;
      return {
        ok: false,
        code: "invalid_code",
        attemptsLeft: left,
        message: `Ese código no coincide. Te quedan ${left} ${left === 1 ? "intento" : "intentos"}.`,
      };
    }
    if (verdict.outcome === "locked") {
      jar.delete(CUSTOMER_OTP_COOKIE);
      return { ok: false, code: "locked", message: "Superaste los intentos permitidos. Pide un código nuevo." };
    }
    // Un solo uso: solo sigue quien logra borrar el código (dos envíos a la vez no abren dos sesiones).
    if (verdict.outcome === "expired" || !record || !(await consumeOtp(email, challenge.cid, record.codeHash))) {
      jar.delete(CUSTOMER_OTP_COOKIE);
      return { ok: false, code: "expired", message: EXPIRED };
    }
  } catch (error) {
    console.error("[auth] verifyOtp falló:", errText(error));
    return { ok: false, code: "unavailable", message: "No pudimos verificar el código ahora. Inténtalo de nuevo." };
  }

  let isNew: boolean;
  try {
    isNew = await registerLogin(email);
  } catch (error) {
    console.error("[auth] no se pudo abrir la sesión:", errText(error));
    return { ok: false, code: "unavailable", message: "No pudimos iniciar tu sesión. Inténtalo de nuevo." };
  }

  jar.set(CUSTOMER_SESSION_COOKIE, signSessionToken(email), { ...cookieBase, maxAge: CUSTOMER_SESSION_SECONDS });
  jar.delete(CUSTOMER_OTP_COOKIE);
  jar.delete(CUSTOMER_ID_COOKIE); // resto de una sesión anterior con Cognito
  for (const key of ["otp:verify:email", "otp:req:email", "otp:req:email-day"]) clearRateLimit(`${key}:${email}`);
  return { ok: true, email, isNew };
}

/**
 * Crea/actualiza la ficha y manda la bienvenida la primera vez. Devuelve true si es su primer ingreso: una ficha
 * importada de la tienda anterior (`cognitoSub`) o que ya ingresó (`lastLoginAt`) no es nueva, aunque sí lo es una
 * creada solo por haber comprado como invitada.
 */
async function registerLogin(email: string): Promise<boolean> {
  const existing = await getCustomer(email);
  const isNew = !existing?.cognitoSub && !existing?.lastLoginAt;
  await upsertCustomer({ email, lastLoginAt: new Date().toISOString() });
  if (isNew) {
    void sendMail("welcome", email, { name: existing?.firstName }).catch((error) =>
      console.error("[auth] correo de bienvenida falló:", errText(error)),
    );
  }
  return isNew;
}

/* ——— Sesión ——— */

/**
 * Sesión de la compradora o null. Verifica firma y vencimiento del token y que la cuenta siga existiendo; una ficha
 * creada DESPUÉS de emitida la sesión (cuenta eliminada y vuelta a crear, p. ej. al comprar como invitada) tampoco
 * vale. Si la base no responde, no hay sesión (se falla cerrando).
 */
export async function getCustomerSession(): Promise<CustomerSession | null> {
  if (!isCustomerAuthConfigured()) return null;
  const jar = await cookies();
  // Las vigencias usan el reloj: con Cache Components hay que pasar antes por un acceso dinámico real.
  await connection();
  const token = readSessionToken(jar.get(CUSTOMER_SESSION_COOKIE)?.value);
  if (!token) return null;
  try {
    const customer = await getCustomer(token.email);
    if (!customer) return null;
    const createdAt = Date.parse(customer.createdAt);
    if (Number.isFinite(createdAt) && token.iat + CLOCK_SKEW_SECONDS < Math.floor(createdAt / 1000)) return null;
    return { email: token.email, ...(customer.cognitoSub ? { sub: customer.cognitoSub } : {}) };
  } catch (error) {
    console.error("[auth] no se pudo comprobar la sesión:", errText(error));
    return null;
  }
}

/** Cierra la sesión en este navegador: borra las cookies (el token no guarda estado en el servidor). */
export async function signOut(): Promise<void> {
  const jar = await cookies();
  for (const name of [CUSTOMER_SESSION_COOKIE, CUSTOMER_ID_COOKIE, CUSTOMER_OTP_COOKIE]) jar.delete(name);
}

/** Al eliminar la cuenta: no queda ningún código pendiente para ese correo (la ficha la borra la acción que llama). */
export async function deleteCustomerLogin(email: string): Promise<void> {
  await discardOtp(email);
}
