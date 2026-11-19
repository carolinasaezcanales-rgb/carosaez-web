/**
 * Centro de ayuda: constantes compartidas entre servidor y cliente (sin dependencias de servidor).
 * Los tickets se numeran AY-00001, AY-00002… (distinto de los pedidos CS-XXXXXX).
 */
import type { Tone } from "@/components/admin/status";

export const ticketTopics = {
  pedido: "Mi pedido",
  cambios: "Cambios y devoluciones",
  joya: "Una joya, talla o material",
  pago: "Pago o boleta",
  regalo: "Regalos y empresas",
  otro: "Otro tema",
} as const;
export type TicketTopic = keyof typeof ticketTopics;
export const ticketTopicValues = Object.keys(ticketTopics) as TicketTopic[];
/** Temas en los que pedimos el número de pedido (opcional). */
export const topicsWithOrder: readonly TicketTopic[] = ["pedido", "cambios", "pago"];

export const ticketStatuses = ["abierta", "esperando", "resuelta"] as const;
export type TicketStatus = (typeof ticketStatuses)[number];
/** Etiquetas desde el punto de vista de la tienda. */
export const ticketStatusMeta: Record<TicketStatus, { label: string; customerLabel: string; tone: Tone }> = {
  abierta: { label: "Por responder", customerLabel: "En revisión", tone: "warn" },
  esperando: { label: "Esperando a la clienta", customerLabel: "Te respondimos", tone: "info" },
  resuelta: { label: "Resuelta", customerLabel: "Resuelta", tone: "ok" },
};

export const TICKET_MESSAGE_MAX = 2000;
export const TICKET_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
export const TICKET_ATTACHMENT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"] as const;
/** Compromiso público de respuesta, en horas hábiles. */
export const RESPONSE_SLA_HOURS = 24;

export const ticketPath = (number: string) => `/ayuda/t/${number}`;
export const isTicketNumber = (value: string) => /^AY-\d{5,7}$/.test(value);

/** Preguntas sugeridas en el chat del centro de ayuda (coinciden con preguntas frecuentes reales). */
export const quickQuestions = [
  "¿Cuánto demora el envío y cuánto cuesta?",
  "¿Puedo cambiar una joya si no me queda?",
  "¿Las joyas son hipoalergénicas?",
  "¿Cómo cuido mis joyas para que no se oscurezcan?",
] as const;

export type HelpTab = "luma" | "pedido" | "escribir";
/** Datos para prellenar el formulario al pasar de Luma o de "Mi pedido" a una consulta. */
export type HelpPrefill = { message?: string; order?: string; topic?: TicketTopic; fromLuma?: boolean };

const SANTIAGO = "America/Santiago";
/** Horario de atención: lunes a viernes, 10:00 a 19:00 (hora de Chile). */
export const OPENING = { from: 10, to: 19 } as const;

function santiagoParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: SANTIAGO, weekday: "short", hour: "numeric", hour12: false }).formatToParts(date);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  return { weekday, hour };
}

/** ¿Hay alguien atendiendo ahora? (lun–vie, 10:00–19:00 en Chile). */
export function isOpenNow(date = new Date()) {
  const { weekday, hour } = santiagoParts(date);
  if (weekday === "Sat" || weekday === "Sun") return false;
  return hour >= OPENING.from && hour < OPENING.to;
}

/** Horas hábiles transcurridas entre dos instantes (lun–vie, 10:00–19:00, Chile), con tope de 30 días. */
export function businessHoursBetween(fromIso: string, to = new Date()) {
  const start = new Date(fromIso);
  if (Number.isNaN(start.getTime()) || to <= start) return 0;
  const limit = Math.min(to.getTime(), start.getTime() + 30 * 86_400_000);
  let hours = 0;
  for (let t = start.getTime(); t < limit; t += 3_600_000) {
    if (isOpenNow(new Date(t))) hours += Math.min(1, (limit - t) / 3_600_000);
  }
  return Math.round(hours * 10) / 10;
}

/** Texto corto "hace 5 min", "hace 3 h", "hace 2 días". */
export function timeAgo(iso: string, now = new Date()) {
  const diff = Math.max(0, now.getTime() - new Date(iso).getTime());
  const min = Math.round(diff / 60_000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "hace 1 día" : `hace ${d} días`;
}
