/**
 * Reglas de dominio puras (sin AWS, sin Next): máquina de estados de pedidos, números de pedido,
 * agrupación de stock, evaluación de descuentos y estadísticas. Son testeables con `node` solo.
 */
import type { DiscountCode, Order, OrderLine, OrderStatus, StoredProduct } from "../types";

/* ——— Estados de pedido ——— */

export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ["paid", "payment_failed", "cancelled"],
  payment_failed: [],
  paid: ["preparing", "shipped", "cancelled", "refunded"],
  preparing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: ["refunded"],
  cancelled: [],
  refunded: [],
};

export const ORDER_STATUSES = Object.keys(ORDER_TRANSITIONS) as OrderStatus[];

export function canTransition(from: OrderStatus, to: OrderStatus) {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Estados en los que el pedido ya cuenta como venta cobrada (y no devuelta). */
export const REVENUE_STATUSES: readonly OrderStatus[] = ["paid", "preparing", "shipped", "delivered"];
/** Pagado o posterior en el flujo (incluye reembolsado). */
export const PAID_OR_LATER: readonly OrderStatus[] = [...REVENUE_STATUSES, "refunded"];

export const isRevenueStatus = (status: OrderStatus) => REVENUE_STATUSES.includes(status);
export const isPaidOrLater = (status: OrderStatus) => PAID_OR_LATER.includes(status);

/** Al pasar a estos estados el stock reservado vuelve a las existencias. */
export const releasesStock = (to: OrderStatus) => to === "cancelled" || to === "payment_failed";

/* ——— Número de pedido ——— */

/** Alfabeto de 32 símbolos sin I, L, O, U (no se confunden con 1 y 0). */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const SPACE = 2 ** 30; // 6 símbolos × 5 bits
const MULTIPLIER = 5_000_011; // impar y < 2^23 => biyección módulo 2^30 sin desbordar enteros seguros
const OFFSET = 49_876_421;

/**
 * `CS-` + 6 caracteres derivados del contador. La permutación es biyectiva (nunca colisiona) pero
 * evita que los números sean secuenciales y adivinables.
 */
export function orderNumberFromCounter(counter: number) {
  if (!Number.isInteger(counter) || counter < 1) throw new Error("Contador de pedidos inválido");
  let value = ((counter % SPACE) * MULTIPLIER + OFFSET) % SPACE;
  let out = "";
  for (let i = 0; i < 6; i++) {
    out = ALPHABET[value % 32] + out;
    value = Math.floor(value / 32);
  }
  return `CS-${out}`;
}

export const ORDER_NUMBER_PATTERN = /^CS-[0-9A-HJKMNP-TV-Z]{6}$/;

export function normalizeOrderNumber(input: string) {
  return input.trim().toUpperCase();
}

/* ——— Stock ——— */

export const NO_OPTION = "_";
export const stockKey = (option?: string) => option?.trim() || NO_OPTION;

/** Agrupa líneas por producto: { slug: { opción|"_": cantidad } }. */
export function groupStock(lines: Pick<OrderLine, "slug" | "option" | "quantity">[]) {
  const grouped = new Map<string, Map<string, number>>();
  for (const line of lines) {
    const options = grouped.get(line.slug) ?? new Map<string, number>();
    const key = stockKey(line.option);
    options.set(key, (options.get(key) ?? 0) + line.quantity);
    grouped.set(line.slug, options);
  }
  return grouped;
}

export const totalStock = (product: Pick<StoredProduct, "stockByOption">) =>
  Object.values(product.stockByOption ?? {}).reduce((sum, n) => sum + Math.max(0, n), 0);

/* ——— Descuentos ——— */

export type DiscountVerdict =
  | { ok: true; discount: DiscountCode; amount: number; percent?: number }
  | { ok: false; reason: "not_found" | "inactive" | "not_started" | "expired" | "exhausted" | "min_subtotal"; message: string };

export function evaluateDiscount(
  discount: DiscountCode | null | undefined,
  subtotal: number,
  now: Date = new Date(),
): DiscountVerdict {
  if (!discount) return { ok: false, reason: "not_found", message: "Este código no es válido." };
  if (!discount.active) return { ok: false, reason: "inactive", message: "Este código no está activo." };
  if (discount.startsAt && now < new Date(discount.startsAt)) {
    return { ok: false, reason: "not_started", message: "Este código aún no está disponible." };
  }
  if (discount.endsAt && now > new Date(discount.endsAt)) {
    return { ok: false, reason: "expired", message: "Este código ya venció." };
  }
  if (discount.maxUses != null && discount.uses >= discount.maxUses) {
    return { ok: false, reason: "exhausted", message: "Este código ya alcanzó su límite de usos." };
  }
  if (discount.minSubtotal != null && subtotal < discount.minSubtotal) {
    return {
      ok: false,
      reason: "min_subtotal",
      message: `Este código aplica desde ${discount.minSubtotal.toLocaleString("es-CL")} CLP en productos.`,
    };
  }
  const raw = discount.kind === "percent" ? Math.round((subtotal * discount.value) / 100) : discount.value;
  const amount = Math.max(0, Math.min(subtotal, Math.round(raw)));
  return { ok: true, discount, amount, percent: discount.kind === "percent" ? discount.value : undefined };
}

/* ——— Pesos de joyería (g) ——— */

const WEIGHT_RANGES: Record<string, [number, number]> = {
  aros: [8, 15],
  collares: [15, 30],
  pulseras: [15, 30],
  anillos: [5, 10],
  sets: [40, 80],
};

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Peso determinista y realista por categoría (sirve de semilla; el admin lo puede editar). */
export function seedWeightGrams(slug: string, category: string) {
  const [min, max] = WEIGHT_RANGES[category] ?? [10, 25];
  return min + (hash(slug) % (max - min + 1));
}

/** Reparte un stock total entre las opciones (las primeras reciben el resto). */
export function splitStock(total: number, values: string[] | undefined): Record<string, number> {
  if (!values || values.length === 0) return { [NO_OPTION]: total };
  const base = Math.floor(total / values.length);
  const extra = total - base * values.length;
  return Object.fromEntries(values.map((value, i) => [value, base + (i < extra ? 1 : 0)]));
}

/* ——— Estadísticas ——— */

export const STORE_TIMEZONE = "America/Santiago";

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: STORE_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "YYYY-MM-DD" del instante en la zona America/Santiago. */
export function santiagoDay(iso: string | Date) {
  return dayFormatter.format(typeof iso === "string" ? new Date(iso) : iso);
}

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Acepta "YYYY-MM-DD" (día de Santiago) o un ISO completo (se convierte a su día de Santiago). */
export function toDayKey(value: string) {
  return DAY_ONLY.test(value) ? value : santiagoDay(value);
}

/** Lista inclusiva de días entre dos claves YYYY-MM-DD (aritmética de calendario, sin husos). */
export function daysBetween(from: string, to: string, maxDays = 400) {
  const days: string[] = [];
  const cursor = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  while (cursor <= end && days.length < maxDays) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

export type DashboardStats = {
  revenue: number;
  orders: number;
  aov: number;
  byDay: { date: string; revenue: number; orders: number }[];
  byStatus: Record<string, number>;
  topProducts: { slug: string; name: string; units: number; revenue: number }[];
  newCustomers: number;
  subscribers: number;
  lowStock: { slug: string; name: string; stock: number }[];
};

type StatOrder = Pick<Order, "status" | "createdAt" | "total" | "lines">;

/** Ingresos y pedidos cuentan solo ventas cobradas (pagado, preparando, enviado, entregado). */
export function summarizeOrders(orders: StatOrder[], range: { from: string; to: string }, topLimit = 8) {
  const from = toDayKey(range.from);
  const to = toDayKey(range.to);
  const byDayMap = new Map(daysBetween(from, to).map((date) => [date, { date, revenue: 0, orders: 0 }]));
  const byStatus: Record<string, number> = {};
  const top = new Map<string, { slug: string; name: string; units: number; revenue: number }>();
  let revenue = 0;
  let count = 0;

  for (const order of orders) {
    const day = santiagoDay(order.createdAt);
    if (day < from || day > to) continue;
    byStatus[order.status] = (byStatus[order.status] ?? 0) + 1;
    if (!isRevenueStatus(order.status)) continue;
    revenue += order.total;
    count += 1;
    const bucket = byDayMap.get(day);
    if (bucket) {
      bucket.revenue += order.total;
      bucket.orders += 1;
    }
    for (const line of order.lines) {
      const entry = top.get(line.slug) ?? { slug: line.slug, name: line.name, units: 0, revenue: 0 };
      entry.units += line.quantity;
      entry.revenue += line.lineTotal;
      top.set(line.slug, entry);
    }
  }

  return {
    revenue,
    orders: count,
    aov: count ? Math.round(revenue / count) : 0,
    byDay: [...byDayMap.values()],
    byStatus,
    topProducts: [...top.values()].sort((a, b) => b.units - a.units || b.revenue - a.revenue).slice(0, topLimit),
  };
}

/** Una fila por (producto, opción) con existencias en o bajo el umbral. */
export function findLowStock(products: StoredProduct[], threshold: number) {
  const rows: { slug: string; name: string; stock: number }[] = [];
  for (const product of products) {
    if (product.status !== "active") continue;
    for (const [key, stock] of Object.entries(product.stockByOption ?? {})) {
      if (stock <= threshold) {
        rows.push({ slug: product.slug, name: key === NO_OPTION ? product.name : `${product.name} · ${key}`, stock });
      }
    }
  }
  return rows.sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name));
}
