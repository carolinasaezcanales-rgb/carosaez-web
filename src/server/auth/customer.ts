/**
 * Cuentas de compradores SIN contraseña: correo -> código de 6 dígitos (10 min, 5 intentos) -> sesión de 30 días.
 * Este módulo es la puerta única para el resto de la tienda. Con `DATABASE_URL` (Kilby) cada función delega en
 * `customer-postgres.ts` (código y sesión propios sobre PostgreSQL, sin Cognito). Sin `DATABASE_URL` rige el camino
 * original de AWS, que sigue aquí sin cambios (user pool `carosaez-customers`):
 *
 *  - Ingreso solo con OTP: correo -> código de 6 dígitos (10 min, 5 intentos) -> sesión. La cuenta se crea con el primer
 *    OTP verificado. El OTP lo genera y envía la Lambda `carosaez-auth-create` (custom auth de Cognito) y lo verifica
 *    `carosaez-auth-verify` en tiempo constante; ver deploy/aws/infra/customers-pool.sh.
 *  - Sesión: cookie sellada `cs_session` (AES-256-GCM con SESSION_SECRET; guarda el refresh token) + `cs_at` (ID token
 *    JWT). Todas httpOnly, SameSite=Lax y Secure en producción. Los JWT se verifican con aws-jwt-verify.
 *  - Nunca se registran códigos, tokens ni correos completos. Las respuestas no revelan si una cuenta existe: toda
 *    dirección recibe el mismo flujo.
 *
 * Las Server Actions (con zod) están en `customer-actions.ts`. Las funciones de este módulo que leen cookies solo
 * deben llamarse bajo <Suspense> (Cache Components), en acciones o en route handlers.
 */
import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminGetUserCommand,
  AdminSetUserPasswordCommand,
  InitiateAuthCommand,
  RespondToAuthChallengeCommand,
  RevokeTokenCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { CognitoJwtVerifier } from "aws-jwt-verify";
