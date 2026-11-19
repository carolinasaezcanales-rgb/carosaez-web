/** Límite de intentos en memoria por clave (IP + acción). Suficiente para una instancia única. */
const buckets = new Map<string, number[]>();

export function hit(key: string, max: number, windowMs: number): { ok: true } | { ok: false; retryAfterSeconds: number } {
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((at) => now - at < windowMs);
  if (recent.length >= max) {
    buckets.set(key, recent);
    return { ok: false, retryAfterSeconds: Math.ceil((windowMs - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.every((at) => now - at >= windowMs)) buckets.delete(k);
  return { ok: true };
}

/** IP del cliente desde las cabeceras del proxy (CloudFront/ALB/nginx). */
export function clientIp(h: Headers): string {
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "unknown";
}
