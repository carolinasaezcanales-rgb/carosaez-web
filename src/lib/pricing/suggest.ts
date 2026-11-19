/**
 * Motor de precio sugerido (funciones puras, sin red ni fechas).
 *
 * CON COSTO (modo "costo"):
 *   margen efectivo = margen objetivo × factor de material × factor de categoría   (tope 90 %)
 *   costo unitario  = costo de compra + caja + etiqueta + bolsa kraft ÷ N   (N = 1; sin IVA recuperable por defecto)
 *   neto            = costo unitario / (1 − margen efectivo − comisión − devoluciones − envío)
 *   bruto           = neto × (1 + IVA)  →  redondeo psicológico (más cercano)
 *   mínimo          = mismo cálculo con el margen mínimo (sin factores) y redondeo hacia arriba
 *   premium         = sugerido × (1 + escalón), redondeado
 * Todos los porcentajes se aplican sobre el precio NETO (sin IVA).
 *
 * SIN COSTO (modo "referencia"): mediana de los precios de TUS productos activos de la misma categoría y
 * material (si hay pocos, solo categoría, ajustando por factor de material), escalada suavemente por peso.
 * No usa datos de mercado ni de competidores. Confianza siempre «baja».
 */
import { DEFAULT_PRICING_PARAMS, effectiveCost, packagingPerUnit, type PricingParams } from "./params";
import { nextAbove, roundNearest, roundUp } from "./round";

export type PriceProduct = {
  slug?: string;
  category: string;
  material: string;
  weightGrams?: number;
  /** Precio de venta actual (CLP con IVA). */
  price?: number;
  /** Costo unitario CLP sin IVA. 0 / vacío = sin costo. */
  costPrice?: number | null;
};

export type Comparable = {
  slug: string;
  category: string;
  material: string;
  price: number;
  weightGrams?: number;
  status?: "active" | "draft" | "archived";
};

export type BreakdownKind = "cost" | "fee" | "margin" | "subtotal" | "tax" | "total";
export type BreakdownLine = { key: string; label: string; kind: BreakdownKind; amount?: number; percent?: number };

export type Confidence = "alta" | "media" | "baja";

export type PriceSuggestion = {
  /** 0 si no hay base para sugerir (sin costo, sin comparables y sin precio actual). */
  suggested: number;
  /** Solo en modo costo; en referencia no hay margen que proteger, así que no hay mínimo. */
  minimum: number | null;
  premium: number;
  confidence: Confidence;
  mode: "costo" | "referencia";
  breakdown: BreakdownLine[];
  notes: string[];
  /** Margen del precio actual (fracción sobre el neto), solo con costo y precio actual. */
  currentMargin?: number;
  /** sugerido − precio actual (CLP). */
  delta?: number;
  /** (sugerido − precio actual) / precio actual. */
  deltaPct?: number;
  /** Márgenes usados (fracciones), solo en modo costo. */
  margins?: { target: number; minimum: number; effectiveTarget: number };
  /** Cómo se obtuvo la referencia (modo referencia). */
  reference?: { basis: "categoria+material" | "categoria" | "precio-actual" | "ninguna"; count: number; median: number; weightFactor: number };
  /** Costo con IVA: nunca se sugiere menos que esto. */
  costWithVat?: number;
};

const MAX_MARGIN = 0.9;
const MIN_DENOMINATOR = 0.05;

export const hasCost = (p: { costPrice?: number | null }) => typeof p.costPrice === "number" && Number.isFinite(p.costPrice) && p.costPrice > 0;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const pct = (x: number) => `${(x * 100).toLocaleString("es-CL", { maximumFractionDigits: 2 })} %`;

export function materialFactor(params: PricingParams, material: string) {
  return params.materialFactors[material] ?? 1;
}
export function categoryFactor(params: PricingParams, category: string) {
  return params.categoryFactors[category] ?? 1;
}

