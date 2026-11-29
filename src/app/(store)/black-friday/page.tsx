import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CAMPAIGN_PATH, CampaignCatalog } from "@/components/campaign/campaign-banner";
import { CampaignHero } from "@/components/campaign/campaign-hero";
import { campaignCopy } from "@/components/campaign/copy";
import { JsonLd } from "@/components/content/json-ld";
import { pageMetadata } from "@/components/content/page-metadata";
import { heroScenes } from "@/components/home/hero";
import { productHref } from "@/lib/catalog";
import { getActiveCampaign, getProduct, getProducts, getStoreSettings } from "@/lib/data";
import { absoluteUrl } from "@/lib/seo";
import { site } from "@/lib/site";

// Mismas joyas de portada que el inicio (foto y video de la modelo, solo en escritorio).
const SIGNATURE_SLUG = "collar-corazon-de-miel";
const SECOND_SLUG = "collar-gota-aurora";

/**
 * Página de la campaña (/black-friday): el banner y, debajo, todas las joyas con su precio rebajado.
 * Solo existe mientras hay una campaña vigente; fuera de ese plazo lleva a todas las joyas.
 */
export async function generateMetadata(): Promise<Metadata> {
  const campaign = await getActiveCampaign();
  if (!campaign) {
    return pageMetadata({ title: "Black Friday", description: site.description, path: CAMPAIGN_PATH, noindex: true });
  }
  const copy = campaignCopy(campaign);
  return pageMetadata({
    title: `${campaign.name}: ${copy.claim.toLowerCase()}`,
    description: `${campaign.name} en ${site.name}: ${copy.claim.toLowerCase()}, ${copy.until.toLowerCase()}. ${copy.gifts}: cada joya llega en su caja de regalo y la rebaja se aplica sola en tu bolsa.`,
    path: CAMPAIGN_PATH,
  });
}

export default async function CampaignPage() {
  const [campaign, settings, products, signature, second] = await Promise.all([
    getActiveCampaign(),
    getStoreSettings(),
    getProducts(),
    getProduct(SIGNATURE_SLUG),
    getProduct(SECOND_SLUG),
  ]);
  if (!campaign) redirect("/joyas");

  const copy = campaignCopy(campaign);
  const onSale = products.filter((product) => product.promo);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${campaign.name}: ${copy.claim}`,
    description: copy.terms,
    url: absoluteUrl(CAMPAIGN_PATH),
    inLanguage: "es-CL",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: onSale.length,
      itemListElement: onSale.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absoluteUrl(productHref(product)),
        name: product.name,
      })),
    },
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <CampaignHero
        campaign={campaign}
        scenes={heroScenes(signature, second)}
        freeShippingThreshold={settings.freeShippingThreshold}
        heading={`${campaign.name} en ${site.name}`}
      />
      <CampaignCatalog campaign={campaign} products={products} />
    </>
  );
}
