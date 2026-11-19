/**
 * Parámetros editables de la política de precios (módulo isomórfico, sin dependencias de servidor).
 *
 * Todo número que usa el motor sale de aquí y se puede cambiar en Admin → Ajustes → Política de precios.
 * Los valores por defecto son SUPUESTOS razonables para una joyería chilena, no datos de mercado:
 * la dueña debe revisarlos (especialmente la comisión, según su contrato con Transbank).
 *
 * Las tasas se guardan como fracciones (0,19 = 19 %) y los montos como pesos chilenos enteros.
 */

export type PsychologicalRounding = {
  enabled: boolean;
  /** Terminación para precios desde `lowBelow` (24.990 → 990). */
  endingHigh: number;
  /** Terminación para precios bajo `lowBelow` (9.490 → 490). También se admite `endingHigh` en ese tramo. */
  endingLow: number;
  /** Bajo este monto se usan ambas terminaciones (490 y 990). */
  lowBelow: number;
};

export type PricingParams = {
  /** IVA incluido en el precio de venta. */
  vatRate: number;
  /** Margen bruto objetivo sobre el precio NETO (sin IVA). */
  targetMargin: number;
  /** Margen mínimo aceptable: bajo este nivel se alerta. Sobre el precio neto. */
  minMargin: number;
  /** Escalón del precio «premium» sobre el sugerido. */
  premiumUplift: number;
  /** Comisión de medios de pago (sobre el neto). Revisa tu contrato con Transbank. */
  paymentFeeRate: number;
  /** Provisión para devoluciones y cambios (sobre el neto). */
  returnsRate: number;
  /** Parte del precio que absorbe el despacho gratis (sobre el neto). 0 % = el cliente paga el envío. */
  freeShippingRate: number;
  /** Embalaje POR UNIDAD (CLP): caja firma de cada pieza. */
  boxCost: number;
  /** Embalaje POR UNIDAD (CLP): etiqueta de cada pieza. */
  labelCost: number;
  /** Embalaje POR PEDIDO (CLP): bolsa de papel kraft. En un pedido de N unidades toca bolsa/N por unidad (la sugerencia unitaria usa N = 1). */
  bagCost: number;
  /**
   * true = tus costos llevan IVA recuperable (crédito fiscal): el costo neto = costo / (1 + IVA).
   * false (por defecto, criterio conservador) = el costo se trata como costo final, sin recuperar IVA.
   * Aplica al costo de compra y al embalaje.
   */
  vatRecoverable: boolean;
  /**
   * Factor de calidad por material. Se MULTIPLICA con el margen objetivo (no con el precio):
   * margen efectivo = margen objetivo × factor de material × factor de categoría.
   */
  materialFactors: Record<string, number>;
  /** Factor por categoría; se multiplica con el margen objetivo igual que el de material. */
  categoryFactors: Record<string, number>;
  rounding: PsychologicalRounding;
  /** Sin costo: mínimo de comparables (misma categoría y material) para usar ese grupo; si hay menos, solo categoría. */
  referenceMinComparables: number;
  /** Sin costo: sensibilidad del precio al peso (0 = ignora el peso; 0,35 = +100 % de peso → +27 % de precio). */
  weightElasticity: number;
  /** Se marca true cuando la dueña guarda la política: sube la confianza de las sugerencias con costo. */
  reviewed?: boolean;
};

export const MATERIAL_LABELS: Record<string, string> = {
  "acero-quirurgico": "Acero quirúrgico 316L",
  "plata-925": "Plata 925",
  "plata-925-bano-oro": "Plata 925 con baño de oro 18k",
};

export const CATEGORY_LABELS: Record<string, string> = {
  aros: "Aros",
  collares: "Collares",
  pulseras: "Pulseras",
  anillos: "Anillos",
  sets: "Sets y cajas regalo",
};

export const DEFAULT_PRICING_PARAMS: PricingParams = {
  vatRate: 0.19,
  targetMargin: 0.55,
  minMargin: 0.4,
  premiumUplift: 0.15,
  paymentFeeRate: 0.035,
  returnsRate: 0.02,
  freeShippingRate: 0,
  boxCost: 1200,
  labelCost: 300,
  bagCost: 500,
  vatRecoverable: false,
  materialFactors: { "acero-quirurgico": 1, "plata-925": 1.05, "plata-925-bano-oro": 1.1 },
  categoryFactors: { aros: 1, collares: 1, pulseras: 1, anillos: 1, sets: 1 },
  rounding: { enabled: true, endingHigh: 990, endingLow: 490, lowBelow: 12000 },
  referenceMinComparables: 3,
  weightElasticity: 0.35,
};

const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/**
 * Completa lo que falte con los valores por defecto (ajustes antiguos sin `pricing`, parámetros nuevos).
 * Siempre devuelve un objeto nuevo y completo.
 */
