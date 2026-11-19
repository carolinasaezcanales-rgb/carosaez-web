/**
 * Vista de un envío para las pantallas de etiquetas (admin y clientas). Isomórfico, sin dependencias de servidor.
 * Lee `Order.shipment` (incluye los campos de etiqueta, retiro y seguimiento); todo es opcional para que un pedido antiguo se siga mostrando bien.
 */
import type { Order, OrderStatus, Shipment } from "@/server/types";

export type TrackEvent = { at: string; text: string; place?: string; status?: string };

export type IntegrationMode = "test" | "production" | "simulado";

export type Integration = {
  mode: IntegrationMode;
  /** Hay Tarjeta de Cliente Chilexpress configurada. */
  tcc: boolean;
  /** El Cotizador responde en vivo (si no, las tarifas salen de la tabla de respaldo). */
  quoter: boolean;
};

/** Estado de la etiqueta de un pedido, en el orden en que ocurre. */
export type LabelPhase = "none" | "ready" | "shipped" | "delivered" | "incident";

export type ShipmentView = {
  phase: LabelPhase;
  hasLabel: boolean;
  /** Ruta relativa de la etiqueta (misma web), lista para abrir en el visor del navegador. */
  labelPath?: string;
  tracking?: string;
  trackingUrl?: string;
  simulated: boolean;
  events: TrackEvent[];
  certificate?: string;
  error?: string;
  errorCode?: string;
  /** Modo guardado con el envío, si la lógica lo registró. */
  mode?: IntegrationMode;
  /** La etiqueta automática falló y está en cola de reintento. */
  pending: boolean;
  /** Último estado informado por el transportista. */
  status?: string;
};

const INCIDENT = /devol|incidenc|no\s+(pudo|fue)\s+entreg|rechaz|siniestro|extrav|dañ|ausente|direcci[oó]n\s+(incorrecta|insuficiente)|reagend|retenid/i;

/** `https://dominio/api/envio/etiqueta?k=…` → `/api/envio/etiqueta?k=…` (el admin siempre abre desde su propio dominio). */
export function relativeLabelPath(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url, "http://local");
    return `${u.pathname}${u.search}`;
  } catch {
    return undefined;
  }
}

export function isSimulatedShipment(s: Pick<Shipment, "reference" | "trackingNumber">): boolean {
  return s.reference === "SIMULADO" || Boolean(s.trackingNumber?.startsWith("SIM-"));
}

/** Eventos del transportista (los guarda la sincronización), del más reciente al más antiguo. */
export function shipmentEvents(s: Shipment): TrackEvent[] {
  return (s.events ?? [])
    .filter((e) => e && e.status)
    .map((e) => ({ at: e.at, text: e.status, status: e.status, place: e.location }))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/** Mensaje de error de etiqueta (humano), si la creación automática falló. */
export function labelErrorText(s: Shipment): string | undefined {
  return s.labelError?.message;
}

export function hasIncident(s: Shipment): boolean {
  if (s.trackingStatus && INCIDENT.test(s.trackingStatus)) return true;
  return shipmentEvents(s).slice(0, 2).some((e) => INCIDENT.test(e.text));
}

export function shipmentView(order: Pick<Order, "status" | "shipment">): ShipmentView {
  const s = order.shipment;
  const simulated = isSimulatedShipment(s);
  const hasLabel = Boolean(s.labelUrl);
  let phase: LabelPhase = "none";
  if (order.status === "delivered" || s.deliveredAt) phase = "delivered";
  else if (order.status === "shipped") phase = "shipped";
  else if (hasLabel || (s.trackingNumber && !simulated)) phase = "ready";
  if (phase !== "delivered" && phase !== "none" && hasIncident(s)) phase = "incident";
  return {
    phase,
    hasLabel,
    labelPath: relativeLabelPath(s.labelUrl),
    tracking: s.trackingNumber,
    trackingUrl: s.trackingUrl,
    simulated,
    events: shipmentEvents(s),
    certificate: s.certificateNumber ? String(s.certificateNumber) : undefined,
    error: labelErrorText(s),
    errorCode: s.labelError?.code,
    pending: Boolean(s.labelPending),
    status: s.trackingStatus,
  };
}

/** ¿Este pedido espera que se le genere la etiqueta? (pagado, Chilexpress y aún sin etiqueta). */
export function needsLabel(order: Pick<Order, "status" | "shipment">): boolean {
  const s = order.shipment;
  if (order.status !== "paid" && order.status !== "preparing") return false;
  if (s.carrier !== "chilexpress") return false;
  return !s.labelUrl;
}

export const phaseMeta: Record<LabelPhase, { label: string; tone: "neutral" | "warn" | "ok" | "info" | "bad" | "gold" }> = {
  none: { label: "Sin etiqueta", tone: "warn" },
  ready: { label: "Etiqueta lista", tone: "gold" },
  shipped: { label: "Enviado", tone: "info" },
  delivered: { label: "Entregado", tone: "ok" },
  incident: { label: "Incidencia", tone: "bad" },
};

export const modeMeta: Record<IntegrationMode, { label: string; tone: "warn" | "ok" | "neutral"; help: string }> = {
  test: { label: "MODO PRUEBA – etiqueta sin validez", tone: "warn", help: "Las etiquetas son reales para Chilexpress, pero de su ambiente de pruebas: no sirven para despachar." },
  simulado: { label: "Simulado", tone: "neutral", help: "Aún no hay credenciales de Chilexpress: se crea un envío de ejemplo, sin etiqueta real." },
  production: { label: "Producción", tone: "ok", help: "Todo es real: las etiquetas sirven para despachar y Chilexpress las cobra." },
};

export type OrderStatusLite = OrderStatus;
