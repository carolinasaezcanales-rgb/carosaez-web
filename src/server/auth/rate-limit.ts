/** Límite de intentos en memoria (por proceso). Suficiente para una sola instancia. */
type Bucket = { count: number; resetAt: number };
const g = globalThis as unknown as { __csRate?: Map<string, Bucket> };
const buckets = (g.__csRate ??= new Map<string, Bucket>());

export function hit(key: string, limit: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  b.count += 1;
  if (b.count > limit) return { allowed: false, retryAfterSec: Math.ceil((b.resetAt - now) / 1000) };
  return { allowed: true, retryAfterSec: 0 };
}

export function reset(key: string) {
  buckets.delete(key);
}
