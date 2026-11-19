/** Datos del panel «Carritos»: filas y métricas listas para pintar. Se llama solo desde páginas admin (ya dinámicas). */
import { resolveProductImage } from "@/lib/catalog-adapter";
import { cartStatus, summarizeCarts, type CartStats, type CartStatus } from "@/server/carts/rules";
import { serverEnv } from "@/server/env";
import { listCarts } from "@/server/repos/carts";

export type CartRow = {
  email: string;
  name: string;
  items: { name: string; option?: string; quantity: number; thumb?: string }[];
  itemCount: number;
  total: number;
  updatedAt: string;
  /** «hace 3 h», calculado en el servidor. */
  ago: string;
  reminders: string[];
  status: CartStatus;
  marketing: boolean;
};

/** Texto relativo corto en español: «hace 5 min», «hace 3 h», «hace 2 días». */
export function agoText(fromMs: number, nowMs: number): string {
  const diff = Math.max(0, nowMs - fromMs);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return `hace ${d} días`;
}

export async function loadCartsOverview(days = 30): Promise<{ stats: CartStats; rows: CartRow[] }> {
  const now = Date.now();
  const records = await listCarts();
  const stats = summarizeCarts(records.map((r) => ({ ...r.cart })), now, days);
  const mediaBase = serverEnv.media.baseUrl;
  const rows: CartRow[] = records
    .filter((r) => r.cart.items.length > 0)
    .map((r) => ({
      email: r.email,
      name: r.name,
      items: r.cart.items.map((i) => ({
        name: i.name,
        option: i.option,
        quantity: i.quantity,
        thumb: i.image ? (resolveProductImage(i.image, mediaBase)?.src ?? undefined) : undefined,
      })),
      itemCount: r.cart.items.reduce((n, i) => n + i.quantity, 0),
      total: r.cart.subtotal,
      updatedAt: r.cart.updatedAt,
      ago: agoText(Date.parse(r.cart.updatedAt), now),
      reminders: r.cart.remindersSentAt ?? [],
      status: cartStatus(r.cart, now),
      marketing: r.marketingOptIn,
    }));
  return { stats, rows };
}

/** Conteo y valor de los carritos abandonados (tarjeta del resumen). */
export async function abandonedGlance(days = 30): Promise<{ count: number; value: number }> {
  const { abandoned, abandonedValue } = summarizeCarts((await listCarts()).map((r) => ({ ...r.cart })), Date.now(), days);
  return { count: abandoned, value: abandonedValue };
}
