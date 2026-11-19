import { site } from "@/lib/site";
import type { CampaignBlock, CampaignContent, ProductBlockItem } from "./types";

/**
 * Adapta un ítem de carosaez-campaigns a contenido de plantilla. Acepta:
 *  - formato por bloques: `{ subject, preheader?, eyebrow?, headline?, blocks: CampaignBlock[] }`
 *    (directo, o anidado en `content`);
 *  - formato simple del repositorio: `{ subject, preheader?, body, ctaLabel?, ctaUrl? }`,
 *    con extras opcionales `headline`, `eyebrow`, `heroImage`, `products: ProductBlockItem[]`.
 */
export function campaignToContent(item: Record<string, unknown>): CampaignContent {
  const src = (item.content && typeof item.content === "object" ? { ...item, ...(item.content as object) } : item) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);
  const subject = str(src.subject) ?? `Novedades de ${site.name}`;

  if (Array.isArray(src.blocks)) {
    return { subject, preheader: str(src.preheader), eyebrow: str(src.eyebrow), headline: str(src.headline), blocks: src.blocks as CampaignBlock[] };
  }

  const blocks: CampaignBlock[] = [];
  const hero = str(src.heroImage);
  if (hero) blocks.push({ type: "image", src: hero, alt: str(src.headline) ?? subject });
  const body = str(src.body);
  if (body) blocks.push({ type: "text", body, align: "center" });
  if (Array.isArray(src.products) && src.products.length) blocks.push({ type: "products", title: str(src.productsTitle), items: src.products as ProductBlockItem[] });
  const href = str(src.ctaUrl);
  if (href) blocks.push({ type: "button", label: str(src.ctaLabel) ?? "Ver más", href });
  return { subject, preheader: str(src.preheader), eyebrow: str(src.eyebrow), headline: str(src.headline) ?? subject, blocks };
}
