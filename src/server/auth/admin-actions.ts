"use server";

import {
  AssociateSoftwareTokenCommand,
  ChangePasswordCommand,
  ConfirmForgotPasswordCommand,
  ForgotPasswordCommand,
  InitiateAuthCommand,
  RespondToAuthChallengeCommand,
  RevokeTokenCommand,
  SetUserMFAPreferenceCommand,
  VerifySoftwareTokenCommand,
  type AuthenticationResultType,
  type ChallengeNameType,
} from "@aws-sdk/client-cognito-identity-provider";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auditLog } from "@/server/admin/audit";
import { cognito } from "@/server/aws";
import { serverEnv } from "@/server/env";
import {
  ADMIN_CHALLENGE_COOKIE,
  ADMIN_REFRESH_COOKIE,
  adminCookieOptions,
  clearAdminCookies,
  getAdminAccessToken,
  isAdminAuthConfigured,
  isAdminOtpMode,
  requireAdmin,
  setAdminCookies,
  verifyAdminToken,
} from "./admin";
import { requestAdminCode, signOutAdminOtp, verifyAdminCode } from "./admin-otp";
import type { AccountState, AuthState } from "./admin-types";
import { hit, reset } from "./rate-limit";

/* ——— utilidades ——— */

const NOT_CONFIGURED = "El acceso de administración aún no está configurado en este entorno.";
/** Con ingreso por código no hay contraseña ni autenticador que administrar. */
const OTP_ONLY = "Aquí se ingresa solo con un código por correo: no hay contraseña ni autenticador que configurar.";

function safeNext(value: FormDataEntryValue | null) {
  const v = typeof value === "string" ? value : "";
  return v.startsWith("/admin") && !v.startsWith("//") && !v.startsWith("/admin/login") ? v : "/admin";
}

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
}

function sign(payload: string) {
  return createHmac("sha256", serverEnv.sessionSecret || "dev-insecure").update(payload).digest("base64url");
}

type Challenge = { n: ChallengeNameType; s: string; u: string; e: string; x: number; next: string };

async function setChallenge(c: Omit<Challenge, "x">) {
  const body = Buffer.from(JSON.stringify({ ...c, x: Date.now() + 5 * 60_000 })).toString("base64url");
  (await cookies()).set(ADMIN_CHALLENGE_COOKIE, `${body}.${sign(body)}`, { ...adminCookieOptions, maxAge: 300 });
}

async function readChallenge(): Promise<Challenge | null> {
  const raw = (await cookies()).get(ADMIN_CHALLENGE_COOKIE)?.value;
  if (!raw) return null;
  const [body, sig] = raw.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const c = JSON.parse(Buffer.from(body, "base64url").toString()) as Challenge;
    return c.x > Date.now() ? c : null;
  } catch {
    return null;
  }
}

function errorName(error: unknown) {
  return typeof error === "object" && error !== null && "name" in error ? String((error as { name: unknown }).name) : "";
}

function friendly(error: unknown): string {
  switch (errorName(error)) {
    case "NotAuthorizedException":
    case "UserNotFoundException":
      return "Correo o contraseña incorrectos.";
    case "PasswordResetRequiredException":
      return "Debes restablecer tu contraseña. Usa «Olvidé mi contraseña».";
    case "UserNotConfirmedException":
      return "La cuenta aún no está confirmada.";
    case "CodeMismatchException":
    case "EnableSoftwareTokenMFAException":
      return "El código no es correcto. Revisa e intenta de nuevo.";
    case "ExpiredCodeException":
      return "El código venció. Solicita uno nuevo.";
    case "InvalidPasswordException":
      return "La contraseña no cumple los requisitos: usa al menos 10 caracteres con mayúsculas, minúsculas, números y símbolos.";
    case "LimitExceededException":
    case "TooManyRequestsException":
    case "TooManyFailedAttemptsException":
      return "Demasiados intentos. Espera unos minutos e intenta otra vez.";
    case "InvalidParameterException":
      return "Revisa los datos ingresados.";
    case "SoftwareTokenMFANotFoundException":
      return "No tienes un autenticador activo.";
    default:
      console.error("[admin-auth]", errorName(error), error instanceof Error ? error.message : "");
      return "No pudimos completar la acción. Intenta nuevamente.";
  }
}

