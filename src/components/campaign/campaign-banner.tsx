import { ArrowRight } from "lucide-react";
import { Sparkle } from "@/components/brand/sparkle";
import { campaignCopy } from "@/components/campaign/copy";
import { campaignTheme } from "@/components/campaign/theme";
import { ProductCard } from "@/components/product/product-card";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { Marquee } from "@/components/ui/marquee";
import type { PublicCampaign } from "@/lib/campaign";
import type { Product } from "@/lib/catalog";

/** Ancla del catálogo de la campaña (la usa la portada). La ruta de la página es `campaign.path`. */
export const CAMPAIGN_CATALOG_ID = "ofertas";

/** Todas las joyas rebajadas: primero las que tienen stock, de mayor a menor rebaja, con los sets de regalo adelante. */
function onSale(products: readonly Product[]) {
  return products
    .filter((product) => product.promo)
    .sort(
      (a, b) =>
        Number(b.stock > 0) - Number(a.stock > 0) ||
        (b.promo?.percent ?? 0) - (a.promo?.percent ?? 0) ||
        Number(b.category === "sets") - Number(a.category === "sets") ||
        b.price - a.price,
    );
}

/**
 * Catálogo de la campaña bajo la portada: una cinta con los mensajes de la campaña y TODAS las joyas con su
 * precio rebajado, más las condiciones de la promoción. Va en la portada y en la página de la campaña.
 * Server Component.
 */
export function CampaignCatalog({ campaign, products }: { campaign: PublicCampaign; products: readonly Product[] }) {
  const copy = campaignCopy(campaign);
  const theme = campaignTheme(campaign.theme);
  const jewels = onSale(products);
  const ribbon = [campaign.name, `Hasta ${campaign.maxPercent}% de descuento`, copy.gifts, copy.until, "Sin códigos: la rebaja se aplica sola"];

  return (
    <section aria-labelledby="campana-catalogo">
      {/* El dorado va en el envoltorio: la cinta desvanece solo el texto en los bordes, no el fondo. */}
      <div className={theme.ribbon}>
        <Marquee duration={46} className="py-3" trackClassName="gap-8 pr-8 md:gap-12 md:pr-12">
          {ribbon.map((message) => (
            <span key={message} className="flex items-center gap-8 text-[0.625rem] font-semibold tracking-[0.28em] whitespace-nowrap uppercase md:gap-12">
              {message}
              <Sparkle className={`size-2.5 ${theme.ribbonSparkle}`} />
            </span>
          ))}
        </Marquee>
      </div>

      {jewels.length > 0 && (
        // `scroll-mt`: el encabezado queda fijo arriba; el ancla deja el título a la vista.
        <div id={CAMPAIGN_CATALOG_ID} className="scroll-mt-24 bg-sand/55 lg:scroll-mt-40">
          <Container className="py-14 md:py-20">
            <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
              <div>
                <p className="eyebrow flex items-center gap-3 text-[0.625rem] text-taupe">
                  <Sparkle className="size-2.5 text-gold" />
                  {campaign.name} · {jewels.length} joyas
                </p>
                <h2 id="campana-catalogo" className="mt-4 font-serif text-display-md text-ink">
                  Toda la tienda, <em className="text-bronze">rebajada</em>
                </h2>
                <p className="mt-4 max-w-xl text-[0.9375rem] leading-relaxed text-taupe">
                  {copy.gifts}: cada joya llega en su caja de regalo y el precio rebajado ya es el que pagas.
                </p>
              </div>
              <ButtonLink href="/joyas" variant="ghost" size="sm" className="px-0">
                Filtrar por categoría
                <ArrowRight strokeWidth={1.3} />
              </ButtonLink>
            </div>

            <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-12 md:grid-cols-3 md:gap-x-6 md:gap-y-14 lg:grid-cols-4">
              {jewels.map((product, index) => (
                <li key={product.slug}>
                  {/* La portada repite joyas en otras secciones: sin morph para no duplicar nombres de View Transition. */}
                  <ProductCard
                    product={product}
                    morph={false}
                    priority={index < 4}
                    sizes="(min-width: 1280px) 22vw, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
                  />
                </li>
              ))}
            </ul>

            <p className="mt-14 max-w-3xl border-t border-line pt-5 text-[0.6875rem] leading-relaxed text-taupe">{copy.terms}</p>
          </Container>
        </div>
      )}
    </section>
  );
}
