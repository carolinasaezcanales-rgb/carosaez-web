/**
 * Analítica propia de visitas (solo servidor). PostgreSQL: `store.visits` (documento con `day` y `sk`); hosting antiguo:
 * tabla DynamoDB `carosaez-visits`: PK `day` (YYYYMMDD, hora de Santiago),
 * SK `sk` (`HHMMSS#rand`), GSI `byVisitor`, TTL `ttl` (120 días).
 * `aggregate`, `classifySource`, `parseUa` e `isBot` son puros (se prueban en scripts/verify-analytics.mts).
 */
import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import type { VisitEvent } from "@/server/types";

/** En Kilby la tienda corre sobre PostgreSQL (tabla `store.visits`, mismo documento); DynamoDB queda solo para el hosting antiguo. */
const onPostgres = () => Boolean(process.env.DATABASE_URL);
// Import diferido: las funciones puras de este módulo se prueban con node (scripts/verify-analytics.mts) sin servidor.
const pg = async () => (await import("@/server/postgres")).postgres();

export const VISIT_TTL_DAYS = 120;
export const TZ = "America/Santiago";

export type VisitRange = "24h" | "7d" | "30d";
export const VISIT_RANGES: { key: VisitRange; label: string; phrase: string; days: number }[] = [
  { key: "24h", label: "24 horas", phrase: "las últimas 24 horas", days: 1 },
  { key: "7d", label: "7 días", phrase: "los últimos 7 días", days: 7 },
  { key: "30d", label: "30 días", phrase: "los últimos 30 días", days: 30 },
];

/* ───────────────────────── Fechas (hora de Santiago) ───────────────────────── */

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function santiagoParts(d: Date) {
  const o: Record<string, string> = {};
  for (const p of partsFmt.formatToParts(d)) o[p.type] = p.value;
  return o;
}

/** `{ day: "YYYYMMDD", time: "HHMMSS" }` en hora de Santiago. */
export function visitStamp(d: Date): { day: string; time: string } {
  const p = santiagoParts(d);
  return { day: `${p.year}${p.month}${p.day}`, time: `${p.hour}${p.minute}${p.second}` };
}

/** Instante UTC de un evento (`day` + `sk` en hora de Santiago). */
export function visitDate(day: string, sk: string): Date {
  const y = +day.slice(0, 4);
  const mo = +day.slice(4, 6) - 1;
  const d = +day.slice(6, 8);
  const h = +sk.slice(0, 2) || 0;
  const mi = +sk.slice(2, 4) || 0;
  const s = +sk.slice(4, 6) || 0;
  const guess = Date.UTC(y, mo, d, h, mi, s);
  // Desfase de Santiago en ese instante (dos pasadas por el cambio de hora).
  let ts = guess;
  for (let i = 0; i < 2; i++) {
    const p = santiagoParts(new Date(ts));
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    ts = guess - (asUtc - ts);
  }
  return new Date(ts);
}

/** Lista de días YYYYMMDD (más antiguo primero) que cubren el rango terminando en `now`. */
export function rangeDays(range: VisitRange, now = new Date()): string[] {
  const n = range === "24h" ? 2 : range === "7d" ? 7 : 30;
  const out: string[] = [];
  const base = santiagoParts(now);
  const noon = Date.UTC(+base.year, +base.month - 1, +base.day, 12);
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(noon - i * 86_400_000);
    out.push(d.toISOString().slice(0, 10).replace(/-/g, ""));
  }
  return out;
}

/* ───────────────────────── Clasificadores ───────────────────────── */

const BOT_RE =
  /bot|crawl|spider|slurp|facebookexternalhit|facebot|whatsapp\/|telegram|preview|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|curl\/|wget|python-requests|python-urllib|go-http|java\/|okhttp|axios|node-fetch|undici|httpclient|libwww|scrapy|semrush|ahrefs|mj12|dotbot|bytespider|petalbot|yandex|baidu|duckduckbot|applebot|ia_archiver|amazon-cloudfront|elb-healthchecker|googleother|google-read-aloud|chrome-lighthouse|phantomjs|puppeteer|playwright|selenium/i;