/** Resuelve el resultado de InitiateAuth / RespondToAuthChallenge. Redirige si hay sesión. */
async function proceed(
  res: { AuthenticationResult?: AuthenticationResultType; ChallengeName?: ChallengeNameType; Session?: string; ChallengeParameters?: Record<string, string> },
  email: string,
  next: string,
): Promise<AuthState> {
  const auth = res.AuthenticationResult;
  if (auth?.IdToken && auth.AccessToken) {
    const session = await verifyAdminToken(auth.IdToken);
    if (!session) {
      return { step: "login", error: "Esta cuenta no tiene acceso a la administración." };
    }
    await setAdminCookies({
      idToken: auth.IdToken,
      accessToken: auth.AccessToken,
      refreshToken: auth.RefreshToken,
      expiresIn: auth.ExpiresIn ?? 3600,
    });
    (await cookies()).delete(ADMIN_CHALLENGE_COOKIE);
    reset(`login:${email}`);
    await auditLog(session.email, "login", "admin", session.email);
    redirect(next);
  }
  if (res.ChallengeName && res.Session) {
    const username = res.ChallengeParameters?.USER_ID_FOR_SRP ?? email;
    await setChallenge({ n: res.ChallengeName, s: res.Session, u: username, e: email, next });
    if (res.ChallengeName === "NEW_PASSWORD_REQUIRED") return { step: "new_password", email };
    if (res.ChallengeName === "SOFTWARE_TOKEN_MFA") return { step: "totp", email };
    return { step: "login", error: "Esta cuenta requiere un paso de verificación que aún no está disponible aquí." };
  }
  return { step: "login", error: "No pudimos iniciar sesión. Intenta nuevamente." };
}

/* ——— ingreso con código por correo (PostgreSQL / Kilby) ——— */

/** Pide el código. Responde igual para cualquier correo: no revela cuáles tienen acceso. */
export async function requestAdminOtp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!isAdminOtpMode()) return { step: "otp_email", email, error: NOT_CONFIGURED };
  const result = await requestAdminCode(email);
  if (!result.ok) return { step: "otp_email", email, error: result.error };
  return { step: "otp_code", email: result.email, info: formData.get("nav") === "resend" ? "Si el correo tiene acceso, enviamos un código nuevo. El anterior ya no sirve." : undefined };
}

/** Verifica el código y abre la sesión de 30 días. */
export async function verifyAdminOtp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!isAdminOtpMode()) return { step: "otp_email", email, error: NOT_CONFIGURED };
  const result = await verifyAdminCode(formData.get("code"));
  if (!result.ok) return { step: result.restart ? "otp_email" : "otp_code", email, error: result.error };
  redirect(safeNext(formData.get("next")));
}

/* ——— login ——— */

const loginSchema = z.object({ email: z.email().max(200), password: z.string().min(1).max(256) });

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (isAdminOtpMode()) return { step: "login", error: OTP_ONLY };
  if (!isAdminAuthConfigured()) return { step: "login", error: NOT_CONFIGURED };
  const parsed = loginSchema.safeParse({
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    password: formData.get("password"),
  });
  if (!parsed.success) return { step: "login", error: "Ingresa un correo y una contraseña válidos." };
  const { email, password } = parsed.data;

  const ip = await clientIp();
  const byEmail = hit(`login:${email}`, 5, 15 * 60_000);
  const byIp = hit(`login-ip:${ip}`, 30, 15 * 60_000);
  if (!byEmail.allowed || !byIp.allowed) {
    const mins = Math.ceil(Math.max(byEmail.retryAfterSec, byIp.retryAfterSec) / 60);
    return { step: "login", email, error: `Demasiados intentos. Vuelve a intentar en ${mins} min.` };
  }

  let res;
  try {
    res = await cognito().send(
      new InitiateAuthCommand({
        AuthFlow: "USER_PASSWORD_AUTH",
        ClientId: serverEnv.cognito.adminClientId,
        AuthParameters: { USERNAME: email, PASSWORD: password },
      }),
    );
  } catch (error) {
    await auditLog(email, "login_failed", "admin", email, { ip, reason: errorName(error) });
    return { step: "login", email, error: friendly(error) };
  }
  return proceed(res, email, safeNext(formData.get("next")));
}

