import type { Order, OrderStatus } from "@/server/types";

/** Etiquetas y tono visual del estado de un pedido, en lenguaje de la clienta. */
export const orderStatusMeta: Record<OrderStatus, { label: string; tone: "gold" | "ink" | "muted" | "alert"; hint: string }> = {
  pending_payment: { label: "Pendiente de pago", tone: "muted", hint: "Estamos esperando la confirmación de tu pago." },
  payment_failed: { label: "Pago no completado", tone: "alert", hint: "El pago no se completó. No se hizo ningún cargo." },
  paid: { label: "Pagado", tone: "gold", hint: "Recibimos tu pago. Pronto empezamos a preparar tu pedido." },
  preparing: { label: "En preparación", tone: "gold", hint: "Estamos preparando tu pedido con cariño." },
  shipped: { label: "Enviado", tone: "ink", hint: "Tu pedido va en camino." },
  delivered: { label: "Entregado", tone: "ink", hint: "Tu pedido fue entregado. ¡Que lo disfrutes!" },
  cancelled: { label: "Cancelado", tone: "muted", hint: "Este pedido fue cancelado." },
  refunded: { label: "Reembolsado", tone: "muted", hint: "Este pedido fue reembolsado." },
};

/** Pasos del recorrido feliz de un pedido. */
export const orderSteps: { status: OrderStatus; label: string }[] = [
  { status: "paid", label: "Pagado" },
  { status: "preparing", label: "En preparación" },
  { status: "shipped", label: "Enviado" },
  { status: "delivered", label: "Entregado" },
];

export function stepIndex(status: OrderStatus): number {
  if (status === "refunded") return -1;
  return orderSteps.findIndex((step) => step.status === status);
}

const dateFormat = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Santiago" });
const dateTimeFormat = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Santiago",
});

export function formatDate(iso: string | undefined) {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
}

export function formatDateTime(iso: string | undefined) {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dateTimeFormat.format(date);
}

export const itemsCount = (order: Pick<Order, "lines">) => order.lines.reduce((sum, line) => sum + line.quantity, 0);
