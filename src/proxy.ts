import { NextResponse, type NextRequest } from "next/server";
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_COOKIE,
  ADMIN_REFRESH_COOKIE,
  ADMIN_SESSION_SECONDS,
  jwtExp,
  refreshAdminTokens,
} from "@/server/auth/admin-shared";

/**
 * Proxy del administrador (ADMIN-A): comprobación optimista de sesión y refresco de tokens.
 * La verificación real (firma + grupo) ocurre en `requireAdmin()` dentro de cada página y acción.
 * Si añades otra responsabilidad aquí, mantén el `matcher` acotado.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const isLogin = pathname === "/admin/login";

  let idToken = request.cookies.get(ADMIN_COOKIE)?.value;
  const refresh = request.cookies.get(ADMIN_REFRESH_COOKIE)?.value;
  let refreshed: Awaited<ReturnType<typeof refreshAdminTokens>> = null;

  const exp = jwtExp(idToken);
  const needsRefresh = !exp || exp * 1000 < Date.now() + 60_000;
  if (needsRefresh && refresh && process.env.COGNITO_ADMIN_CLIENT_ID) {
    refreshed = await refreshAdminTokens(refresh, {
      region: process.env.AWS_REGION ?? "us-east-1",
      clientId: process.env.COGNITO_ADMIN_CLIENT_ID,
    });
    if (refreshed) {
      idToken = refreshed.idToken;
      request.cookies.set(ADMIN_COOKIE, refreshed.idToken);
      request.cookies.set(ADMIN_ACCESS_COOKIE, refreshed.accessToken);
    }
  }

  const valid = Boolean(idToken) && (jwtExp(idToken) ?? 0) * 1000 > Date.now();

  if (!valid && !isLogin && !isApi) {
    const url = new URL("/admin/login", request.url);
    if (pathname !== "/admin") url.searchParams.set("next", pathname + search);
    const res = NextResponse.redirect(url);
    if (!valid && idToken) res.cookies.delete(ADMIN_COOKIE);
    return res;
  }

  const response = NextResponse.next({ request: { headers: request.headers } });
  if (refreshed) {
    const opts = {
      httpOnly: true,
      secure: process.env.APP_ENV === "production",
      sameSite: "lax" as const,
      path: "/",
      maxAge: ADMIN_SESSION_SECONDS,
    };
    response.cookies.set(ADMIN_COOKIE, refreshed.idToken, opts);
    response.cookies.set(ADMIN_ACCESS_COOKIE, refreshed.accessToken, opts);
  }
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*", "/api/envio/etiqueta", "/api/envio/estado"],
};
