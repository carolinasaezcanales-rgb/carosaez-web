import { commerce } from "@/lib/site";
import { editorPricing } from "@/server/admin/pricing";
import { getSettings } from "@/server/repos/settings";
import { catalogChoices } from "./choices";

/** Datos comunes del editor de productos (selectores, reglas comerciales, umbral de stock). */
export async function editorSupport() {
  const [choices, settings, pricing] = await Promise.all([catalogChoices(), getSettings(), editorPricing()]);
  return {
    pricing,
    ...choices,
    commerce: {
      freeShippingThreshold: settings.freeShippingThreshold,
      installments: commerce.installments,
      returnDays: commerce.returnDays,
    },
    lowStockThreshold: settings.lowStockThreshold,
  };
}
