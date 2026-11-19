/** Defensas de los Route Handlers de envío: Origin y límite simple por IP (en memoria). */
import { serverEnv } from "@/server/env";

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "local").trim().slice(0, 64);
}

/**
 * El Origin de una petición mutante debe ser nuestro sitio. Sin cabecera Origin solo se acepta fuera de
 * producción (curl, pruebas); en producción los navegadores siempre la envían en POST.
 */
export function hasValidOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return !serverEnv.isProduction;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  const allowed = new Set<string>();
  try {
    allowed.add(new URL(serverEnv.appUrl).host);
  } catch {
    /* APP_URL inválida */
  }
  const requestHost = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (requestHost) allowed.add(requestHost);
  if (serverEnv.isProduction) allowed.add("carosaez.cl").add("www.carosaez.cl");
  return allowed.has(host);
}

const buckets = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowMs: number, now = Date.now()) {
  const recent = (buckets.get(key) ?? []).filter((at) => now - at < windowMs);
  if (recent.length >= max) {
    buckets.set(key, recent);
    return { ok: false as const, retryAfterSeconds: Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000)) };
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.every((at) => now - at >= windowMs)) buckets.delete(k);
  }
  return { ok: true as const };
}
