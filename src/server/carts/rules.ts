/**
 * Reglas PURAS de carritos abandonados (sin red ni base de datos): definición de «abandonado», horario nocturno,
 * cuándo toca el recordatorio 1 o 2 y resumen de métricas. Todas reciben `nowMs` para poder probarse.
 */
import type { CartSnapshot } from "../types";

export const ABANDON_AFTER_MINUTES = 60;
/** Máximo de recordatorios por carrito. */
export const MAX_REMINDERS = 2;
/** Horas desde el último cambio de la bolsa en que toca cada recordatorio. */
export const REMINDER_AFTER_HOURS = [2, 48] as const;
/** Mínimo entre el recordatorio 1 y el 2 (por si el 1 salió tarde). */
export const REMINDER_MIN_GAP_HOURS = 12;
/** Pasado este plazo desde el último cambio ya no se insiste. */
export const REMINDER_MAX_AGE_DAYS = 7;
/** No se envía entre las 22:00 y las 08:00 (hora de Santiago). */
export const QUIET_FROM_HOUR = 22;
export const QUIET_UNTIL_HOUR = 8;
export const CART_TZ = "America/Santiago";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export type CartStatus = "active" | "abandoned" | "reminded1" | "reminded2" | "recovered";

export const cartStatusLabel: Record<CartStatus, string> = {
  active: "Activo",
  abandoned: "Abandonado",
  reminded1: "Recordado 1",
  reminded2: "Recordado 2",
  recovered: "Recuperado",
};

type CartLike = Pick<CartSnapshot, "items" | "updatedAt" | "remindersSentAt" | "recoveredAt">;

const ms = (iso?: string) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? null : t;
};

/** Abandonado = tiene ítems, su último cambio es más viejo que `minAgeMinutes` (60 por defecto) y no está recuperado. */
export function isAbandoned(cart: CartLike | undefined | null, nowMs: number, minAgeMinutes = ABANDON_AFTER_MINUTES): boolean {
  if (!cart || cart.items.length === 0 || cart.recoveredAt) return false;
  const updated = ms(cart.updatedAt);
  if (updated === null) return false;
  return nowMs - updated > minAgeMinutes * MIN;
}

/** Hora (0-23) en Santiago para un instante dado. */
export function santiagoHour(nowMs: number): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: CART_TZ, hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(nowMs));
  return Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
}

/** `true` entre las 22:00 y las 08:00 de Santiago: no se envían correos de marketing. */
export function isQuietHours(nowMs: number): boolean {
  const h = santiagoHour(nowMs);
  return h >= QUIET_FROM_HOUR || h < QUIET_UNTIL_HOUR;
}

/**
 * Recordatorio que toca ahora (1 o 2) o `null`. No mira el horario nocturno (eso lo decide quien envía con `isQuietHours`).
 *  - 1: pasaron 2 h desde el último cambio y no se ha enviado ninguno.
 *  - 2: pasaron 48 h, ya se envió el 1 y fue hace al menos 12 h.
 * Nunca para carritos vacíos, recuperados, con 2 recordatorios o sin cambios hace más de 7 días.
 */
export function dueReminder(cart: CartLike | undefined | null, nowMs: number): 1 | 2 | null {
  if (!cart || cart.items.length === 0 || cart.recoveredAt) return null;
  const sent = cart.remindersSentAt ?? [];
  if (sent.length >= MAX_REMINDERS) return null;
  const updated = ms(cart.updatedAt);
  if (updated === null) return null;
  const age = nowMs - updated;
  if (age > REMINDER_MAX_AGE_DAYS * DAY) return null;
  if (sent.length === 0) return age >= REMINDER_AFTER_HOURS[0] * HOUR ? 1 : null;
  const last = ms(sent[sent.length - 1]);
  if (last === null) return null;
  return age >= REMINDER_AFTER_HOURS[1] * HOUR && nowMs - last >= REMINDER_MIN_GAP_HOURS * HOUR ? 2 : null;
}

export function cartStatus(cart: CartLike, nowMs: number): CartStatus {
  if (cart.recoveredAt) return "recovered";
  if (!isAbandoned(cart, nowMs)) return "active";
  const n = cart.remindersSentAt?.length ?? 0;
  return n >= 2 ? "reminded2" : n === 1 ? "reminded1" : "abandoned";
}

/** Clave del contenido de la bolsa (slug, opción y cantidad): si no cambia, no se reinicia el reloj ni los recordatorios. */
export function itemsKey(items: { slug: string; option?: string; quantity: number }[]): string {
  return items
    .map((i) => `${i.slug}::${i.option ?? ""}::${i.quantity}`)
    .sort()
    .join("|");
}

export type CartStats = {
  days: number;
  /** Con ítems y movimiento en las últimas 60 min (o sin cumplir aún la hora de abandono). */
  active: number;
  /** Abandonados (incluye los ya recordados) con último cambio dentro de la ventana. */
  abandoned: number;
  abandonedValue: number;
  /** Recordatorios enviados (cada correo cuenta) en carritos de la ventana. */
  remindersSent: number;
  /** Carritos que recibieron al menos un recordatorio. */
  reminded: number;
  /** Carritos pagados después de recibir un recordatorio. */
  recovered: number;
  recoveredValue: number;
  /** recuperados / carritos recordados, en % (0 si no hay recordados). */
  recoveryRate: number;
};

/** Métricas de una lista de carritos. La ventana toma el último movimiento (cambio o recuperación). */
export function summarizeCarts(carts: (CartLike & { subtotal: number })[], nowMs: number, days = 30): CartStats {
  const cutoff = nowMs - days * DAY;
  const stats: CartStats = { days, active: 0, abandoned: 0, abandonedValue: 0, remindersSent: 0, reminded: 0, recovered: 0, recoveredValue: 0, recoveryRate: 0 };
  for (const cart of carts) {
    if (cart.items.length === 0) continue;
    const touched = Math.max(ms(cart.updatedAt) ?? 0, ms(cart.recoveredAt) ?? 0);
    if (touched < cutoff) continue;
    const reminders = cart.remindersSentAt?.length ?? 0;
    stats.remindersSent += reminders;
    if (reminders > 0) stats.reminded++;
    if (cart.recoveredAt) {
      const first = ms(cart.remindersSentAt?.[0]);
      const at = ms(cart.recoveredAt);
      if (first !== null && at !== null && at >= first) {
        stats.recovered++;
        stats.recoveredValue += cart.subtotal;
      }
      continue;
    }
    if (isAbandoned(cart, nowMs)) {
      stats.abandoned++;
      stats.abandonedValue += cart.subtotal;
    } else {
      stats.active++;
    }
  }
  stats.recoveryRate = stats.reminded > 0 ? Math.round((stats.recovered / stats.reminded) * 1000) / 10 : 0;
  return stats;
}