import { randomBytes, createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { cache } from "react";
import { ddb, cognito } from "@/server/aws";
import { serverEnv } from "@/server/env";
import { sendMail } from "@/server/mail";
import { getCustomer, upsertCustomer } from "@/server/repos/customers";
import {
  clearRateLimit,
  CUSTOMER_ID_COOKIE,
  CUSTOMER_OTP_COOKIE,
  CUSTOMER_SESSION_COOKIE,
  CUSTOMER_SESSION_SECONDS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_SECONDS,
  OTP_TTL_SECONDS,
  cookieBase,
  normalizeEmail,
  rateLimit,
  seal,
  unseal,
} from "./customer-shared";
import * as postgresAuth from "./customer-postgres";
import type { CustomerSession, OtpRequestResult, OtpVerifyResult } from "./customer-types";

export type { CustomerSession, OtpRequestResult, OtpVerifyResult };

/** true con PostgreSQL (Kilby): el ingreso no usa Cognito. */
const isPostgres = () => Boolean(process.env.DATABASE_URL);

const OTP_TABLE = `${serverEnv.tablePrefix}-auth-otp`;

export function isCustomerAuthConfigured() {
  if (isPostgres()) return postgresAuth.isCustomerAuthConfigured();
  return Boolean(serverEnv.cognito.customerPoolId && serverEnv.cognito.customerClientId);
}

/* ——— JWT ——— */

let verifier: ReturnType<typeof makeVerifier> | undefined;
function makeVerifier() {
  return CognitoJwtVerifier.create({
    userPoolId: serverEnv.cognito.customerPoolId,
    clientId: serverEnv.cognito.customerClientId,
    tokenUse: "id",
  });
}

async function verifyIdToken(token: string | undefined): Promise<CustomerSession | null> {
  if (!token || !isCustomerAuthConfigured()) return null;
  try {
    verifier ??= makeVerifier();
    const claims = await verifier.verify(token);
    const email = normalizeEmail(claims.email);
    return email ? { email, sub: String(claims.sub) } : null;
  } catch {
    return null;
  }
}

/* ——— Utilidades ——— */

const errName = (error: unknown) => (error as { name?: string })?.name ?? "";

/** IP del cliente (CloudFront/ALB agregan X-Forwarded-For); solo para limitar abusos. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip") || "unknown";
}

async function readOtpRecord(email: string) {
  try {
    const out = await ddb().send(new GetCommand({ TableName: OTP_TABLE, Key: { email } }));
    return out.Item as { attempts?: number; expiresAt?: number; codeHash?: string; sentAt?: number } | undefined;
  } catch {
    return undefined;
  }
}

/** Crea el usuario en el pool si no existe (sin correo de Cognito) y lo deja CONFIRMED con una clave aleatoria inutilizable. */
const knownUsers = new Set<string>();
async function ensureUser(email: string) {
  if (knownUsers.has(email)) return;
  const UserPoolId = serverEnv.cognito.customerPoolId;
  try {
    const user = await cognito().send(new AdminGetUserCommand({ UserPoolId, Username: email }));
    if (user.UserStatus === "FORCE_CHANGE_PASSWORD") await setUnusablePassword(email);
  } catch (error) {
    if (errName(error) !== "UserNotFoundException") throw error;
    try {
      await cognito().send(
        new AdminCreateUserCommand({
          UserPoolId,
          Username: email,
          MessageAction: "SUPPRESS",
          UserAttributes: [
            { Name: "email", Value: email },
            { Name: "email_verified", Value: "true" },
          ],
        }),
      );
    } catch (createError) {
      if (errName(createError) !== "UsernameExistsException") throw createError;
    }
    await setUnusablePassword(email);
  }
  if (knownUsers.size > 5000) knownUsers.clear();
  knownUsers.add(email);
}

/** El pool no ofrece flujos de contraseña al app client; esta clave solo deja la cuenta en estado CONFIRMED. */
async function setUnusablePassword(email: string) {
  const Password = `Aa1!${randomBytes(24).toString("base64url")}`;
  await cognito().send(
    new AdminSetUserPasswordCommand({ UserPoolId: serverEnv.cognito.customerPoolId, Username: email, Password, Permanent: true }),
  );
}

/* ——— 1) Solicitar OTP ——— */

const GENERIC_UNAVAILABLE = "No pudimos enviar el código en este momento. Inténtalo de nuevo en unos minutos.";

export async function requestOtp(rawEmail: string): Promise<OtpRequestResult> {
  if (isPostgres()) return postgresAuth.requestOtp(rawEmail);
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false, code: "invalid_email", message: "Revisa tu correo, parece incompleto." };
  if (!isCustomerAuthConfigured()) return { ok: false, code: "unavailable", message: GENERIC_UNAVAILABLE };

  const ip = await clientIp();
  const byEmail = rateLimit(`otp:req:email:${email}`, 5, 15 * 60_000);
  const byIp = rateLimit(`otp:req:ip:${ip}`, 12, 15 * 60_000);
  if (!byEmail.allowed || !byIp.allowed) {
    const retryAfter = Math.max(byEmail.retryAfterSec, byIp.retryAfterSec);
    return {
      ok: false,
      code: "rate_limited",
      retryAfter,
      message: "Pediste varios códigos seguidos. Espera unos minutos antes de intentar de nuevo.",
    };
  }

  try {
    await ensureUser(email);
    const out = await cognito().send(
      new InitiateAuthCommand({
        ClientId: serverEnv.cognito.customerClientId,
        AuthFlow: "CUSTOM_AUTH",
        AuthParameters: { USERNAME: email },
      }),
    );
    const params = out.ChallengeParameters ?? {};
    if (out.ChallengeName !== "CUSTOM_CHALLENGE" || !out.Session || !params.USERNAME) throw new Error("respuesta inesperada");
    if (params.status === "throttled") {
      return { ok: false, code: "throttled", message: "Ya enviamos varios códigos a este correo. Vuelve a intentar en un rato." };
    }
    if (params.status === "mail_error") {
      return { ok: false, code: "unavailable", message: GENERIC_UNAVAILABLE };
    }

    const jar = await cookies();
    jar.set(CUSTOMER_OTP_COOKIE, seal({ email, session: out.Session, username: params.USERNAME }, OTP_TTL_SECONDS), {
      ...cookieBase,
      maxAge: OTP_TTL_SECONDS,
    });

    if (!serverEnv.isProduction && process.env.NODE_ENV !== "production" && process.env.DEV_OTP_ECHO === "1") {
      const { devEchoOtp } = await import("./dev-otp");
      await devEchoOtp(email, params.mid);
    }
    return { ok: true, resendIn: OTP_RESEND_SECONDS };
  } catch (error) {
    console.error("[auth] requestOtp falló:", errName(error) || (error as Error)?.message);
    return { ok: false, code: "unavailable", message: GENERIC_UNAVAILABLE };
  }
}