/** Margen de un precio de venta (fracción sobre el neto, después de comisión, devoluciones y envío). */
export function marginAtPrice(gross: number, cost: number, params: PricingParams, units = 1): number {
  const net = gross / (1 + params.vatRate);
  if (!(net > 0)) return Number.NEGATIVE_INFINITY;
  return 1 - params.paymentFeeRate - params.returnsRate - params.freeShippingRate - unitCost(cost, params, units) / net;
}

/** Costo unitario total (sin IVA): costo de compra + embalaje por unidad (con bolsa ÷ N), en neto efectivo. */
export function unitCost(cost: number, params: PricingParams, units = 1): number {
  return effectiveCost(cost + packagingPerUnit(params, units), params);
}

/** Precio con IVA (sin redondear) que alcanza un margen dado. */
function grossForMargin(cost: number, margin: number, params: PricingParams): { gross: number; clamped: boolean } {
  let den = 1 - margin - params.paymentFeeRate - params.returnsRate - params.freeShippingRate;
  let clamped = false;
  if (den < MIN_DENOMINATOR) {
    den = MIN_DENOMINATOR;
    clamped = true;
  }
  return { gross: (unitCost(cost, params) / den) * (1 + params.vatRate), clamped };
}

export function suggestPrice(
  product: PriceProduct,
  paramsIn: PricingParams = DEFAULT_PRICING_PARAMS,
  comparables: Comparable[] = [],
): PriceSuggestion {
  const params = paramsIn;
  const current = typeof product.price === "number" && product.price > 0 ? product.price : undefined;
  return hasCost(product)
    ? fromCost(product, product.costPrice as number, params, current)
    : fromReference(product, params, comparables, current);
}

function withDelta<T extends PriceSuggestion>(s: T, current?: number): T {
  if (current && s.suggested > 0) {
    s.delta = s.suggested - current;
    s.deltaPct = (s.suggested - current) / current;
  }
  return s;
}

