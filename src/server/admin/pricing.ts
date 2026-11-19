/**
 * Datos del módulo de precio sugerido para el admin (solo lectura; sin caché propia: se llama bajo Suspense,
 * después de `requireAdmin()`, igual que el resto de lecturas del panel).
 */
import { marginBand, suggestPrice, type Comparable, type PriceSuggestion, type PricingParams } from "@/lib/pricing";
import { listProducts } from "@/server/repos/products";
import { getSettings } from "@/server/repos/settings";
import type { StoredProduct } from "@/server/types";

export const toComparable = (p: StoredProduct): Comparable => ({
  slug: p.slug,
  category: p.category,
  material: p.material,
  price: p.price,
  weightGrams: p.weightGrams,
  status: p.status,
});

/** Comparables = productos ACTIVOS (el motor además excluye el propio producto). */
export const toComparables = (products: StoredProduct[]): Comparable[] => products.filter((p) => p.status === "active").map(toComparable);

export function suggestFor(p: StoredProduct, params: PricingParams, comparables: Comparable[]): PriceSuggestion {
  return suggestPrice(
    { slug: p.slug, category: p.category, material: p.material, weightGrams: p.weightGrams, price: p.price, costPrice: p.costPrice },
    params,
    comparables,
  );
}

/** Parámetros y comparables para el editor de producto. */
export async function editorPricing() {
  const [settings, active] = await Promise.all([getSettings(), listProducts({ status: "active" })]);
  return { params: settings.pricing as PricingParams, comparables: toComparables(active) };
}

/** Conteos para las alertas del panel: solo productos activos. */
export async function pricingAlertCounts() {
  const [settings, all] = await Promise.all([getSettings(), listProducts({ status: "all" })]);
  const params = settings.pricing as PricingParams;
  const comparables = toComparables(all);
  const active = all.filter((p) => p.status === "active");
  let noCost = 0;
  let belowMin = 0;
  for (const p of active) {
    const s = suggestFor(p, params, comparables);
    if (s.mode === "referencia") noCost++;
    else if (marginBand(p.price, s) === "bajo-minimo") belowMin++;
  }
  return { noCost, belowMin, activeCount: active.length };
}