export function isBot(ua: string | null | undefined): boolean {
  const s = (ua ?? "").trim();
  if (s.length < 10) return true;
  return BOT_RE.test(s);
}

export type ParsedUa = { device: VisitEvent["device"]; browser: string; os: string };

export function parseUa(ua: string | null | undefined): ParsedUa {
  const s = ua ?? "";
  if (isBot(s)) return { device: "bot", browser: "Bot", os: "Otro" };

  const os = /Windows/i.test(s)
    ? "Windows"
    : /iPhone|iPad|iPod/i.test(s)
      ? "iOS"
      : /Android/i.test(s)
        ? "Android"
        : /CrOS/i.test(s)
          ? "ChromeOS"
          : /Mac OS X|Macintosh/i.test(s)
            ? "macOS"
            : /Linux|X11/i.test(s)
              ? "Linux"
              : "Otro";

  const tablet = /iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(s);
  const mobile = /Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(s);
  const device: ParsedUa["device"] = tablet ? "tablet" : mobile ? "mobile" : "desktop";

  const browser = /Instagram/i.test(s)
    ? "Instagram (app)"
    : /FBAN|FBAV|FB_IAB/i.test(s)
      ? "Facebook (app)"
      : /musical_ly|BytedanceWebview|TikTok/i.test(s)
        ? "TikTok (app)"
        : /EdgA?\/|Edg\//i.test(s)
          ? "Edge"
          : /OPR\/|Opera/i.test(s)
            ? "Opera"
            : /SamsungBrowser/i.test(s)
              ? "Samsung Internet"
              : /Firefox\/|FxiOS/i.test(s)
                ? "Firefox"
                : /CriOS|Chrome\//i.test(s)
                  ? "Chrome"
                  : /Safari\//i.test(s)
                    ? "Safari"
                    : "Otro";

  return { device, browser, os };
}

export type Utm = { source?: string; medium?: string; campaign?: string };
export type SourceInfo = { source: string; medium: string; campaign?: string };

const SOCIAL = new Set(["Instagram", "Facebook", "TikTok", "Pinterest", "YouTube"]);

/** Nombre canónico de una fuente a partir de un host o de un `utm_source`. */
function canonicalSource(raw: string): string | null {
  const v = raw.toLowerCase().trim().replace(/^www\./, "");
  if (!v) return null;
  if (/instagram/.test(v) || v === "ig") return "Instagram";
  if (/facebook|(^|\.)fb\.(com|me)$|^fb$|^m\.me$/.test(v)) return "Facebook";
  if (/tiktok/.test(v)) return "TikTok";
  if (/(^|\.)google\.|^google$/.test(v)) return "Google";
  if (/(^|\.)bing\.|^bing$/.test(v)) return "Bing";
  if (/whatsapp|^wa$|^wa\.me$/.test(v)) return "WhatsApp";
  if (/pinterest|^pin\.it$/.test(v)) return "Pinterest";
  if (/youtube|^youtu\.be$/.test(v)) return "YouTube";
  return null;
}

const MEDIUM: Record<string, string> = {
  Instagram: "social",
  Facebook: "social",
  TikTok: "social",
  Pinterest: "social",
  YouTube: "social",
  Google: "organic",
  Bing: "organic",
  WhatsApp: "messaging",
};

/** UTM tiene prioridad; luego el host del referrer; si no hay nada, Directo. */
export function classifySource(referrerHost: string | null | undefined, utm?: Utm | null): SourceInfo {
  const us = utm?.source?.trim();
  if (us) {
    const canon = canonicalSource(us);
    const source = canon ?? us.slice(0, 40);
    const medium = (utm?.medium?.trim() || (canon ? MEDIUM[canon] : "") || "campaign").toLowerCase().slice(0, 40);
    const campaign = utm?.campaign?.trim().slice(0, 80) || undefined;
    return campaign ? { source, medium, campaign } : { source, medium };
  }
  const host = referrerHost?.trim().toLowerCase();
  if (!host) return { source: "Directo", medium: "none" };
  const canon = canonicalSource(host);
  if (canon) {
    // Google/Bing con medium de pago no se distingue sin UTM: se asume búsqueda orgánica.
    return { source: canon, medium: MEDIUM[canon] ?? (SOCIAL.has(canon) ? "social" : "referral") };
  }
  return { source: "Otros sitios", medium: "referral" };
}