/* ——— 2) Verificar OTP ——— */

export async function verifyOtp(rawEmail: string, rawCode: string): Promise<OtpVerifyResult> {
  if (isPostgres()) return postgresAuth.verifyOtp(rawEmail, rawCode);
  const email = normalizeEmail(rawEmail);
  const code = String(rawCode ?? "").replace(/\s+/g, "");
  if (!email || !/^\d{6}$/.test(code)) {
    return { ok: false, code: "invalid_format", message: "Ingresa los 6 dígitos del código." };
  }
  if (!isCustomerAuthConfigured()) return { ok: false, code: "unavailable", message: GENERIC_UNAVAILABLE };

  const ip = await clientIp();
  const byEmail = rateLimit(`otp:verify:email:${email}`, 12, 10 * 60_000);
  const byIp = rateLimit(`otp:verify:ip:${ip}`, 40, 10 * 60_000);
  if (!byEmail.allowed || !byIp.allowed) {
    return {
      ok: false,
      code: "rate_limited",
      retryAfter: Math.max(byEmail.retryAfterSec, byIp.retryAfterSec),
      message: "Demasiados intentos. Espera unos minutos y vuelve a probar.",
    };
  }

  const jar = await cookies();
  const challenge = unseal<{ email: string; session: string; username: string }>(jar.get(CUSTOMER_OTP_COOKIE)?.value);
  if (!challenge || challenge.email !== email) {
    return { ok: false, code: "expired", message: "Tu código venció. Pide uno nuevo para continuar." };
  }

  let result;
  try {
    result = await cognito().send(
      new RespondToAuthChallengeCommand({
        ClientId: serverEnv.cognito.customerClientId,
        ChallengeName: "CUSTOM_CHALLENGE",
        Session: challenge.session,
        ChallengeResponses: { USERNAME: challenge.username, ANSWER: code },
      }),
    );
  } catch (error) {
    const name = errName(error);
    if (name === "NotAuthorizedException" || name === "CodeMismatchException" || name === "ExpiredCodeException") {
      // Cognito cerró el intento: intentos agotados o sesión vencida.
      jar.delete(CUSTOMER_OTP_COOKIE);
      const record = await readOtpRecord(email);
      const now = Math.floor(Date.now() / 1000);
      if (record?.codeHash && (record.attempts ?? 0) >= OTP_MAX_ATTEMPTS && (record.expiresAt ?? 0) > now) {
        return { ok: false, code: "locked", message: "Superaste los intentos permitidos. Pide un código nuevo." };
      }
      return { ok: false, code: "expired", message: "Tu código venció. Pide uno nuevo para continuar." };
    }
    console.error("[auth] verifyOtp falló:", name || (error as Error)?.message);
    return { ok: false, code: "unavailable", message: "No pudimos verificar el código ahora. Inténtalo de nuevo." };
  }

  // Código incorrecto: Cognito reabre el desafío con una sesión nueva (mismo código, un intento menos).
  if (!result.AuthenticationResult) {
    if (result.ChallengeName === "CUSTOM_CHALLENGE" && result.Session) {
      jar.set(
        CUSTOMER_OTP_COOKIE,
        seal({ email, session: result.Session, username: challenge.username }, OTP_TTL_SECONDS),
        { ...cookieBase, maxAge: OTP_TTL_SECONDS },
      );
      const record = await readOtpRecord(email);
      if (!record?.codeHash || (record.expiresAt ?? 0) <= Math.floor(Date.now() / 1000)) {
        jar.delete(CUSTOMER_OTP_COOKIE);
        return { ok: false, code: "expired", message: "Tu código venció. Pide uno nuevo para continuar." };
      }
      const left = Math.max(0, OTP_MAX_ATTEMPTS - (record.attempts ?? 0));
      return {
        ok: false,
        code: "invalid_code",
        attemptsLeft: left,
        message: left > 0 ? `Ese código no coincide. Te quedan ${left} ${left === 1 ? "intento" : "intentos"}.` : "Ese código no coincide.",
      };
    }
    return { ok: false, code: "expired", message: "Tu código venció. Pide uno nuevo para continuar." };
  }

  const { IdToken, RefreshToken } = result.AuthenticationResult;
  const session = await verifyIdToken(IdToken);
  if (!IdToken || !RefreshToken || !session || session.email !== email) {
    return { ok: false, code: "unavailable", message: "No pudimos iniciar tu sesión. Inténtalo de nuevo." };
  }

  const isNew = await registerLogin(session);
  await writeSessionCookies({ ...session, refreshToken: RefreshToken, idToken: IdToken });
  jar.delete(CUSTOMER_OTP_COOKIE);
  clearRateLimit(`otp:verify:email:${email}`);
  clearRateLimit(`otp:req:email:${email}`);
  return { ok: true, email, isNew };
}

