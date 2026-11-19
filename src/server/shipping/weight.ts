/**
 * Peso facturable de un envío: el mayor entre el peso real (joyas + embalaje) y el
 * peso volumétrico de la caja (largo × ancho × alto / 4000, estándar courier en cm → kg).
 */
export type Packaging = { weightGrams: number; l: number; w: number; h: number };

/** Peso por unidad mientras el producto no tenga `weightGrams` en la base de datos. */
export const DEFAULT_UNIT_GRAMS = 15;
/** Embalaje por defecto: caja firma + bolsa + protección (60 g). */
export const DEFAULT_PACKAGING: Packaging = { weightGrams: 60, l: 14, w: 10, h: 6 };
/** Cada ~250 g de joyas se asume una capa más de alto en la caja (un solo bulto que crece, hasta 4 capas). */
const GRAMS_PER_BOX_LAYER = 250;
const MAX_LAYERS = 4;
const VOLUMETRIC_DIVISOR = 4000;

export type ParcelEstimate = {
  /** Peso real (productos + embalaje) en kg. */
  realKg: number;
  /** Peso volumétrico en kg. */
  volumetricKg: number;
  /** Peso a facturar en kg, con 2 decimales (lo que piden las APIs). */
  billableKg: number;
  dimensionsCm: { l: number; w: number; h: number };
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function estimateParcel(input: {
  /** Peso de los productos en gramos (sin embalaje). */
  itemsGrams: number;
  packaging?: Partial<Packaging>;
}): ParcelEstimate {
  const pack = { ...DEFAULT_PACKAGING, ...input.packaging };
  const layers = Math.min(MAX_LAYERS, Math.max(1, Math.ceil(Math.max(0, input.itemsGrams) / GRAMS_PER_BOX_LAYER)));
  const dims = { l: pack.l, w: pack.w, h: Math.round(pack.h * layers * 10) / 10 };
  const realKg = (Math.max(0, input.itemsGrams) + Math.max(0, pack.weightGrams)) / 1000;
  const volumetricKg = (dims.l * dims.w * dims.h) / VOLUMETRIC_DIVISOR;
  // Mínimo 0,1 kg: las APIs rechazan pesos nulos.
  const billableKg = Math.max(0.1, round2(Math.max(realKg, volumetricKg)));
  return { realKg: round2(realKg), volumetricKg: round2(volumetricKg), billableKg, dimensionsCm: dims };
}

/** Tramo de peso que cubre el token HMAC (kg enteros, hacia arriba). */
export const weightBand = (billableKg: number) => Math.max(1, Math.ceil(billableKg - 1e-9));
