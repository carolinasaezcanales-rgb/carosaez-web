/**
 * Límite de intentos en memoria por clave (IP). Suficiente para una instancia única;
 * si se escala a varias, mover a DynamoDB con TTL.
 */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowMs: number, now = Date.now()) {
  const recent = (buckets.get(key) ?? []).filter((at) => now - at < windowMs);
  if (recent.length >= max) {
    buckets.set(key, recent);
    return { ok: false as const, retryAfterSeconds: Math.ceil((windowMs - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.every((at) => now - at >= windowMs)) buckets.delete(k);
  }
  return { ok: true as const };
}
