import type { Shipment } from "@/server/types";

/** Plazo de entrega legible para confirmación y correos. */
export function deliveryEstimate(shipment: Pick<Shipment, "carrier" | "serviceCode"> & { etaDays?: { min: number; max: number } }) {
  if (shipment.carrier === "retiro" || shipment.serviceCode === "retiro") return "Coordinamos contigo el retiro";
  if (shipment.carrier === "por_pagar") return "El envío lo pagas al recibir, directamente al courier";
  if (shipment.serviceCode === "express") return "24 a 48 horas";
  if (shipment.etaDays) {
    const { min, max } = shipment.etaDays;
    return min === max ? `${min} días hábiles` : `${min} a ${max} días hábiles`;
  }
  return "3 a 5 días hábiles";
}