/** Crea/actualiza la ficha del cliente y manda la bienvenida la primera vez. Devuelve true si es una cuenta nueva. */
async function registerLogin(session: CustomerSession): Promise<boolean> {
  const existing = await getCustomer(session.email);
  const isNew = !existing?.cognitoSub;
  await upsertCustomer({ email: session.email, cognitoSub: session.sub, lastLoginAt: new Date().toISOString() });
  if (isNew) {
    void sendMail("welcome", session.email, { name: existing?.firstName }).catch((error) =>
      console.error("[auth] correo de bienvenida falló:", errName(error)),
    );
  }
  return isNew;
}

/* ——— Sesión ——— */

async function writeSessionCookies(s: CustomerSession & { refreshToken: string; idToken: string }) {
  const jar = await cookies();
  jar.set(CUSTOMER_SESSION_COOKIE, seal({ sub: s.sub, email: s.email, rt: s.refreshToken }, CUSTOMER_SESSION_SECONDS), {
    ...cookieBase,
    maxAge: CUSTOMER_SESSION_SECONDS,
  });
  setIdCookie(jar, s.idToken);
}

function setIdCookie(jar: Awaited<ReturnType<typeof cookies>>, idToken: string) {
  const [, payload] = idToken.split(".");
  let exp = 0;
  try {
    exp = JSON.parse(Buffer.from(payload ?? "", "base64url").toString("utf8")).exp ?? 0;
  } catch {}
  const maxAge = Math.max(60, exp - Math.floor(Date.now() / 1000) - 30);
  jar.set(CUSTOMER_ID_COOKIE, idToken, { ...cookieBase, maxAge });
}

/** ID tokens renovados recientemente (evita repetir llamadas a Cognito desde RSC, donde no se pueden escribir cookies). */
const g = globalThis as unknown as { __csRefreshed?: Map<string, { session: CustomerSession; until: number }> };
const refreshed = (g.__csRefreshed ??= new Map());

