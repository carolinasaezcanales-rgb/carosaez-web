/**
 * Tarifas de RESPALDO (sin claves o si la API falla / tarda más de 6 s).
 *
 * Editable desde Ajustes → `settings.fallbackShipping` (una fila = precio base hasta 1 kg):
 *  - fila con `regions` que incluya la región (ej. { id:"norte", price:6490, regions:["AP","TA",…] }): precio de la zona
 *    para ambos transportistas;
 *  - id `chilexpress:<zona>` o `bluex:<zona>` (zona = rm|central|norte|sur|extremo|insular): precio solo de ese transportista;
 *  - id `express` (o `chilexpress:express` / `bluex:express`): precio del envío express de la RM;
 *  - id `insular`: Isla de Pascua y Juan Fernández (no se infiere por región porque pertenecen a Valparaíso).
 * Si no hay fila aplicable se usa la tabla de abajo (valores de referencia 2026, ajústalos con tu contrato).
 */
import type { StoreSettings } from "@/server/types";
import type { CarrierService, RealCarrier } from "./types";
import type { Zone } from "./zones";

type Row = { base: number; eta: [number, number] };

/** Precio base (hasta 1 kg) y plazo en días hábiles por zona. `undefined` = el transportista no llega. */
export const DEFAULT_ZONE_TABLE: Record<RealCarrier, Partial<Record<Zone, Row>>> = {
  chilexpress: {
    rm: { base: 3990, eta: [1, 2] },
    central: { base: 4990, eta: [2, 3] },
    norte: { base: 6490, eta: [3, 5] },
    sur: { base: 6490, eta: [3, 5] },
    extremo: { base: 8990, eta: [5, 8] },
    insular: { base: 14990, eta: [7, 12] },
  },
  bluex: {
    rm: { base: 3990, eta: [1, 2] },
    central: { base: 4990, eta: [2, 3] },
    norte: { base: 6490, eta: [3, 5] },
    sur: { base: 6490, eta: [2, 4] },
    extremo: { base: 8990, eta: [5, 8] },
  },
};

export const DEFAULT_EXPRESS_PRICE = 5990;
/** Recargo por cada kg adicional sobre el primero. */
export const EXTRA_KG_PRICE = 1000;
/** Seguro: porcentaje del valor declarado que supere este monto. */
export const INSURANCE_FREE_UP_TO = 60_000;
export const INSURANCE_RATE = 0.004;

export const insuranceFor = (declaredValue: number) =>
  declaredValue > INSURANCE_FREE_UP_TO ? Math.round(declaredValue * INSURANCE_RATE) : 0;

const STANDARD_NAME: Record<RealCarrier, Record<Zone, string>> = {
  chilexpress: { rm: "Express", central: "Express", norte: "Extendido", sur: "Extendido", extremo: "Extremos", insular: "Extremos" },
  bluex: { rm: "Express", central: "Express", norte: "Express", sur: "Express", extremo: "Express", insular: "Express" },
};
const STANDARD_CODE: Record<RealCarrier, Record<Zone, string>> = {
  chilexpress: { rm: "CHX-3", central: "CHX-3", norte: "CHX-4", sur: "CHX-4", extremo: "CHX-5", insular: "CHX-5" },
  bluex: { rm: "BX-EX", central: "BX-EX", norte: "BX-EX", sur: "BX-EX", extremo: "BX-EX", insular: "BX-EX" },
};
export const LABEL: Record<RealCarrier, string> = { chilexpress: "Chilexpress", bluex: "Blue Express" };

type Settings = Pick<StoreSettings, "fallbackShipping">;

function override(settings: Settings, carrier: RealCarrier, zone: Zone, region: string): number | null {
  const rows = settings.fallbackShipping ?? [];
  const specific = rows.find((r) => r.id === `${carrier}:${zone}`);
  if (specific) return specific.price;
  if (zone === "insular") return rows.find((r) => r.id === "insular")?.price ?? null;
  const byRegion = rows.find((r) => !r.id.includes(":") && r.id !== "express" && r.regions?.includes(region));
  return byRegion ? byRegion.price : null;
}

function expressPrice(settings: Settings, carrier: RealCarrier) {
  const rows = settings.fallbackShipping ?? [];
  return rows.find((r) => r.id === `${carrier}:express`)?.price ?? rows.find((r) => r.id === "express")?.price ?? DEFAULT_EXPRESS_PRICE;
}

export function fallbackServices(
  carrier: RealCarrier,
  input: { region: string; zone: Zone; billableKg: number; declaredValue: number },
  settings: Settings,
): CarrierService[] {
  const row = DEFAULT_ZONE_TABLE[carrier][input.zone];
  if (!row) return [];
  const base = override(settings, carrier, input.zone, input.region) ?? row.base;
  const extraKg = Math.max(0, Math.ceil(input.billableKg - 1e-9) - 1);
  const insurance = insuranceFor(input.declaredValue);
  const out: CarrierService[] = [
    {
      carrier,
      serviceCode: STANDARD_CODE[carrier][input.zone],
      serviceName: `${LABEL[carrier]} · ${STANDARD_NAME[carrier][input.zone]}`,
      price: base + extraKg * EXTRA_KG_PRICE + insurance,
      etaDays: { min: row.eta[0], max: row.eta[1] },
      live: false,
      tier: "standard",
    },
  ];
  if (input.zone === "rm") {
    out.push({
      carrier,
      serviceCode: carrier === "chilexpress" ? "CHX-2" : "BX-PY",
      serviceName: `${LABEL[carrier]} · ${carrier === "chilexpress" ? "Prioritario" : "Priority"}`,
      price: expressPrice(settings, carrier) + extraKg * EXTRA_KG_PRICE + insurance,
      etaDays: { min: 1, max: 1 },
      live: false,
      tier: "express",
    });
  }
  return out;
}
