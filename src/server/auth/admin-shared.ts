/**
 * Piezas de la sesión de administración que no dependen de `next/headers`
 * (las usa también `src/proxy.ts`). Sin secretos ni estado.
 */
export const ADMIN_COOKIE = "cs_admin"; // idToken (JWT)
export const ADMIN_ACCESS_COOKIE = "cs_admin_at"; // accessToken (cambiar contraseña, TOTP)
export const ADMIN_REFRESH_COOKIE = "cs_admin_rt"; // refreshToken
export const ADMIN_CHALLENGE_COOKIE = "cs_admin_ch"; // desafío de login en curso (firmado, 5 min)

/** Duración máxima de una sesión sin volver a iniciar: 7 días. */
export const ADMIN_SESSION_SECONDS = 60 * 60 * 24 * 7;

/** Lee `exp` (segundos) de un JWT sin verificarlo. Solo para decidir si hay que refrescar. */
export function jwtExp(token: string | undefined): number | null {
  if (!token) return null;
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    const exp = JSON.parse(json).exp;
    return typeof exp === "number" ? exp : null;
  } catch {
    return null;
  }
}

export type CognitoTokens = { idToken: string; accessToken: string; refreshToken?: string; expiresIn: number };

/** Refresca la sesión con REFRESH_TOKEN_AUTH vía HTTPS directo (sin SDK, apto para el proxy). */
export async function refreshAdminTokens(
  refreshToken: string,
  opts: { region: string; clientId: string },
): Promise<CognitoTokens | null> {
  try {
    const res = await fetch(`https://cognito-idp.${opts.region}.amazonaws.com/`, {
      method: "POST",
      headers: {
        "content-type": "application/x-amz-json-1.1",
        "x-amz-target": "AWSCognitoIdentityProviderService.InitiateAuth",
      },
      body: JSON.stringify({
        AuthFlow: "REFRESH_TOKEN_AUTH",
        ClientId: opts.clientId,
        AuthParameters: { REFRESH_TOKEN: refreshToken },
      }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      AuthenticationResult?: { IdToken?: string; AccessToken?: string; RefreshToken?: string; ExpiresIn?: number };
    };
    const r = data.AuthenticationResult;
    if (!r?.IdToken || !r.AccessToken) return null;
    return {
      idToken: r.IdToken,
      accessToken: r.AccessToken,
      refreshToken: r.RefreshToken,
      expiresIn: r.ExpiresIn ?? 3600,
    };
  } catch {
    return null;
  }
}
