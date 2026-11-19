import type { CarrierRate } from "@/server/types";

/** «1 día hábil», «2 a 3 días hábiles». */
export function formatEta(eta?: { min: number; max: number }) {
  if (!eta) return "";
  const { min, max } = eta;
  if (min === max) return `${min} ${min === 1 ? "día hábil" : "días hábiles"}`;
  return `${min} a ${max} días hábiles`;
}

export const carrierLabel = (carrier: CarrierRate["carrier"]) =>
  carrier === "chilexpress" ? "Chilexpress" : carrier === "bluex" ? "Blue Express" : carrier === "retiro" ? "Retiro" : "Envío";

export const rateKey = (rate: Pick<CarrierRate, "carrier" | "serviceCode">) => `${rate.carrier}:${rate.serviceCode}`;

/** Envíos a domicilio (sin retiro), ordenados por precio y plazo. */
export const deliveryRates = (rates: readonly CarrierRate[]) =>
  rates.filter((rate) => rate.tier !== "pickup" && rate.carrier !== "retiro");

/**
 * La opción más económica y la más rápida a domicilio. Si son la misma devuelve `fastest = null`.
 * El precio que cuenta es el final (con envío gratis aplicado).
 */
export function pickCheapestAndFastest(rates: readonly CarrierRate[]) {
  const delivery = deliveryRates(rates);
  if (delivery.length === 0) return { cheapest: null, fastest: null } as const;
  const eta = (r: CarrierRate) => r.etaDays?.max ?? 99;
  const cheapest = [...delivery].sort((a, b) => a.price - b.price || eta(a) - eta(b))[0];
  const fastest = [...delivery].sort((a, b) => eta(a) - eta(b) || (a.etaDays?.min ?? 99) - (b.etaDays?.min ?? 99) || a.price - b.price)[0];
  return { cheapest, fastest: rateKey(fastest) === rateKey(cheapest) ? null : fastest } as const;
}

/** Plazo legible incluso para el retiro. */
export function rateDescription(rate: CarrierRate) {
  if (rate.carrier === "retiro") return "Sin costo · coordinamos contigo la hora en Providencia";
  const eta = formatEta(rate.etaDays);
  return eta || "Plazo según la zona de entrega";
}
