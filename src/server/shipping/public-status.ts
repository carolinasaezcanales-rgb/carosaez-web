/**
 * Estado de envío apto para clientas: etapa, textos amables y, solo cuando es un envío real,
 * N° de seguimiento y enlace. Nunca expone modo de prueba / simulado ni datos internos.
 */
import { serverEnv } from "@/server/env";
import type { Order } from "@/server/types";

export type PublicStage = "preparing" | "transit" | "delivered" | "pickup";

export type PublicShipment = {
  stage: PublicStage;
  /** Titular corto de la etapa. */
  headline: string;
  /** Frase de apoyo. */
  text: string;
  carrierName: string;
  /** Solo si el envío es real (producción) y tiene número. */
  trackingNumber?: string;
  trackingUrl?: string;
  /** Últimos movimientos, ya sin datos internos (solo texto y fecha). */
  events: { at: string; text: string }[];
};

const CARRIER_NAME: Record<string, string> = { chilexpress: "Chilexpress", bluex: "Blue Express", retiro: "Retiro coordinado", propio: "Envío propio" };

/** ¿Los envíos Chilexpress de este entorno son reales? (prueba o simulado → no se muestra número ni enlace). */
function chilexpressIsReal(): boolean {
  const cx = serverEnv.carriers.chilexpress;
  return Boolean(cx.shippingKey && cx.card) && cx.environment === "production";
}

export function publicShipment(order: Order): PublicShipment | null {
  const { status, shipment } = order;
  if (status === "pending_payment" || status === "payment_failed" || status === "cancelled" || status === "refunded") return null;
  const carrierName = CARRIER_NAME[shipment.carrier] ?? "Envío";

  const simulated = shipment.reference === "SIMULADO" || Boolean(shipment.trackingNumber?.startsWith("SIM-"));
  const real =
    Boolean(shipment.trackingNumber) &&
    !simulated &&
    (shipment.carrier === "bluex" || (shipment.carrier === "chilexpress" && chilexpressIsReal()));
  const events = real
    ? (shipment.events ?? [])
        .filter((e) => e?.status)
        .map((e) => ({ at: e.at, text: e.location ? `${e.status} · ${e.location}` : e.status }))
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))
        .slice(0, 5)
    : [];
  const link = real ? { trackingNumber: shipment.trackingNumber, trackingUrl: shipment.trackingUrl } : {};

  if (shipment.carrier === "retiro") {
    const done = status === "delivered";
    return {
      stage: done ? "delivered" : "pickup",
      headline: done ? "Entregado" : "Retiro coordinado",
      text: done ? "Tu pedido fue entregado. ¡Que lo disfrutes!" : "Te escribiremos para coordinar el retiro de tu pedido.",
      carrierName,
      events: [],
    };
  }
  if (status === "delivered") {
    return { stage: "delivered", headline: "Entregado", text: "Tu pedido fue entregado. ¡Que lo disfrutes!", carrierName, events, ...link };
  }
  if (status === "shipped") {
    return {
      stage: "transit",
      headline: "Tu pedido va en camino",
      text: real ? `Lo lleva ${carrierName}. Puedes seguirlo paso a paso.` : "Ya va en camino. Te avisaremos cuando llegue.",
      carrierName,
      events,
      ...link,
    };
  }
  return {
    stage: "preparing",
    headline: "Estamos preparando tu pedido",
    text: "Lo envolvemos con cariño en su caja firma. Te avisamos por correo apenas salga.",
    carrierName,
    events: [],
  };
}
