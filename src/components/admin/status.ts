import { ORDER_TRANSITIONS } from "@/server/repos/domain";
import type { OrderStatus } from "@/server/types";

export type Tone = "neutral" | "ok" | "warn" | "bad" | "info" | "gold";

export const orderStatusMeta: Record<OrderStatus, { label: string; tone: Tone }> = {
  pending_payment: { label: "Pago pendiente", tone: "warn" },
  payment_failed: { label: "Pago fallido", tone: "bad" },
  paid: { label: "Pagado", tone: "info" },
  preparing: { label: "Preparando", tone: "gold" },
  shipped: { label: "Enviado", tone: "info" },
  delivered: { label: "Entregado", tone: "ok" },
  cancelled: { label: "Cancelado", tone: "neutral" },
  refunded: { label: "Reembolsado", tone: "neutral" },
};

export const orderStatusOrder: OrderStatus[] = [
  "pending_payment",
  "paid",
  "preparing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
  "payment_failed",
];

export const carrierLabel: Record<string, string> = {
  chilexpress: "Chilexpress",
  bluex: "Blue Express",
  retiro: "Retiro en tienda",
  propio: "Reparto propio",
  por_pagar: "Por pagar",
};

export const paymentLabel: Record<string, string> = {
  webpay: "Webpay",
  transferencia: "Transferencia",
  mercadopago: "Mercado Pago",
};

export const paymentTypeLabel: Record<string, string> = {
  VD: "Débito",
  VN: "Crédito",
  VC: "Crédito en cuotas",
  VP: "Prepago",
  SI: "3 cuotas sin interés",
  S2: "2 cuotas sin interés",
  NC: "Cuotas sin interés",
};

/** Transiciones que el admin puede disparar a mano (espejo de la máquina de estados de los repositorios). */
export const nextActions: Partial<Record<OrderStatus, readonly OrderStatus[]>> = Object.fromEntries(
  Object.entries(ORDER_TRANSITIONS).filter(([, to]) => to.length > 0),
) as Partial<Record<OrderStatus, readonly OrderStatus[]>>;
