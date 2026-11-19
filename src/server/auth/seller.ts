/**
 * Cuentas de VENDEDORAS sin contraseña (user pool propio `carosaez-sellers`). Mismo patrón que `customer.ts`:
 *
 *  - Ingreso solo con OTP: correo -> código de 4 números (10 min, 5 intentos) -> sesión. El OTP lo genera y envía
 *    la Lambda de custom auth del pool de vendedoras (SELLER_OTP_LENGTH=4); aquí solo se orquesta Cognito.
 *  - Sesión: cookie sellada `cs_seller_session` (AES-256-GCM, guarda el refresh token) + `cs_seller_at` (ID token JWT).
 *    httpOnly, SameSite=Lax y Secure en producción. Los JWT se verifican con aws-jwt-verify.
 *  - Desarrollo local SIN Cognito (COGNITO_SELLER_* vacíos): OTP de desarrollo propio. El código de 4 números se
 *    escribe en la consola del servidor y viaja en `devCode` del resultado para mostrarlo en la UI de desarrollo.
 *    En producción este modo no existe: sin Cognito el servicio responde "no disponible". NUNCA se devuelve un
 *    código fuera del modo de desarrollo.
 *  - Nunca se registran códigos, tokens ni correos completos.
 *
 * Las Server Actions están en `seller-actions.ts`. Las funciones que leen cookies solo deben llamarse bajo
 * <Suspense> (Cache Components), en acciones o en route handlers.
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
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { cache } from "react";
import { cognito, ddb } from "@/server/aws";
import { serverEnv } from "@/server/env";
import { sendMail } from "@/server/mail";
import { getProgramSettings, getSellerByEmail, sellerLink, updateSeller } from "@/server/repos/sellers";
import type { Seller } from "@/server/types";
import {
  SELLER_ID_COOKIE,
  SELLER_OTP_COOKIE,
  SELLER_OTP_LENGTH,
  SELLER_OTP_MAX_ATTEMPTS,
  SELLER_OTP_RESEND_SECONDS,
  SELLER_OTP_TTL_SECONDS,
  SELLER_SESSION_COOKIE,
  SELLER_SESSION_SECONDS,
  clearRateLimit,
  cookieBase,
  normalizeEmail,
  rateLimit,
  seal,
  unseal,
} from "./seller-shared";
import type { SellerOtpRequestResult, SellerOtpVerifyResult } from "./seller-types";

export type SellerSession = { email: string; sub: string };

export const SELLER_LOGIN_PATH = "/vendedoras/ingresar";

/* ——— Modo de autenticación ——— */

/** Hay pool de Cognito de vendedoras configurado. */
export const isSellerCognitoConfigured = () => Boolean(serverEnv.cognito.sellerPoolId && serverEnv.cognito.sellerClientId);

/** Solo desarrollo local y sin Cognito: OTP propio con código visible en consola/UI. */
export const isSellerDevOtp = () => !isSellerCognitoConfigured() && !serverEnv.isProduction && process.env.NODE_ENV !== "production";

/** El ingreso de vendedoras puede funcionar (Cognito, o el OTP de desarrollo en local). */
export const isSellerAuthConfigured = () => isSellerCognitoConfigured() || isSellerDevOtp();

const errName = (error: unknown) => (error as { name?: string })?.name ?? "";

const UNAVAILABLE = "No pudimos enviar el código en este momento. Inténtalo de nuevo en unos minutos.";
const SENT = `Te enviamos un código de ${SELLER_OTP_LENGTH} números a tu correo`;
const EXPIRED = "Tu código ya venció. Pide uno nuevo para continuar.";
const codeRegex = new RegExp(`^\\d{${SELLER_OTP_LENGTH}}$`);

/* ——— JWT ——— */

let verifier: ReturnType<typeof makeVerifier> | undefined;
function makeVerifier() {
  return CognitoJwtVerifier.create({
    userPoolId: serverEnv.cognito.sellerPoolId,
    clientId: serverEnv.cognito.sellerClientId,
    tokenUse: "id",
  });
}

