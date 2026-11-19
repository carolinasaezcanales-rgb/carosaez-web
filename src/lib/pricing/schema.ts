import { z } from "zod";
import { CATEGORY_LABELS, MATERIAL_LABELS } from "./params";

const rate = (label: string, max = 0.95) =>
  z.number({ error: `Ingresa ${label}` }).min(0, `${label}: no puede ser negativo`).max(max, `${label}: máximo ${Math.round(max * 100)} %`);
const factor = z.number({ error: "Ingresa un factor" }).min(0.5, "Mínimo 0,50").max(2, "Máximo 2,00");

/** Valida los parámetros de precios (servidor y navegador). Los factores aceptan cualquier clave: los desconocidos se conservan. */
export const pricingParamsSchema = z
  .object({
    vatRate: rate("el IVA", 0.5),
    targetMargin: rate("el margen objetivo", 0.9),
    minMargin: rate("el margen mínimo", 0.9),
    premiumUplift: rate("el escalón premium", 2),
    paymentFeeRate: rate("la comisión", 0.2),
    returnsRate: rate("la provisión de devoluciones", 0.3),
    freeShippingRate: rate("la absorción de envío", 0.3),
    boxCost: z.number({ error: "Ingresa el costo de la caja" }).int("Usa un monto entero").min(0).max(100_000),
    labelCost: z.number({ error: "Ingresa el costo de la etiqueta" }).int("Usa un monto entero").min(0).max(100_000),
    bagCost: z.number({ error: "Ingresa el costo de la bolsa" }).int("Usa un monto entero").min(0).max(100_000),
    vatRecoverable: z.boolean(),
    materialFactors: z.record(z.string(), factor),
    categoryFactors: z.record(z.string(), factor),
    rounding: z.object({
      enabled: z.boolean(),
      endingHigh: z.number().int().min(0).max(999),
      endingLow: z.number().int().min(0).max(999),
      lowBelow: z.number().int().min(0).max(1_000_000),
    }),
    referenceMinComparables: z.number().int().min(1).max(20),
    weightElasticity: z.number().min(0).max(1),
    reviewed: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.minMargin > v.targetMargin) {
      ctx.addIssue({ code: "custom", path: ["minMargin"], message: "El margen mínimo no puede superar al objetivo" });
    }
    const load = v.paymentFeeRate + v.returnsRate + v.freeShippingRate + v.targetMargin * 1.1;
    if (load >= 0.95) {
      ctx.addIssue({ code: "custom", path: ["targetMargin"], message: "Margen + comisión + devoluciones + envío no pueden sumar casi 100 %" });
    }
  });

export const KNOWN_MATERIALS = Object.keys(MATERIAL_LABELS);
export const KNOWN_CATEGORIES = Object.keys(CATEGORY_LABELS);