/* ───────────────────────── Escritura y lectura ───────────────────────── */

export type NewVisit = Omit<VisitEvent, "day" | "sk" | "ttl"> & Partial<Pick<VisitEvent, "day" | "sk" | "ttl">>;

const rand = () => Math.random().toString(36).slice(2, 8);

export async function recordVisit(event: NewVisit, now = new Date()): Promise<VisitEvent> {
  const stamp = visitStamp(now);
  const full: VisitEvent = {
    ...event,
    day: event.day ?? stamp.day,
    sk: event.sk ?? `${stamp.time}#${rand()}`,
    ttl: event.ttl ?? Math.floor(now.getTime() / 1000) + VISIT_TTL_DAYS * 86_400,
  };
  if (onPostgres()) {
    const db = await pg();
    await db.query("INSERT INTO store.visits (document) VALUES ($1) ON CONFLICT DO NOTHING", [JSON.stringify(full)]);
    // Sin TTL en PostgreSQL: de vez en cuando se borran las visitas de más de VISIT_TTL_DAYS días.
    if (Math.random() < 0.002) {
      const cutoff = visitStamp(new Date(now.getTime() - VISIT_TTL_DAYS * 86_400_000)).day;
      await db.query("DELETE FROM store.visits WHERE day < $1", [cutoff]).catch(() => undefined);
    }
    return full;
  }
  await ddb().send(new PutCommand({ TableName: table("visits"), Item: full }));
  return full;
}

const MAX_PER_DAY = 10_000;
const MAX_TOTAL = 40_000;

export type VisitQuery = { events: VisitEvent[]; days: string[]; since: Date; truncated: boolean };

async function queryDay(day: string): Promise<{ items: VisitEvent[]; truncated: boolean }> {
  if (onPostgres()) {
    const out = await (await pg()).query<{ document: VisitEvent }>(
      "SELECT document FROM store.visits WHERE day = $1 ORDER BY sk LIMIT $2",
      [day, MAX_PER_DAY + 1],
    );
    const items = out.rows.map((r) => r.document);
    return { items: items.slice(0, MAX_PER_DAY), truncated: items.length > MAX_PER_DAY };
  }
  const items: VisitEvent[] = [];
  let key: Record<string, unknown> | undefined;
  do {
    const out = await ddb().send(
      new QueryCommand({
        TableName: table("visits"),
        KeyConditionExpression: "#d = :d",
        ExpressionAttributeNames: { "#d": "day" },
        ExpressionAttributeValues: { ":d": day },
        ExclusiveStartKey: key,
      }),
    );
    items.push(...((out.Items ?? []) as VisitEvent[]));
    key = out.LastEvaluatedKey;
  } while (key && items.length < MAX_PER_DAY);
  return { items, truncated: Boolean(key) };
}

/** Eventos del rango (consulta por día con paginación). 24 h = últimas 24 horas exactas. */
export async function queryVisits(range: VisitRange, now = new Date()): Promise<VisitQuery> {
  const days = rangeDays(range, now);
  const since = range === "24h" ? new Date(now.getTime() - 86_400_000) : visitDate(days[0], "000000");
  const results = await Promise.all(days.map(queryDay));
  let truncated = results.some((r) => r.truncated);
  let events = results.flatMap((r) => r.items).filter((e) => visitDate(e.day, e.sk) >= since);
  if (events.length > MAX_TOTAL) {
    events = events.sort((a, b) => (a.day + a.sk < b.day + b.sk ? 1 : -1)).slice(0, MAX_TOTAL);
    truncated = true;
  }
  return { events, days, since, truncated };
}

