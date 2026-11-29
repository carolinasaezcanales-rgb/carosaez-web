/**
 * Precio que el SERVIDOR cobra por una joya mientras hay campaña vigente. Solo para Server Actions y
 * Route Handlers (lee el reloj): la vitrina usa `toProduct(…, at)` de `@/lib/catalog-adapter`.
 */
import { CHARGE_GRACE_MS, priceInCampaign, type CampaignPricing } from "@/lib/campaign";

export type ChargePrice = { unitPrice: number; promo: CampaignPricing | null };

/** Precio de venta vigente (con la rebaja de campaña si corresponde) de un producto guardado. */
export function chargePrice(product: { slug: string; price: number }): ChargePrice {
  const promo = priceInCampaign(product.slug, product.price, Date.now(), CHARGE_GRACE_MS);
  return { unitPrice: promo ? promo.price : product.price, promo };
}