const newPasswordSchema = z
  .object({ password: z.string().min(10, "Usa al menos 10 caracteres.").max(256), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Las contraseñas no coinciden.", path: ["confirm"] });

export async function respondNewPassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (isAdminOtpMode()) return { step: "login", error: OTP_ONLY };
  const challenge = await readChallenge();
  if (!challenge || challenge.n !== "NEW_PASSWORD_REQUIRED") {
    return { step: "login", error: "La sesión de acceso venció. Inicia sesión de nuevo." };
  }
  const parsed = newPasswordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { step: "new_password", email: challenge.e, error: parsed.error.issues[0]?.message };
  try {
    const res = await cognito().send(
      new RespondToAuthChallengeCommand({
        ClientId: serverEnv.cognito.adminClientId,
        ChallengeName: "NEW_PASSWORD_REQUIRED",
        Session: challenge.s,
        ChallengeResponses: { USERNAME: challenge.u, NEW_PASSWORD: parsed.data.password },
      }),
    );
    await auditLog(challenge.e, "password_set", "admin", challenge.e);
    return proceed(res, challenge.e, challenge.next);
  } catch (error) {
    if (errorName(error) === "NotAuthorizedException") {
      return { step: "login", error: "La sesión de acceso venció. Inicia sesión de nuevo." };
    }
    return { step: "new_password", email: challenge.e, error: friendly(error) };
  }
}

export async function verifyTotp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (isAdminOtpMode()) return { step: "login", error: OTP_ONLY };
  const challenge = await readChallenge();
  if (!challenge || challenge.n !== "SOFTWARE_TOKEN_MFA") {
    return { step: "login", error: "La sesión de acceso venció. Inicia sesión de nuevo." };
  }
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { step: "totp", email: challenge.e, error: "Ingresa el código de 6 dígitos." };
  const gate = hit(`totp:${challenge.e}`, 8, 15 * 60_000);
  if (!gate.allowed) return { step: "totp", email: challenge.e, error: "Demasiados intentos. Espera unos minutos." };
  try {
    const res = await cognito().send(
      new RespondToAuthChallengeCommand({
        ClientId: serverEnv.cognito.adminClientId,
        ChallengeName: "SOFTWARE_TOKEN_MFA",
        Session: challenge.s,
        ChallengeResponses: { USERNAME: challenge.u, SOFTWARE_TOKEN_MFA_CODE: code },
      }),
    );
    return proceed(res, challenge.e, challenge.next);
  } catch (error) {
    if (errorName(error) === "NotAuthorizedException") {
      return { step: "login", error: "La sesión de acceso venció. Inicia sesión de nuevo." };
    }
    return { step: "totp", email: challenge.e, error: friendly(error) };
  }
}

export async function signOut() {
  if (isAdminOtpMode()) {
    await signOutAdminOtp();
    redirect("/admin/login");
  }
  const jar = await cookies();
  const refresh = jar.get(ADMIN_REFRESH_COOKIE)?.value;
  const idToken = jar.get("cs_admin")?.value;
  const session = await verifyAdminToken(idToken);
  if (refresh && isAdminAuthConfigured()) {
    try {
      await cognito().send(new RevokeTokenCommand({ ClientId: serverEnv.cognito.adminClientId, Token: refresh }));
    } catch {
      /* ya revocado o sin permiso: se limpian las cookies igual */
    }
  }
  await clearAdminCookies();
  if (session) await auditLog(session.email, "logout", "admin", session.email);
  redirect("/admin/login");
}

/* ——— recuperar contraseña ——— */

export async function forgotPassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (isAdminOtpMode()) return { step: "login", error: OTP_ONLY };
  if (!isAdminAuthConfigured()) return { step: "forgot", error: NOT_CONFIGURED };
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!z.email().safeParse(email).success) return { step: "forgot", error: "Ingresa un correo válido." };
  const gate = hit(`forgot:${email}`, 3, 15 * 60_000);
  if (!gate.allowed) return { step: "forgot", email, error: "Ya enviamos un código. Espera unos minutos antes de pedir otro." };
  try {
    await cognito().send(new ForgotPasswordCommand({ ClientId: serverEnv.cognito.adminClientId, Username: email }));
  } catch (error) {
    // No revelar si el correo existe: mismos mensajes salvo límites de uso.
    if (["LimitExceededException", "TooManyRequestsException"].includes(errorName(error))) {
      return { step: "forgot", email, error: friendly(error) };
    }
  }
  return { step: "reset", email, info: "Si el correo corresponde a una cuenta, te enviamos un código de verificación." };
}

