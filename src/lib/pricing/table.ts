/**
 * «Tabla de margen»: para un costo dado, la ganancia por unidad a distintos precios de venta
 * (precio actual, mínimo, sugerido, premium, el punto de equilibrio y 3 puntos redondos intermedios).
 */
import type { PricingParams } from "./params";
import { packagingPerUnit, effectiveCost } from "./params";
import { roundNearest } from "./round";
import { unitCost, type PriceSuggestion } from "./suggest";

export type MarginTag = "actual" | "minimo" | "sugerido" | "premium" | "equilibrio";

export type MarginRow = {
  /** Precio de venta con IVA. */
  price: number;
  /** Etiquetas (un mismo precio puede ser, p. ej., actual y mínimo). */
  tags: MarginTag[];
  net: number;
  paymentFee: number;
  returns: number;
  shipping: number;
  cost: number;
  packaging: number;
  /** Ganancia por unidad en CLP (negativa = pérdida). */
  profit: number;
  /** Margen sobre el neto (−∞ si el neto es 0). */
  margin: number;
  loss: boolean;
};

export const marginTagLabel: Record<MarginTag, string> = {
  actual: "Actual",
  minimo: "Mínimo",
  sugerido: "Sugerido",
  premium: "Premium",
  equilibrio: "Equilibrio",
};

export function marginRow(price: number, cost: number, params: PricingParams, tags: MarginTag[] = [], units = 1): MarginRow {
  const net = price / (1 + params.vatRate);
  const paymentFee = net * params.paymentFeeRate;
  const returns = net * params.returnsRate;
  const shipping = net * params.freeShippingRate;
  const productCost = effectiveCost(cost, params);
  const packaging = effectiveCost(packagingPerUnit(params, units), params);
  const profit = net - paymentFee - returns - shipping - productCost - packaging;
  return { price, tags, net, paymentFee, returns, shipping, cost: productCost, packaging, profit, margin: net > 0 ? profit / net : Number.NEGATIVE_INFINITY, loss: profit < -0.5 };
}

/** Precio con IVA al que la ganancia por unidad es 0 (sin redondear). */
export function breakEvenPrice(cost: number, params: PricingParams, units = 1): number {
  const den = 1 - params.paymentFeeRate - params.returnsRate - params.freeShippingRate;
  return (unitCost(cost, params, units) / Math.max(den, 0.05)) * (1 + params.vatRate);
}

/**
 * Filas de la tabla, ordenadas por precio. Con costo: actual (si hay), mínimo, sugerido, premium, equilibrio
 * (redondeado hacia arriba al peso) y 3 puntos redondos repartidos entre el menor y el mayor de esos precios.
 */
export function marginTable(cost: number, s: PriceSuggestion, params: PricingParams, currentPrice?: number): MarginRow[] {
  const tagged = new Map<number, MarginTag[]>();
  const add = (price: number | null | undefined, tag: MarginTag) => {
    if (price === null || price === undefined || !(price > 0)) return;
    const p = Math.round(price);
    tagged.set(p, [...(tagged.get(p) ?? []), tag]);
  };
  add(currentPrice, "actual");
  add(s.minimum, "minimo");
  add(s.suggested, "sugerido");
  add(s.premium, "premium");
  add(Math.ceil(breakEvenPrice(cost, params)), "equilibrio");

  // 3 puntos redondos: se parte en dos el tramo más ancho entre precios vecinos (si el tramo es de al menos $2.000).
  for (let i = 0; i < 3; i++) {
    const sorted = [...tagged.keys()].sort((x, y) => x - y);
    let best: { lo: number; hi: number } | null = null;
    for (let j = 0; j < sorted.length - 1; j++) {
      const gap = sorted[j + 1] - sorted[j];
      if (gap >= 2000 && (!best || gap > best.hi - best.lo)) best = { lo: sorted[j], hi: sorted[j + 1] };
    }
    if (!best) break;
    const p = roundNearest((best.lo + best.hi) / 2, params.rounding);
    if (p <= best.lo || p >= best.hi || tagged.has(p)) break;
    tagged.set(p, []);
  }
  return [...tagged.entries()].sort((a, b) => a[0] - b[0]).map(([price, tags]) => marginRow(price, cost, params, tags));
}