/**
 * Sesión del comprador o null. Verifica el JWT; si venció usa el refresh token. En Server Components no se pueden
 * escribir cookies, así que el ID token renovado se guarda al llamar a /api/cuenta/sesion (el header lo hace al cargar).
 * Memoizada por petición. Llamar solo bajo <Suspense>, en Server Actions o route handlers.
 */
export const getCustomerSession = cache(async (): Promise<CustomerSession | null> => {
  if (isPostgres()) return postgresAuth.getCustomerSession();
  if (!isCustomerAuthConfigured()) return null;
  const jar = await cookies();
  // Verificar JWT y vigencias usa el reloj: con Cache Components hay que pasar antes por un acceso dinámico real.
  await connection();
  const direct = await verifyIdToken(jar.get(CUSTOMER_ID_COOKIE)?.value);
  if (direct) return direct;

  const sealed = unseal<{ sub: string; email: string; rt: string }>(jar.get(CUSTOMER_SESSION_COOKIE)?.value);
  if (!sealed?.rt) return null;
  const memoKey = createHash("sha256").update(sealed.rt).digest("hex").slice(0, 24);
  const memo = refreshed.get(memoKey);
  if (memo && memo.until > Date.now()) return memo.session;

  try {
    const out = await cognito().send(
      new InitiateAuthCommand({
        ClientId: serverEnv.cognito.customerClientId,
        AuthFlow: "REFRESH_TOKEN_AUTH",
        AuthParameters: { REFRESH_TOKEN: sealed.rt },
      }),
    );
    const idToken = out.AuthenticationResult?.IdToken;
    const session = await verifyIdToken(idToken);
    if (!idToken || !session) return null;
    try {
      setIdCookie(jar, idToken); // solo funciona en acciones / route handlers
    } catch {}
    if (refreshed.size > 500) refreshed.clear();
    refreshed.set(memoKey, { session, until: Date.now() + 5 * 60_000 });
    return session;
  } catch {
    return null; // refresh vencido, revocado o usuario eliminado
  }
});

/** Exige sesión; si no hay, lleva a ingresar y vuelve a `next`. */
export async function requireCustomer(next = "/cuenta"): Promise<CustomerSession> {
  const session = await getCustomerSession();
  if (!session) redirect(`/cuenta/ingresar?next=${encodeURIComponent(next)}`);
  return session;
}

/** Cierra la sesión: revoca el refresh token en Cognito y borra todas las cookies. */
export async function signOut(): Promise<void> {
  if (isPostgres()) return postgresAuth.signOut();
  const jar = await cookies();
  const sealed = unseal<{ rt: string }>(jar.get(CUSTOMER_SESSION_COOKIE)?.value);
  if (sealed?.rt && isCustomerAuthConfigured()) {
    try {
      await cognito().send(new RevokeTokenCommand({ ClientId: serverEnv.cognito.customerClientId, Token: sealed.rt }));
    } catch (error) {
      console.error("[auth] revocación falló:", errName(error));
    }
    refreshed.delete(createHash("sha256").update(sealed.rt).digest("hex").slice(0, 24));
  }
  for (const name of [CUSTOMER_SESSION_COOKIE, CUSTOMER_ID_COOKIE, CUSTOMER_OTP_COOKIE]) jar.delete(name);
}

/** Elimina el acceso de la cuenta: el usuario del pool o, con PostgreSQL, su código pendiente (la ficha y los pedidos se gestionan en la acción que llama a esto). */
export async function deleteCustomerLogin(email: string) {
  if (isPostgres()) return postgresAuth.deleteCustomerLogin(email);
  await cognito().send(new AdminDeleteUserCommand({ UserPoolId: serverEnv.cognito.customerPoolId, Username: email }));
  knownUsers.delete(email);
}