const resetSchema = z
  .object({
    email: z.email(),
    code: z.string().regex(/^\d{6}$/, "El código tiene 6 dígitos."),
    password: z.string().min(10, "Usa al menos 10 caracteres.").max(256),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Las contraseñas no coinciden.", path: ["confirm"] });

export async function confirmForgotPassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (isAdminOtpMode()) return { step: "login", error: OTP_ONLY };
  const raw = {
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    code: String(formData.get("code") ?? "").replace(/\s/g, ""),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  };
  const parsed = resetSchema.safeParse(raw);
  if (!parsed.success) return { step: "reset", email: raw.email, error: parsed.error.issues[0]?.message };
  const gate = hit(`reset:${raw.email}`, 6, 15 * 60_000);
  if (!gate.allowed) return { step: "reset", email: raw.email, error: "Demasiados intentos. Espera unos minutos." };
  try {
    await cognito().send(
      new ConfirmForgotPasswordCommand({
        ClientId: serverEnv.cognito.adminClientId,
        Username: parsed.data.email,
        ConfirmationCode: parsed.data.code,
        Password: parsed.data.password,
      }),
    );
  } catch (error) {
    return { step: "reset", email: raw.email, error: friendly(error) };
  }
  await auditLog(parsed.data.email, "password_reset", "admin", parsed.data.email);
  return { step: "login", email: raw.email, info: "Contraseña actualizada. Ya puedes iniciar sesión." };
}

/* ——— Mi cuenta ——— */

const changeSchema = z
  .object({
    current: z.string().min(1, "Ingresa tu contraseña actual."),
    password: z.string().min(10, "Usa al menos 10 caracteres.").max(256),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Las contraseñas no coinciden.", path: ["confirm"] });

export async function changePassword(_prev: AccountState, formData: FormData): Promise<AccountState> {
  if (isAdminOtpMode()) return { error: OTP_ONLY };
  const admin = await requireAdmin();
  const parsed = changeSchema.safeParse({
    current: formData.get("current"),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const gate = hit(`chpw:${admin.email}`, 6, 15 * 60_000);
  if (!gate.allowed) return { error: "Demasiados intentos. Espera unos minutos." };
  const accessToken = await getAdminAccessToken();
  if (!accessToken) return { error: "Tu sesión venció. Vuelve a iniciar sesión." };
  try {
    await cognito().send(
      new ChangePasswordCommand({
        AccessToken: accessToken,
        PreviousPassword: parsed.data.current,
        ProposedPassword: parsed.data.password,
      }),
    );
  } catch (error) {
    return { error: friendly(error) };
  }
  await auditLog(admin.email, "password_changed", "admin", admin.email);
  return { ok: true, message: "Contraseña actualizada." };
}

export async function startTotpSetup(): Promise<AccountState> {
  if (isAdminOtpMode()) return { error: OTP_ONLY };
  const admin = await requireAdmin();
  const accessToken = await getAdminAccessToken();
  if (!accessToken) return { error: "Tu sesión venció. Vuelve a iniciar sesión." };
  try {
    const res = await cognito().send(new AssociateSoftwareTokenCommand({ AccessToken: accessToken }));
    const secret = res.SecretCode;
    if (!secret) return { error: "No pudimos generar la clave. Intenta de nuevo." };
    const issuer = "Caro Sáez Admin";
    const uri = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(admin.email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&digits=6&period=30`;
    return { totp: { secret, uri } };
  } catch (error) {
    return { error: friendly(error) };
  }
}

export async function confirmTotpSetup(_prev: AccountState, formData: FormData): Promise<AccountState> {
  if (isAdminOtpMode()) return { error: OTP_ONLY };
  const admin = await requireAdmin();
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: "Ingresa el código de 6 dígitos." };
  const accessToken = await getAdminAccessToken();
  if (!accessToken) return { error: "Tu sesión venció. Vuelve a iniciar sesión." };
  try {
    const res = await cognito().send(
      new VerifySoftwareTokenCommand({ AccessToken: accessToken, UserCode: code, FriendlyDeviceName: "Autenticador" }),
    );
    if (res.Status !== "SUCCESS") return { error: "El código no es correcto. Revisa e intenta de nuevo." };
    await cognito().send(
      new SetUserMFAPreferenceCommand({
        AccessToken: accessToken,
        SoftwareTokenMfaSettings: { Enabled: true, PreferredMfa: true },
      }),
    );
  } catch (error) {
    return { error: friendly(error) };
  }
  await auditLog(admin.email, "totp_enabled", "admin", admin.email);
  return { ok: true, message: "Verificación en dos pasos activada." };
}

export async function disableTotp(): Promise<AccountState> {
  if (isAdminOtpMode()) return { error: OTP_ONLY };
  const admin = await requireAdmin();
  const accessToken = await getAdminAccessToken();
  if (!accessToken) return { error: "Tu sesión venció. Vuelve a iniciar sesión." };
  try {
    await cognito().send(
      new SetUserMFAPreferenceCommand({
        AccessToken: accessToken,
        SoftwareTokenMfaSettings: { Enabled: false, PreferredMfa: false },
      }),
    );
  } catch (error) {
    return { error: friendly(error) };
  }
  await auditLog(admin.email, "totp_disabled", "admin", admin.email);
  return { ok: true, message: "Verificación en dos pasos desactivada." };
}

