/**
 * Enlace personal de una vendedora: GET /r/<slug>[?p=<producto>].
 * Registra el clic, fija la cookie `cs_ref` (`<slug>.<visitorId>`, httpOnly, Lax) y redirige 302 a la portada o a
 * `/joyas/<producto>`. Si la vendedora no existe o está suspendida el destino es el mismo y simplemente no se fija
 * la cookie: nunca se revela si un enlace existe. Los demás parámetros de la URL se ignoran.
 */
import { NextResponse, type NextRequest } from "next/server";
import { hit } from "@/server/auth/rate-limit";
import { serverEnv } from "@/server/env";
import { REF_COOKIE, VISITOR_COOKIE, clickDestination, recordClick, validVisitorId } from "@/server/sellers/attribution";

const YEAR = 365 * 86_400;

function redirect(to: string) {
  // Location relativo: funciona detrás de CloudFront sin depender del host que ve el origen.
  return new NextResponse(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store" } });
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const product = req.nextUrl.searchParams.get("p");
  const fallback = clickDestination(product);
  try {
    const { slug } = await ctx.params;
    const ip = (req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip") ?? "").split(",")[0].trim();
    // Tope por IP para que nadie llene la tabla de clics (la redirección sigue funcionando).
    if (!hit(`sellerclick:${ip || "?"}`, 60, 60_000).allowed) return redirect(fallback);

    const existingVisitor = validVisitorId(req.cookies.get(VISITOR_COOKIE)?.value);
    const result = await recordClick({
      slug: decodeURIComponent(slug).toLowerCase(),
      ip,
      ua: req.headers.get("user-agent") ?? "",
      headers: req.headers,
      productSlug: product,
      referer: req.headers.get("referer"),
      visitorId: existingVisitor,
    });

    const res = redirect(result.redirectTo);
    if (result.cookieValue) {
      const base = { httpOnly: true, sameSite: "lax" as const, secure: serverEnv.isProduction, path: "/" };
      res.cookies.set(REF_COOKIE, result.cookieValue, { ...base, maxAge: result.cookieDays * 86_400 });
      if (!existingVisitor) res.cookies.set(VISITOR_COOKIE, result.visitorId, { ...base, maxAge: YEAR });
    }
    return res;
  } catch (error) {
    console.error("[sellers] /r falló:", error instanceof Error ? error.message : error);
    return redirect(fallback);
  }
}