function fromCost(product: PriceProduct, cost: number, params: PricingParams, current?: number): PriceSuggestion {
  const notes: string[] = [];
  const mf = materialFactor(params, product.material);
  const cf = categoryFactor(params, product.category);
  const rawEffective = params.targetMargin * mf * cf;
  const effectiveTarget = Math.min(rawEffective, MAX_MARGIN);
  if (rawEffective > MAX_MARGIN) notes.push(`El margen efectivo (${pct(rawEffective)}) se limitó a ${pct(MAX_MARGIN)}.`);

  const total = unitCost(cost, params);
  const costWithVat = Math.ceil(total * (1 + params.vatRate));
  const target = grossForMargin(cost, effectiveTarget, params);
  const min = grossForMargin(cost, Math.min(params.minMargin, effectiveTarget), params);
  if (target.clamped || min.clamped) notes.push("Margen + comisión + devoluciones + envío suman casi 100 %: el precio se limitó. Revisa la política de precios.");

  const floor = roundUp(costWithVat, params.rounding);
  const minimum = Math.max(roundUp(min.gross, params.rounding), floor);
  const suggested = Math.max(roundNearest(target.gross, params.rounding), minimum);
  let premium = roundNearest(suggested * (1 + params.premiumUplift), params.rounding);
  if (premium <= suggested) premium = nextAbove(suggested, params.rounding);

  const net = suggested / (1 + params.vatRate);
  const rates = params.paymentFeeRate + params.returnsRate + params.freeShippingRate;
  const lines: BreakdownLine[] = [
    { key: "cost", label: params.vatRecoverable ? "Costo de compra (neto, sin IVA recuperable)" : "Costo de compra", kind: "cost", amount: effectiveCost(cost, params) },
    { key: "packaging", label: "Embalaje por pieza (caja + etiqueta)", kind: "cost", amount: effectiveCost(params.boxCost + params.labelCost, params) },
    { key: "bag", label: "Bolsa kraft (1 por pedido, N = 1)", kind: "cost", amount: effectiveCost(params.bagCost, params) },
    { key: "fee", label: "Comisión medios de pago", kind: "fee", percent: params.paymentFeeRate, amount: net * params.paymentFeeRate },
    { key: "returns", label: "Provisión devoluciones y cambios", kind: "fee", percent: params.returnsRate, amount: net * params.returnsRate },
    ...(params.freeShippingRate > 0
      ? [{ key: "shipping", label: "Absorción de envío gratis", kind: "fee" as const, percent: params.freeShippingRate, amount: net * params.freeShippingRate }]
      : []),
  ];
  const margin = net - total - net * rates;
  lines.push(
    { key: "margin", label: "Margen bruto", kind: "margin", percent: net > 0 ? margin / net : 0, amount: margin },
    { key: "net", label: "Precio neto (sin IVA)", kind: "subtotal", amount: net },
    { key: "vat", label: `IVA ${pct(params.vatRate)}`, kind: "tax", percent: params.vatRate, amount: suggested - net },
    { key: "total", label: "Precio de venta (con IVA)", kind: "total", amount: suggested },
  );

  notes.push(
    `Margen objetivo ${pct(params.targetMargin)} × material ${mf.toFixed(2)} × categoría ${cf.toFixed(2)} = ${pct(effectiveTarget)} sobre el neto.`,
    `Costo unitario = compra ${Math.round(effectiveCost(cost, params)).toLocaleString("es-CL")} + embalaje ${Math.round(effectiveCost(packagingPerUnit(params, 1), params)).toLocaleString("es-CL")} (caja + etiqueta + bolsa ÷ 1) = ${Math.round(total).toLocaleString("es-CL")} CLP${params.vatRecoverable ? " (neto de IVA recuperable)" : " (el costo se trata como final, sin recuperar IVA)"}.`,
    params.freeShippingRate > 0 ? `Se reserva ${pct(params.freeShippingRate)} del neto para absorber envíos gratis.` : "El envío lo paga el cliente: no se reserva nada para despacho.",
    "Comisión, devoluciones y envío se calculan como % del neto (simplificación: Transbank cobra sobre el total con IVA, así que la comisión real es ≈ 19 % mayor que la tasa indicada).",
  );
  if (!params.reviewed) notes.push("Parámetros por defecto sin revisar: confírmalos en Ajustes → Política de precios para subir la confianza.");

  const result: PriceSuggestion = {
    suggested,
    minimum,
    premium,
    confidence: params.reviewed ? "alta" : "media",
    mode: "costo",
    breakdown: lines,
    notes,
    margins: { target: params.targetMargin, minimum: params.minMargin, effectiveTarget },
    costWithVat,
  };
  if (current) result.currentMargin = marginAtPrice(current, cost, params);
  return withDelta(result, current);
}