async function verifyIdToken(token: string | undefined): Promise<SellerSession | null> {
  if (!token || !isSellerCognitoConfigured()) return null;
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

/** IP del cliente (CloudFront/ALB agregan X-Forwarded-For); solo para limitar abusos. */
async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

const knownUsers = new Set<string>();
async function ensureUser(email: string) {
  if (knownUsers.has(email)) return;
  const UserPoolId = serverEnv.cognito.sellerPoolId;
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

async function setUnusablePassword(email: string) {
  const Password = `Aa1!${randomBytes(24).toString("base64url")}`;
  await cognito().send(
    new AdminSetUserPasswordCommand({ UserPoolId: serverEnv.cognito.sellerPoolId, Username: email, Password, Permanent: true }),
  );
}

async function readOtpRecord(email: string) {
  try {
    const out = await ddb().send(new GetCommand({ TableName: serverEnv.sellers.otpTable, Key: { email } }));
    return out.Item as { attempts?: number; expiresAt?: number; codeHash?: string } | undefined;
  } catch {
    return undefined;
  }
}

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const safeEqual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/* ——— 1) Solicitar OTP ——— */

/**
 * Envía el código de 4 números al correo de una vendedora YA registrada (activa o con registro en proceso).
 * Para una persona nueva, primero se crea la ficha `pending` con `registerSellerAction`, que llama a esta función.
 */
export async function requestSellerOtp(rawEmail: string): Promise<SellerOtpRequestResult> {
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false, code: "invalid_email", message: "Revisa tu correo, parece que le falta algo." };
  if (!isSellerAuthConfigured()) return { ok: false, code: "unavailable", message: UNAVAILABLE };

  const ip = await clientIp();
  const byEmail = rateLimit(`seller:otp:req:email:${email}`, 5, 15 * 60_000);
  const byIp = rateLimit(`seller:otp:req:ip:${ip}`, 12, 15 * 60_000);
  if (!byEmail.allowed || !byIp.allowed) {
    return {
      ok: false,
      code: "rate_limited",
      retryAfter: Math.max(byEmail.retryAfterSec, byIp.retryAfterSec),
      message: "Pediste varios códigos seguidos. Espera unos minutos y vuelve a intentar.",
    };
  }

  const seller = await getSellerByEmail(email);
  if (!seller) {
    return {
      ok: false,
      code: "not_found",
      message: "No encontramos una cuenta con ese correo. Revisa que esté bien escrito o escríbenos por WhatsApp y te ayudamos.",
    };
  }
  if (seller.status === "suspended") {
    return { ok: false, code: "suspended", message: "Tu cuenta está en pausa por ahora. Escríbenos por WhatsApp y la revisamos juntas." };
  }

  const jar = await cookies();

  /* Modo desarrollo: OTP propio, sin Cognito. */
  if (isSellerDevOtp()) {
    const code = String(randomInt(0, 10 ** SELLER_OTP_LENGTH)).padStart(SELLER_OTP_LENGTH, "0");
    const salt = randomBytes(8).toString("hex");
    jar.set(SELLER_OTP_COOKIE, seal({ email, dev: true, salt, h: sha(`${salt}:${code}`), attempts: 0 }, SELLER_OTP_TTL_SECONDS), {
      ...cookieBase,
      maxAge: SELLER_OTP_TTL_SECONDS,
    });
    console.info(`[dev-otp:vendedoras] ${email} -> ${code}`);
    void sendMail("seller_otp", email, { code, name: seller.name.split(" ")[0] }).catch(() => undefined);
    return { ok: true, resendIn: SELLER_OTP_RESEND_SECONDS, message: SENT, devCode: code };
  }

  try {
    await ensureUser(email);
    const out = await cognito().send(
      new InitiateAuthCommand({
        ClientId: serverEnv.cognito.sellerClientId,
        AuthFlow: "CUSTOM_AUTH",
        AuthParameters: { USERNAME: email },
      }),
    );
    const params = out.ChallengeParameters ?? {};
    if (out.ChallengeName !== "CUSTOM_CHALLENGE" || !out.Session || !params.USERNAME) throw new Error("respuesta inesperada");
    if (params.status === "throttled") {
      return { ok: false, code: "throttled", message: "Ya te enviamos varios códigos. Espera un rato y vuelve a intentar." };
    }
    if (params.status === "mail_error") return { ok: false, code: "unavailable", message: UNAVAILABLE };

    jar.set(SELLER_OTP_COOKIE, seal({ email, session: out.Session, username: params.USERNAME }, SELLER_OTP_TTL_SECONDS), {
      ...cookieBase,
      maxAge: SELLER_OTP_TTL_SECONDS,
    });
    if (!serverEnv.isProduction && process.env.NODE_ENV !== "production" && process.env.DEV_OTP_ECHO === "1") {
      const { devEchoSellerOtp } = await import("./seller-dev-otp");
      await devEchoSellerOtp(email, params.mid);
    }
    return { ok: true, resendIn: SELLER_OTP_RESEND_SECONDS, message: SENT };
  } catch (error) {
    console.error("[auth:vendedoras] requestSellerOtp falló:", errName(error) || (error as Error)?.message);
    return { ok: false, code: "unavailable", message: UNAVAILABLE };
  }
}

/* ——— 2) Verificar OTP ——— */

/**
 * Verifica el código. Si es correcto: abre sesión, registra el ingreso y, si la cuenta estaba `pending`
 * (registro en proceso), la deja `active` con `activatedAt` y envía el correo de bienvenida.
 */
export async function verifySellerOtp(rawEmail: string, rawCode: string): Promise<SellerOtpVerifyResult> {
  const email = normalizeEmail(rawEmail);
  const code = String(rawCode ?? "").replace(/\s+/g, "");
  if (!email || !codeRegex.test(code)) {
    return { ok: false, code: "invalid_format", message: `Escribe los ${SELLER_OTP_LENGTH} números del código que te llegó al correo.` };
  }
  if (!isSellerAuthConfigured()) return { ok: false, code: "unavailable", message: UNAVAILABLE };

  const ip = await clientIp();
  const byEmail = rateLimit(`seller:otp:verify:email:${email}`, 12, 10 * 60_000);
  const byIp = rateLimit(`seller:otp:verify:ip:${ip}`, 40, 10 * 60_000);
  if (!byEmail.allowed || !byIp.allowed) {
    return {
      ok: false,
      code: "rate_limited",
      retryAfter: Math.max(byEmail.retryAfterSec, byIp.retryAfterSec),
      message: "Intentaste muchas veces seguidas. Espera unos minutos y vuelve a intentar.",
    };
  }

  const seller = await getSellerByEmail(email);
  if (!seller) return { ok: false, code: "not_found", message: "No encontramos una cuenta con ese correo." };
  if (seller.status === "suspended") {
    return { ok: false, code: "suspended", message: "Tu cuenta está en pausa por ahora. Escríbenos por WhatsApp y la revisamos juntas." };
  }

  const jar = await cookies();
  const challenge = unseal<{ email: string; session?: string; username?: string; dev?: boolean; salt?: string; h?: string; attempts?: number }>(
    jar.get(SELLER_OTP_COOKIE)?.value,
  );
  if (!challenge || challenge.email !== email) return { ok: false, code: "expired", message: EXPIRED };

  let identity: { sub: string; refreshToken?: string; idToken?: string };

  if (challenge.dev) {
    if (!isSellerDevOtp()) return { ok: false, code: "expired", message: EXPIRED };
    const attempts = challenge.attempts ?? 0;
    if (attempts >= SELLER_OTP_MAX_ATTEMPTS) {
      jar.delete(SELLER_OTP_COOKIE);
      return { ok: false, code: "locked", message: "Superaste los intentos permitidos. Pide un código nuevo." };
    }
    if (!challenge.salt || !challenge.h || !safeEqual(sha(`${challenge.salt}:${code}`), challenge.h)) {
      const left = SELLER_OTP_MAX_ATTEMPTS - attempts - 1;
      jar.set(SELLER_OTP_COOKIE, seal({ email, dev: true, salt: challenge.salt, h: challenge.h, attempts: attempts + 1 }, SELLER_OTP_TTL_SECONDS), {
        ...cookieBase,
        maxAge: SELLER_OTP_TTL_SECONDS,
      });
      return { ok: false, code: "invalid_code", attemptsLeft: left, message: wrongCodeMessage(left) };
    }
    identity = { sub: `dev:${createHash("sha256").update(email).digest("hex").slice(0, 16)}` };
  } else {
    let result;
    try {
      result = await cognito().send(
        new RespondToAuthChallengeCommand({
          ClientId: serverEnv.cognito.sellerClientId,
          ChallengeName: "CUSTOM_CHALLENGE",
          Session: challenge.session,
          ChallengeResponses: { USERNAME: challenge.username ?? email, ANSWER: code },
        }),
      );
    } catch (error) {
      const name = errName(error);
      if (name === "NotAuthorizedException" || name === "CodeMismatchException" || name === "ExpiredCodeException") {
        jar.delete(SELLER_OTP_COOKIE);
        const record = await readOtpRecord(email);
        const now = Math.floor(Date.now() / 1000);
        if (record?.codeHash && (record.attempts ?? 0) >= SELLER_OTP_MAX_ATTEMPTS && (record.expiresAt ?? 0) > now) {
          return { ok: false, code: "locked", message: "Superaste los intentos permitidos. Pide un código nuevo." };
        }
        return { ok: false, code: "expired", message: EXPIRED };
      }
      console.error("[auth:vendedoras] verifySellerOtp falló:", name || (error as Error)?.message);
      return { ok: false, code: "unavailable", message: "No pudimos revisar el código ahora. Inténtalo de nuevo." };
    }

    if (!result.AuthenticationResult) {
      if (result.ChallengeName === "CUSTOM_CHALLENGE" && result.Session) {
        jar.set(SELLER_OTP_COOKIE, seal({ email, session: result.Session, username: challenge.username }, SELLER_OTP_TTL_SECONDS), {
          ...cookieBase,
          maxAge: SELLER_OTP_TTL_SECONDS,
        });
        const record = await readOtpRecord(email);
        if (!record?.codeHash || (record.expiresAt ?? 0) <= Math.floor(Date.now() / 1000)) {
          jar.delete(SELLER_OTP_COOKIE);
          return { ok: false, code: "expired", message: EXPIRED };
        }
        const left = Math.max(0, SELLER_OTP_MAX_ATTEMPTS - (record.attempts ?? 0));
        return { ok: false, code: "invalid_code", attemptsLeft: left, message: wrongCodeMessage(left) };
      }
      return { ok: false, code: "expired", message: EXPIRED };
    }

    const { IdToken, RefreshToken } = result.AuthenticationResult;
    const session = await verifyIdToken(IdToken);
    if (!IdToken || !RefreshToken || !session || session.email !== email) {
      return { ok: false, code: "unavailable", message: "No pudimos abrir tu sesión. Inténtalo de nuevo." };
    }
    identity = { sub: session.sub, refreshToken: RefreshToken, idToken: IdToken };
  }

  /* Código correcto: ficha, activación y cookies. */
  const now = new Date().toISOString();
  const activated = seller.status === "pending";
  const updated = await updateSeller(
    email,
    { cognitoSub: identity.sub, lastLoginAt: now, ...(activated ? { status: "active" as const, activatedAt: now } : {}) },
    "seller-auth",
  );
  await writeSessionCookies({ email, sub: identity.sub, refreshToken: identity.refreshToken, idToken: identity.idToken });
  jar.delete(SELLER_OTP_COOKIE);
  clearRateLimit(`seller:otp:verify:email:${email}`);
  clearRateLimit(`seller:otp:req:email:${email}`);

  if (activated) {
    const ratePercent = await getProgramSettings().then((s) => Math.round(s.rate * 1000) / 10, () => 5);
    void sendMail("seller_welcome", email, { name: updated.name.split(" ")[0], slug: updated.slug, link: sellerLink(updated.slug, "https://carosaez.cl"), ratePercent }).catch((error) =>
      console.error("[auth:vendedoras] correo de bienvenida falló:", errName(error)),
    );
  }
  return { ok: true, email, slug: updated.slug, name: updated.name, status: updated.status, activated };
}

function wrongCodeMessage(left: number) {
  return left > 0
    ? `Ese código no es el correcto. Te ${left === 1 ? "queda 1 intento" : `quedan ${left} intentos`}.`
    : "Ese código no es el correcto. Pide uno nuevo.";
}

/* ——— Sesión ——— */

async function writeSessionCookies(s: SellerSession & { refreshToken?: string; idToken?: string }) {
  const jar = await cookies();
  jar.set(SELLER_SESSION_COOKIE, seal({ sub: s.sub, email: s.email, ...(s.refreshToken ? { rt: s.refreshToken } : { dev: true }) }, SELLER_SESSION_SECONDS), {
    ...cookieBase,
    maxAge: SELLER_SESSION_SECONDS,
  });
  if (s.idToken) setIdCookie(jar, s.idToken);
}

function setIdCookie(jar: Awaited<ReturnType<typeof cookies>>, idToken: string) {
  const [, payload] = idToken.split(".");
  let exp = 0;
  try {
    exp = JSON.parse(Buffer.from(payload ?? "", "base64url").toString("utf8")).exp ?? 0;
  } catch {}
  const maxAge = Math.max(60, exp - Math.floor(Date.now() / 1000) - 30);
  jar.set(SELLER_ID_COOKIE, idToken, { ...cookieBase, maxAge });
}

const g = globalThis as unknown as { __csSellerRefreshed?: Map<string, { session: SellerSession; until: number }> };
const refreshed = (g.__csSellerRefreshed ??= new Map());

/**
 * Sesión de la vendedora o null (verifica el JWT; si venció usa el refresh token). Memoizada por petición.
 * Llamar solo bajo <Suspense>, en Server Actions o route handlers.
 */
export const getSellerSession = cache(async (): Promise<SellerSession | null> => {
  if (!isSellerAuthConfigured()) return null;
  const jar = await cookies();
  await connection();

  const sealed = unseal<{ sub: string; email: string; rt?: string; dev?: boolean }>(jar.get(SELLER_SESSION_COOKIE)?.value);

  if (!isSellerCognitoConfigured()) {
    // Modo desarrollo: la cookie sellada es la sesión.
    return sealed?.dev && isSellerDevOtp() && sealed.email ? { email: sealed.email, sub: sealed.sub } : null;
  }

  const direct = await verifyIdToken(jar.get(SELLER_ID_COOKIE)?.value);
  if (direct) return direct;

  if (!sealed?.rt) return null;
  const memoKey = createHash("sha256").update(sealed.rt).digest("hex").slice(0, 24);
  const memo = refreshed.get(memoKey);
  if (memo && memo.until > Date.now()) return memo.session;

  try {
    const out = await cognito().send(
      new InitiateAuthCommand({
        ClientId: serverEnv.cognito.sellerClientId,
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
    return null;
  }
});

/** La vendedora de la sesión (ficha completa) o null si no hay sesión, no existe o no está activa. */
export const getCurrentSeller = cache(async (): Promise<Seller | null> => {
  const session = await getSellerSession();
  if (!session) return null;
  const seller = await getSellerByEmail(session.email);
  return seller && seller.status === "active" ? seller : null;
});

/**
 * Exige una vendedora activa. Sin sesión (o cuenta pausada) lleva a /vendedoras/ingresar.
 * Devuelve la ficha completa. Usar en cada página y acción del portal.
 */
export async function requireSeller(): Promise<Seller> {
  const seller = await getCurrentSeller();
  if (!seller) redirect(SELLER_LOGIN_PATH);
  return seller;
}

/** Cierra la sesión: revoca el refresh token en Cognito y borra las cookies. */
export async function signOutSeller(): Promise<void> {
  const jar = await cookies();
  const sealed = unseal<{ rt?: string }>(jar.get(SELLER_SESSION_COOKIE)?.value);
  if (sealed?.rt && isSellerCognitoConfigured()) {
    try {
      await cognito().send(new RevokeTokenCommand({ ClientId: serverEnv.cognito.sellerClientId, Token: sealed.rt }));
    } catch (error) {
      console.error("[auth:vendedoras] revocación falló:", errName(error));
    }
    refreshed.delete(createHash("sha256").update(sealed.rt).digest("hex").slice(0, 24));
  }
  for (const name of [SELLER_SESSION_COOKIE, SELLER_ID_COOKIE, SELLER_OTP_COOKIE]) jar.delete(name);
}

/** Elimina al usuario del pool (para el admin, al borrar una vendedora). */
export async function deleteSellerCognitoUser(email: string) {
  if (!isSellerCognitoConfigured()) return;
  await cognito().send(new AdminDeleteUserCommand({ UserPoolId: serverEnv.cognito.sellerPoolId, Username: email }));
  knownUsers.delete(email);
}
