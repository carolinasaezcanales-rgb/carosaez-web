/** Lecturas del centro de ayuda para el admin: bandeja, métricas y contexto de la clienta. */
import { cache } from "react";
import { orderStatusMeta } from "@/components/admin/status";
import { formatPrice } from "@/lib/format";
import { businessHoursBetween, RESPONSE_SLA_HOURS, type TicketStatus } from "@/lib/support";
import { listOrders } from "@/server/repos/orders";
import { countByStatus, listTickets, listTicketsByCustomer } from "@/server/support/repo";
import type { Ticket } from "@/server/support/types";
import type { Order } from "@/server/types";

export type SupportStats = {
  open: number;
  waiting: number;
  resolved: number;
  /** Abiertas que ya superaron el compromiso de respuesta (horas hábiles). */
  overdue: number;
  /** Resueltas en los últimos 30 días. */
  resolved30: number;
  /** Mediana de horas hábiles hasta la primera respuesta (últimos 30 días). */
  firstResponseMedian: number | null;
  /** Calificación promedio (1 a 5) de los últimos 30 días. */
  rating: number | null;
  ratings: number;
};

export const waitingHours = (ticket: Ticket) => businessHoursBetween(ticket.lastCustomerAt ?? ticket.createdAt);
export const isOverdue = (ticket: Ticket) => ticket.status === "abierta" && waitingHours(ticket) > RESPONSE_SLA_HOURS;

const median = (values: number[]) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};

export const loadSupportOverview = cache(async (status?: TicketStatus) => {
  const [counts, rows, recent] = await Promise.all([countByStatus(), listTickets({ status, limit: 300 }), listTickets({ limit: 500 })]);
  const since = Date.now() - 30 * 86_400_000;
  const last30 = recent.filter((t) => new Date(t.createdAt).getTime() >= since);
  const firstResponses = last30
    .filter((t) => t.firstResponseAt)
    .map((t) => businessHoursBetween(t.createdAt, new Date(t.firstResponseAt!)));
  const rated = last30.filter((t) => typeof t.rating === "number");
  const stats: SupportStats = {
    open: counts.abierta,
    waiting: counts.esperando,
    resolved: counts.resuelta,
    overdue: recent.filter(isOverdue).length,
    resolved30: last30.filter((t) => t.status === "resuelta").length,
    firstResponseMedian: median(firstResponses),
    rating: rated.length ? Math.round((rated.reduce((sum, t) => sum + (t.rating ?? 0), 0) / rated.length) * 10) / 10 : null,
    ratings: rated.length,
  };
  return { stats, rows, counts };
});

export type OrderSummary = { orderNumber: string; status: Order["status"]; statusLabel: string; createdAt: string; total: number; items: string; tracking?: string };

/** Pedidos de la clienta (los 5 más recientes) para el panel lateral y el borrador con IA. */
export async function loadCustomerOrders(email: string): Promise<OrderSummary[]> {
  const { items } = await listOrders({ email, limit: 5 }).catch(() => ({ items: [] as Order[] }));
  return items.map((o) => ({
    orderNumber: o.orderNumber,
    status: o.status,
    statusLabel: orderStatusMeta[o.status]?.label ?? o.status,
    createdAt: o.createdAt,
    total: o.total,
    items: o.lines.map((l) => `${l.name}${l.option ? ` (${l.option})` : ""} × ${l.quantity}`).join(", "),
    tracking: o.shipment.trackingStatus ?? (o.shipment.trackingNumber ? `OT ${o.shipment.trackingNumber}` : undefined),
  }));
}

/** Texto plano con los pedidos, para que el borrador con IA no invente datos. */
export function orderFacts(orders: OrderSummary[], focus?: string) {
  if (!orders.length) return "La clienta no tiene pedidos registrados con este correo.";
  return orders
    .map((o) => `${o.orderNumber === focus ? "► " : "- "}Pedido ${o.orderNumber}: ${o.statusLabel}, creado ${o.createdAt.slice(0, 10)}, total ${formatPrice(o.total)}. Contiene: ${o.items}.${o.tracking ? ` Envío: ${o.tracking}.` : ""}`)
    .join("\n");
}

export async function loadOtherTickets(email: string, exclude: string) {
  const tickets = await listTicketsByCustomer(email, 10).catch(() => [] as Ticket[]);
  return tickets.filter((t) => t.number !== exclude);
}