function fromReference(product: PriceProduct, params: PricingParams, comparables: Comparable[], current?: number): PriceSuggestion {
  const notes: string[] = ["Ingresa el costo para calcular un precio con margen real."];
  const eligible = comparables.filter(
    (c) => c.price > 0 && (c.status ?? "active") === "active" && (!product.slug || c.slug !== product.slug),
  );
  const sameBoth = eligible.filter((c) => c.category === product.category && c.material === product.material);
  const sameCat = eligible.filter((c) => c.category === product.category);

  let basis: "categoria+material" | "categoria" | "precio-actual" | "ninguna" = "ninguna";
  let pool: Comparable[] = [];
  let prices: number[] = [];
  const myMf = materialFactor(params, product.material);

  if (sameBoth.length >= params.referenceMinComparables) {
    basis = "categoria+material";
    pool = sameBoth;
    prices = sameBoth.map((c) => c.price);
  } else if (sameCat.length > 0) {
    basis = "categoria";
    pool = sameCat;
    // Otro material: se corrige por el cociente de factores de calidad (supuesto editable).
    prices = sameCat.map((c) => (c.material === product.material ? c.price : (c.price * myMf) / materialFactor(params, c.material)));
  } else if (current) {
    basis = "precio-actual";
  }

  let med = 0;
  let weightFactor = 1;
  let base = 0;
  if (pool.length > 0) {
    med = median(prices);
    const weights = pool.map((c) => c.weightGrams ?? 0).filter((w) => w > 0);
    const medW = median(weights);
    const w = product.weightGrams ?? 0;
    if (w > 0 && medW > 0 && params.weightElasticity > 0) {
      weightFactor = clamp(Math.pow(w / medW, params.weightElasticity), 0.8, 1.25);
    }
    base = med * weightFactor;
    notes.push(
      basis === "categoria+material"
        ? `Mediana de ${pool.length} producto${pool.length === 1 ? "" : "s"} activo${pool.length === 1 ? "" : "s"} de la misma categoría y material.`
        : `Pocos comparables del mismo material (${sameBoth.length}): se usó la mediana de ${pool.length} producto${pool.length === 1 ? "" : "s"} de la categoría, corregida por el factor de material.`,
    );
    if (pool.length === 1) notes.push("Hay un solo comparable: la referencia es muy débil.");
    if (weightFactor !== 1) notes.push(`Ajuste por peso: ×${weightFactor.toFixed(2)}.`);
    notes.push("Son precios de tu propia tienda, no datos de mercado ni de competidores.");
  } else if (basis === "precio-actual") {
    base = current as number;
    med = base;
    notes.push("No hay otros productos activos en la categoría: se mantiene el precio actual como referencia.");
  } else {
    notes.push("No hay comparables ni precio actual: no podemos sugerir un precio.");
  }

  const suggested = base > 0 ? roundNearest(base, params.rounding) : 0;
  let premium = suggested > 0 ? roundNearest(suggested * (1 + params.premiumUplift), params.rounding) : 0;
  if (suggested > 0 && premium <= suggested) premium = nextAbove(suggested, params.rounding);

  const result: PriceSuggestion = {
    suggested,
    minimum: null,
    premium,
    confidence: "baja",
    mode: "referencia",
    breakdown: suggested > 0 ? [{ key: "reference", label: "Referencia de tu catálogo (mediana)", kind: "subtotal", amount: Math.round(med) }, ...(weightFactor !== 1 ? [{ key: "weight", label: "Ajuste por peso", kind: "fee" as const, percent: weightFactor - 1 }] : []), { key: "total", label: "Precio sugerido (con IVA)", kind: "total" as const, amount: suggested }] : [],
    notes,
    reference: { basis, count: pool.length, median: Math.round(med), weightFactor },
  };
  return withDelta(result, current);
}

/* ——— estado para semáforos ——— */

export type MarginBand = "bajo-minimo" | "entre" | "sobre-objetivo" | "sin-dato";

/**
 * Banda del precio actual respecto de la sugerencia (misma vara para colores, filtros y alertas):
 * bajo el precio mínimo → «bajo-minimo»; entre el mínimo y el sugerido → «entre»; en o sobre el sugerido → «sobre-objetivo».
 * Sin costo no hay margen que evaluar → «sin-dato».
 */
export function marginBand(price: number, s: PriceSuggestion): MarginBand {
  if (s.mode !== "costo" || s.minimum === null || !(price > 0)) return "sin-dato";
  if (price < s.minimum) return "bajo-minimo";
  if (price < s.suggested) return "entre";
  return "sobre-objetivo";
}

export type PriceLight = "rojo" | "amarillo" | "verde" | "gris";

const lightOf: Record<MarginBand, PriceLight> = { "bajo-minimo": "rojo", entre: "amarillo", "sobre-objetivo": "verde", "sin-dato": "gris" };

/** Semáforo del precio actual: rojo bajo el mínimo, amarillo bajo el sugerido, verde en o sobre el sugerido, gris sin costo. */
export function priceLight(price: number, s: PriceSuggestion): PriceLight {
  return lightOf[marginBand(price, s)];
}
