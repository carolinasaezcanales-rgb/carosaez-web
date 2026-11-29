/**
 * Sesión de administración. Este módulo es la puerta única para el resto del panel.
 *
 * Con `DATABASE_URL` (Kilby, PostgreSQL) el ingreso es SOLO con código por correo para los correos autorizados
 * (`admin-otp.ts` / `admin-session.ts`): la cookie `cs_admin` lleva un token firmado por la tienda, 30 días.
 *
 * Sin `DATABASE_URL` rige el camino original de AWS (Cognito user pool `carosaez-admin`, grupo `admin`):
 * cookies httpOnly `cs_admin` (idToken), `cs_admin_at`, `cs_admin_rt`; el proxy refresca los tokens vencidos y aquí
 * se verifica la firma (aws-jwt-verify) y la pertenencia al grupo.
 *
 * Las Server Actions de login viven en `admin-actions.ts` (un archivo "use server" solo puede exportar funciones async).
 */
import { CognitoJwtVerifier } from "aws-jwt-verify";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { cache } from "react";
import { serverEnv } from "@/server/env";
import { adminOtpSession, isAdminOtpConfigured } from "./admin-otp";
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_CHALLENGE_COOKIE,
  ADMIN_COOKIE,
  ADMIN_REFRESH_COOKIE,
  ADMIN_SESSION_SECONDS,
  type CognitoTokens,
} from "./admin-shared";

export { ADMIN_ACCESS_COOKIE, ADMIN_CHALLENGE_COOKIE, ADMIN_COOKIE, ADMIN_REFRESH_COOKIE };

export type AdminSession = { email: string; sub: string; name?: string; groups: string[] };

/** true con PostgreSQL (Kilby): el panel se abre con código por correo, sin Cognito. */
export const isAdminOtpMode = () => Boolean(process.env.DATABASE_URL);

export function isAdminAuthConfigured() {
  if (isAdminOtpMode()) return isAdminOtpConfigured();
  return Boolean(serverEnv.cognito.adminPoolId && serverEnv.cognito.adminClientId);
}

let verifier: ReturnType<typeof makeVerifier> | undefined;
function makeVerifier() {
  return CognitoJwtVerifier.create({
    userPoolId: serverEnv.cognito.adminPoolId,
    clientId: serverEnv.cognito.adminClientId,
    tokenUse: "id",
  });
}

/** Verifica un idToken y devuelve la sesión si pertenece al grupo `admin`. */
export async function verifyAdminToken(token: string | undefined): Promise<AdminSession | null> {
  if (!token || !isAdminAuthConfigured()) return null;
  try {
    verifier ??= makeVerifier();
    const p = await verifier.verify(token);
    const groups = (p["cognito:groups"] as string[] | undefined) ?? [];
    if (!groups.includes("admin")) return null;
    const email = String(p.email ?? p["cognito:username"] ?? "").toLowerCase();
    if (!email) return null;
    return { email, sub: String(p.sub), name: typeof p.name === "string" ? p.name : undefined, groups };
  } catch {
    return null;
  }
}

/** Sesión actual o null. Memoizada por petición. Llamar solo bajo <Suspense> o en acciones. */
export const getAdminSession = cache(async (): Promise<AdminSession | null> => {
  // La verificación del JWT compara con la hora actual: debe ocurrir en tiempo de petición (Cache Components).
  await connection();
  const jar = await cookies();
  if (isAdminOtpMode()) return adminOtpSession(jar.get(ADMIN_COOKIE)?.value);
  return verifyAdminToken(jar.get(ADMIN_COOKIE)?.value);
});

/** Exige sesión de administrador; si no hay, redirige al login. Úsalo en cada página y Server Action. */
export async function requireAdmin(): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  return session;
}

/** Token de acceso (para llamar a Cognito en nombre del usuario). */
export async function getAdminAccessToken() {
  const jar = await cookies();
  return jar.get(ADMIN_ACCESS_COOKIE)?.value;
}

const baseCookie = {
  httpOnly: true,
  secure: serverEnv.isProduction,
  sameSite: "lax" as const,
  path: "/",
};

/** Guarda los tokens de Cognito en cookies httpOnly (solo desde Server Actions / Route Handlers). */
export async function setAdminCookies(tokens: CognitoTokens) {
  const jar = await cookies();
  jar.set(ADMIN_COOKIE, tokens.idToken, { ...baseCookie, maxAge: ADMIN_SESSION_SECONDS });
  jar.set(ADMIN_ACCESS_COOKIE, tokens.accessToken, { ...baseCookie, maxAge: ADMIN_SESSION_SECONDS });
  if (tokens.refreshToken) {
    jar.set(ADMIN_REFRESH_COOKIE, tokens.refreshToken, { ...baseCookie, maxAge: ADMIN_SESSION_SECONDS });
  }
}

export async function clearAdminCookies() {
  const jar = await cookies();
  for (const name of [ADMIN_COOKIE, ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE, ADMIN_CHALLENGE_COOKIE]) {
    jar.delete(name);
  }
}

export const adminCookieOptions = baseCookie;

/** ¿El administrador tiene TOTP activo? (consulta Cognito con el token de acceso). */
export async function getAdminMfaEnabled(): Promise<boolean> {
  if (isAdminOtpMode()) return false;
  const accessToken = await getAdminAccessToken();
  if (!accessToken) return false;
  try {
    const { GetUserCommand } = await import("@aws-sdk/client-cognito-identity-provider");
    const { cognito } = await import("@/server/aws");
    const res = await cognito().send(new GetUserCommand({ AccessToken: accessToken }));
    return (res.UserMFASettingList ?? []).includes("SOFTWARE_TOKEN_MFA");
  } catch {
    return false;
  }
}
