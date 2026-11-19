/** Textos y utilidades del portal de vendedoras (isomórfico). */
import { formatPrice } from "@/lib/format";
import type { CommissionStatus, WithdrawalStatus } from "@/server/types";

/** Texto prellenado para compartir por WhatsApp. */
export const shareMessage = (link: string) => `¡Hola! Mira las joyas de Caro Sáez: ${link}`;

export const commissionLabels: Record<CommissionStatus, { label: string; hint: string; tone: "wait" | "ok" | "done" | "off" }> = {
  pending: { label: "Esperando entrega", hint: "Tu clienta ya pagó. Ganas cuando reciba su pedido.", tone: "wait" },
  available: { label: "Disponible", hint: "Ya puedes retirarla.", tone: "ok" },
  paid: { label: "Pagada", hint: "Ya te la depositamos.", tone: "done" },
  void: { label: "Anulada", hint: "El pedido se canceló o se devolvió.", tone: "off" },
};

export const withdrawalLabels: Record<WithdrawalStatus, { label: string; hint: string; tone: "wait" | "ok" | "done" | "off" }> = {
  requested: { label: "En revisión", hint: "Estamos preparando tu depósito.", tone: "wait" },
  paid: { label: "Depositado", hint: "Ya está en tu cuenta.", tone: "done" },
  rejected: { label: "No se pudo", hint: "Tu dinero volvió a “Disponible”. Revisa tu cuenta o escríbenos.", tone: "off" },
};

/** "CS-260612-AB12" -> "Pedido ···AB12": no muestra el número completo. */
export function maskOrder(orderNumber: string) {
  const clean = String(orderNumber).replace(/[^A-Za-z0-9]/g, "");
  return `Pedido ···${clean.slice(-4).toUpperCase()}`;
}

/** Fecha corta en español de Chile: "12 jun 2026". */
export function shortDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Santiago" })
    .format(d)
    .replace(/\./g, "");
}

export const money = formatPrice;