/* ───────────────────────── Agregación (pura) ───────────────────────── */

export type Row = { key: string; label: string; sub?: string; views: number; visitors: number; sessions: number };
export type DailyPoint = { day: string; views: number; visitors: number; sessions: number };
export type Aggregate = {
  totals: {
    views: number;
    visitors: number;
    sessions: number;
    /** Sesiones de una sola página / sesiones (0–1). */
    bounceRate: number;
    /** Sesiones desde móvil o tablet / sesiones (0–1). */
    mobileShare: number;
    pagesPerSession: number;
  };
  daily: DailyPoint[];
  /** Una fila por fuente; `sessions` = sesiones que nacieron en esa fuente. */
  sources: Row[];
  countries: Row[];
  regions: Row[];
  cities: Row[];
  devices: Row[];
  browsers: Row[];
  os: Row[];
  pages: Row[];
  recent: VisitEvent[];
};

const DEVICE_LABEL: Record<string, string> = { mobile: "Móvil", desktop: "Escritorio", tablet: "Tablet", bot: "Bot" };
export const deviceLabel = (d: string) => DEVICE_LABEL[d] ?? d;

type Acc = { views: number; visitors: Set<string>; sessions: Set<string>; label: string; sub?: string };

function bump(map: Map<string, Acc>, key: string, label: string, e: { visitorId: string; sessionId: string }, sub?: string) {
  let a = map.get(key);
  if (!a) map.set(key, (a = { views: 0, visitors: new Set(), sessions: new Set(), label, sub }));
  a.views++;
  a.visitors.add(e.visitorId);
  a.sessions.add(e.sessionId);
}

function rows(map: Map<string, Acc>, limit = 20): Row[] {
  return [...map.entries()]
    .map(([key, a]) => ({ key, label: a.label, ...(a.sub ? { sub: a.sub } : {}), views: a.views, visitors: a.visitors.size, sessions: a.sessions.size }))
    .sort((a, b) => b.visitors - a.visitors || b.views - a.views || a.label.localeCompare(b.label))
    .slice(0, limit);
}

