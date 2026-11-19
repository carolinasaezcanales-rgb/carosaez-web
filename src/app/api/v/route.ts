/**
 * Colector de visitas (POST /api/v). El navegador envía un beacon (`text/plain` con JSON) en cada navegación.
 * Siempre responde 204: la analítica nunca debe afectar la experiencia ni revelar por qué se descartó un evento.
 */
import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { cleanIp, hashIp, maskIp } from "@/server/analytics/ip";
import { classifySource, isBot, parseUa, recordVisit, visitStamp } from "@/server/analytics/visits";
import { hit } from "@/server/auth/rate-limit";
import { serverEnv } from "@/server/env";

const VID = "cs_vid";
const SID = "cs_sid";
const REF = "cs_ref";

const str = (max: number) => z.string().trim().max(max).optional();
const Body = z.object({
  path: z.string().trim().min(1).max(300),
  referrer: str(500),
  utm_source: str(80),
  utm_medium: str(80),
  utm_campaign: str(120),
  lang: str(20),
  screen: str(20),
});

/** Rutas privadas o internas que nunca se miden. */
const IGNORED = ["/admin", "/api", "/vendedoras/panel", "/cuenta", "/checkout", "/_next", "/r"];
const isIgnored = (path: string) => IGNORED.some((p) => path === p || path.startsWith(`${p}/`));

const done = (res?: NextResponse) => res ?? new NextResponse(null, { status: 204 });
const newId = () => randomBytes(12).toString("base64url");
const validId = (v: string | undefined) => (v && /^[A-Za-z0-9_-]{8,40}$/.test(v) ? v : undefined);

function decodeHeader(v: string | null): string | undefined {
  if (!v) return undefined;
  try {
    return decodeURIComponent(v.replace(/\+/g, " ")).trim().slice(0, 80) || undefined;
  } catch {
    return v.trim().slice(0, 80) || undefined;
  }
}

function hostOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const h = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return h || undefined;
  } catch {
    return undefined;
  }
}

export async function POST(req: NextRequest) {
  try {
    const host = (req.headers.get("host") ?? "").split(":")[0].toLowerCase();
    const local = host === "localhost" || host === "127.0.0.1" || host.endsWith(".local");
    if (local && process.env.ANALYTICS_LOCAL !== "1") return done();

    const ua = req.headers.get("user-agent");
    if (isBot(ua)) return done();

    const ip = cleanIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip"));
    if (!hit(`visit:${ip || "?"}`, 120, 60_000).allowed) return done();

    let raw: unknown;
    try {
      raw = JSON.parse(await req.text());
    } catch {
      return done();
    }
    const parsed = Body.safeParse(raw);
    if (!parsed.success) return done();
    const body = parsed.data;

    // Solo la ruta, sin consulta ni fragmento.
    const path = body.path.split(/[?#]/)[0] || "/";
    if (!path.startsWith("/") || path.startsWith("//") || isIgnored(path)) return done();

    const now = new Date();
    const { day, time } = visitStamp(now);

    const existingVid = validId(req.cookies.get(VID)?.value);
    const existingSid = validId(req.cookies.get(SID)?.value);
    const visitorId = existingVid ?? newId();
    const sessionId = existingSid ?? newId();

    // Referrer solo cuenta si viene de otro sitio.
    let refHost = hostOf(body.referrer);
    const ownHost = host.replace(/^www\./, "");
    if (refHost && (refHost === ownHost || refHost === hostOf(serverEnv.appUrl))) refHost = undefined;
    const utm = { source: body.utm_source, medium: body.utm_medium, campaign: body.utm_campaign };
    const hasInbound = Boolean(utm.source || refHost);
    const src = classifySource(refHost, utm);
    // Navegación dentro de una sesión en curso sin señal de entrada: no es una fuente nueva.
    const medium = existingSid && !hasInbound ? "interno" : src.medium;

    const sellerSlug = (() => {
      const slug = req.cookies.get(REF)?.value?.split(".")[0];
      return slug && /^[a-z0-9-]{1,60}$/.test(slug) ? slug : undefined;
    })();

    const parsedUa = parseUa(ua);
    const country = decodeHeader(req.headers.get("cloudfront-viewer-country")) ?? decodeHeader(req.headers.get("cloudfront-viewer-country-name"));
    const region = decodeHeader(req.headers.get("cloudfront-viewer-country-region-name"));
    const city = decodeHeader(req.headers.get("cloudfront-viewer-city"));

    await recordVisit(
      {
        day,
        sk: `${time}#${randomBytes(3).toString("hex")}`,
        visitorId,
        sessionId,
        path,
        referrerHost: refHost,
        source: src.source,
        medium,
        campaign: src.campaign,
        ipHash: hashIp(ip, day),
        ipMasked: maskIp(ip),
        country,
        region,
        city,
        device: parsedUa.device,
        browser: parsedUa.browser,
        os: parsedUa.os,
        lang: body.lang?.slice(0, 20),
        sellerSlug,
      },
      now,
    );

    const res = done();
    const base = { httpOnly: true, sameSite: "lax" as const, secure: serverEnv.isProduction, path: "/" };
    res.cookies.set(VID, visitorId, { ...base, maxAge: 365 * 86_400 });
    res.cookies.set(SID, sessionId, { ...base, maxAge: 30 * 60 });
    return res;
  } catch (err) {
    console.error("[visitas] no se pudo registrar", err instanceof Error ? err.message : err);
    return done();
  }
}