export function resolvePricing(partial?: Partial<PricingParams> | null): PricingParams {
  const d = DEFAULT_PRICING_PARAMS;
  const p = (partial ?? {}) as Partial<PricingParams>;
  return {
    vatRate: num(p.vatRate, d.vatRate),
    targetMargin: num(p.targetMargin, d.targetMargin),
    minMargin: num(p.minMargin, d.minMargin),
    premiumUplift: num(p.premiumUplift, d.premiumUplift),
    paymentFeeRate: num(p.paymentFeeRate, d.paymentFeeRate),
    returnsRate: num(p.returnsRate, d.returnsRate),
    freeShippingRate: num(p.freeShippingRate, d.freeShippingRate),
    boxCost: num(p.boxCost, d.boxCost),
    labelCost: num(p.labelCost, d.labelCost),
    bagCost: num(p.bagCost, d.bagCost),
    vatRecoverable: typeof p.vatRecoverable === "boolean" ? p.vatRecoverable : d.vatRecoverable,
    materialFactors: { ...d.materialFactors, ...(p.materialFactors ?? {}) },
    categoryFactors: { ...d.categoryFactors, ...(p.categoryFactors ?? {}) },
    rounding: {
      enabled: typeof p.rounding?.enabled === "boolean" ? p.rounding.enabled : d.rounding.enabled,
      endingHigh: num(p.rounding?.endingHigh, d.rounding.endingHigh),
      endingLow: num(p.rounding?.endingLow, d.rounding.endingLow),
      lowBelow: num(p.rounding?.lowBelow, d.rounding.lowBelow),
    },
    referenceMinComparables: num(p.referenceMinComparables, d.referenceMinComparables),
    weightElasticity: num(p.weightElasticity, d.weightElasticity),
    ...(p.reviewed ? { reviewed: true } : {}),
  };
}

/** Texto de ayuda por parámetro: de dónde sale cada número (se muestra en Ajustes y en el desglose). */
export const PARAM_HELP = {
  vatRate: "IVA vigente en Chile. El precio de venta ya lo incluye: el motor calcula primero el precio neto y luego le suma el IVA.",
  targetMargin: "Margen bruto que quieres ganar sobre el precio neto (sin IVA), después de comisión, devoluciones y envío. Es una decisión tuya, no un dato de mercado.",
  minMargin: "Piso de rentabilidad. Bajo este margen el producto se marca en rojo y el panel te avisa. El precio mínimo se calcula con este margen, sin factores de calidad.",
  premiumUplift: "Cuánto sube el precio «premium» respecto del sugerido (para ediciones limitadas o ventas con mayor valor percibido).",
  paymentFeeRate: "Comisión de Webpay/Transbank. Revisa tu contrato con Transbank: la tasa real depende de crédito/débito y se cobra sobre el total con IVA.",
  returnsRate: "Reserva para cambios y devoluciones (envíos de vuelta, productos que no se pueden revender). Ajústala con tu experiencia real.",
  freeShippingRate: "Parte del precio que absorbes si ofreces envío gratis. Por defecto 0 %: el cliente paga el despacho. Si mantienes envío gratis sobre cierto monto, ese envío lo absorbes tú.",
  boxCost: "Caja de cada pieza. Se suma al costo de cada unidad.",
  labelCost: "Etiqueta de cada pieza. Se suma al costo de cada unidad.",
  bagCost: "Bolsa de papel kraft: una por pedido. En un pedido de N piezas toca bolsa ÷ N por pieza; la sugerencia unitaria usa N = 1 (el caso más exigente).",
  vatRecoverable: "Apagado (conservador): tu costo se trata como costo final. Enciéndelo solo si facturas con crédito fiscal: entonces costo neto = costo ÷ 1,19.",
  materialFactors: "Multiplica el margen objetivo según el material: 1,05 sobre 55 % da 57,75 %. Sirve para cobrar más margen en materiales de mayor valor percibido.",
  categoryFactors: "Multiplica el margen objetivo según la categoría. Por defecto 1,00 en todas; cámbialo si, por ejemplo, los sets deben tener menos margen.",
  rounding: "El precio calculado se acerca al terminado más cercano (…990; …490 bajo $12.000). El mínimo siempre se redondea hacia arriba para no bajar del margen mínimo.",
  referenceMinComparables: "Sin costo no hay cálculo posible: se usa la mediana de precios de tus propios productos activos. Con menos comparables que este número se usa solo la categoría.",
  weightElasticity: "Sin costo, el precio de referencia se ajusta suavemente por peso respecto del peso típico de los comparables (acotado a −20 % / +25 %).",
} as const;

/** Embalaje por unidad en un pedido de `units` piezas: caja + etiqueta + bolsa ÷ N (N = 1 en la sugerencia unitaria). */
export function packagingPerUnit(p: PricingParams, units = 1): number {
  return p.boxCost + p.labelCost + p.bagCost / Math.max(1, units);
}

/** Pasa un costo de compra a costo neto efectivo según el interruptor de IVA recuperable. */
export function effectiveCost(amount: number, p: PricingParams): number {
  return p.vatRecoverable ? amount / (1 + p.vatRate) : amount;
}