let regionNames: Intl.DisplayNames | undefined;
/** `CL` → `Chile`; si no es un código ISO se devuelve tal cual. */
export function countryName(code: string | undefined): string {
  if (!code || code === "—") return "Sin datos";
  if (!/^[A-Za-z]{2}$/.test(code)) return code;
  try {
    regionNames ??= new Intl.DisplayNames(["es"], { type: "region" });
    return regionNames.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

export type AggregateOptions = { days?: string[]; limit?: number; recent?: number };

/** Normaliza el nombre de región que entrega CloudFront (inglés) a uno legible. */
export function regionLabel(region: string | undefined): string {
  if (!region) return "Sin región";
  if (/^santiago metropolitan$/i.test(region)) return "Región Metropolitana";
  return region;
}

export function aggregate(input: VisitEvent[], opts: AggregateOptions = {}): Aggregate {
  const limit = opts.limit ?? 20;
  const events = input.filter((e) => e.device !== "bot");
  const sorted = [...events].sort((a, b) => (a.day + a.sk < b.day + b.sk ? -1 : a.day + a.sk > b.day + b.sk ? 1 : 0));

  const visitors = new Set<string>();
  const sessions = new Map<string, { first: VisitEvent; views: number }>();
  const dailyMap = new Map<string, { views: number; visitors: Set<string>; sessions: Set<string> }>();
  for (const d of opts.days ?? []) dailyMap.set(d, { views: 0, visitors: new Set(), sessions: new Set() });

  const countries = new Map<string, Acc>();
  const regions = new Map<string, Acc>();
  const cities = new Map<string, Acc>();
  const devices = new Map<string, Acc>();
  const browsers = new Map<string, Acc>();
  const osMap = new Map<string, Acc>();
  const pages = new Map<string, Acc>();

  for (const e of sorted) {
    visitors.add(e.visitorId);
    const s = sessions.get(e.sessionId);
    if (s) {
      s.views++;
      // La fuente de la sesión es la de la vista que trajo la señal de entrada (referrer/UTM), no la navegación interna.
      if (s.first.medium === "interno" && e.medium !== "interno") s.first = e;
    } else sessions.set(e.sessionId, { first: e, views: 1 });

    let dm = dailyMap.get(e.day);
    if (!dm) dailyMap.set(e.day, (dm = { views: 0, visitors: new Set(), sessions: new Set() }));
    dm.views++;
    dm.visitors.add(e.visitorId);
    dm.sessions.add(e.sessionId);

    const country = e.country || "—";
    bump(countries, country, countryName(country), e);
    const region = e.region ? regionLabel(e.region) : "Sin región";
    bump(regions, `${region}|${country}`, region, e, countryName(country));
    const city = e.city || "Sin ciudad";
    bump(cities, `${city}|${e.region ?? ""}|${country}`, city, e, [e.region ? regionLabel(e.region) : "", country === "—" ? "" : countryName(country)].filter(Boolean).join(", ") || undefined);
    bump(devices, e.device, deviceLabel(e.device), e);
    const browser = e.browser || "Otro";
    bump(browsers, browser, browser, e);
    const os = e.os || "Otro";
    bump(osMap, os, os, e);
    bump(pages, e.path, e.path, e);
  }

  // Fuentes: por sesión, según su primera vista (la que trae el referrer/UTM).
  const sources = new Map<string, Acc>();
  let bounced = 0;
  let mobile = 0;
  for (const { first, views } of sessions.values()) {
    if (views === 1) bounced++;
    if (first.device === "mobile" || first.device === "tablet") mobile++;
    const label = first.source || "Directo";
    let a = sources.get(label);
    if (!a) sources.set(label, (a = { views: 0, visitors: new Set(), sessions: new Set(), label }));
    a.views += views;
    a.visitors.add(first.visitorId);
    a.sessions.add(first.sessionId);
  }

  const n = sessions.size;
  const daily = [...dailyMap.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, v]) => ({ day, views: v.views, visitors: v.visitors.size, sessions: v.sessions.size }));

  return {
    totals: {
      views: sorted.length,
      visitors: visitors.size,
      sessions: n,
      bounceRate: n ? bounced / n : 0,
      mobileShare: n ? mobile / n : 0,
      pagesPerSession: n ? sorted.length / n : 0,
    },
    daily,
    sources: rows(sources, limit),
    countries: rows(countries, limit),
    regions: rows(regions, limit),
    cities: rows(cities, limit),
    devices: rows(devices, limit),
    browsers: rows(browsers, limit),
    os: rows(osMap, limit),
    pages: rows(pages, limit),
    recent: sorted.slice(-(opts.recent ?? 50)).reverse(),
  };
}

/** Serie por hora para el rango de 24 h: 24 cubos terminando en la hora de `now` (hora de Santiago). */
export function hourlySeries(input: VisitEvent[], now: Date): DailyPoint[] {
  const HOUR = 3_600_000;
  const end = Math.floor(now.getTime() / HOUR) * HOUR;
  const buckets = Array.from({ length: 24 }, (_, i) => {
    const t = end - (23 - i) * HOUR;
    const p = santiagoParts(new Date(t));
    return { t, day: `${p.year}${p.month}${p.day}${p.hour}`, views: 0, visitors: new Set<string>(), sessions: new Set<string>() };
  });
  for (const e of input) {
    if (e.device === "bot") continue;
    const t = Math.floor(visitDate(e.day, e.sk).getTime() / HOUR) * HOUR;
    const b = buckets.find((x) => x.t === t);
    if (!b) continue;
    b.views++;
    b.visitors.add(e.visitorId);
    b.sessions.add(e.sessionId);
  }
  // `day` lleva YYYYMMDDHH; el cliente solo usa los dos últimos dígitos como etiqueta.
  return buckets.map((b) => ({ day: b.day, views: b.views, visitors: b.visitors.size, sessions: b.sessions.size }));
}
