import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CampaignCatalog } from "@/components/campaign/campaign-banner";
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
 * Página de una campaña (/black-friday, /navidad…): el banner y, debajo, todas las joyas con su precio rebajado.
 * Cada ruta solo existe mientras SU campaña está vigente: con otra campaña en curso lleva a esa, y sin campaña a
 * todas las joyas.
 */
export async function campaignMetadata(path: `/${string}`, fallbackTitle: string): Promise<Metadata> {
  const campaign = await getActiveCampaign();
  if (!campaign || campaign.path !== path) {
    return pageMetadata({ title: fallbackTitle, description: site.description, path, noindex: true });
  }
  const copy = campaignCopy(campaign);
  return pageMetadata({
    title: `${campaign.name}: ${copy.claim.toLowerCase()}`,
    description: `${campaign.name} en ${site.name}: ${copy.claim.toLowerCase()}, ${copy.until.toLowerCase()}. ${copy.gifts}: cada joya llega en su caja de regalo y la rebaja se aplica sola en tu bolsa.`,
    path,
  });
}

export async function CampaignPage({ path }: { path: `/${string}` }) {
  const [campaign, settings, products, signature, second] = await Promise.all([
    getActiveCampaign(),
    getStoreSettings(),
    getProducts(),
    getProduct(SIGNATURE_SLUG),
    getProduct(SECOND_SLUG),
  ]);
  if (!campaign) redirect("/joyas");
  if (campaign.path !== path) redirect(campaign.path);

  const copy = campaignCopy(campaign);
  const onSale = products.filter((product) => product.promo);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${campaign.name}: ${copy.claim}`,
    description: copy.terms,
    url: absoluteUrl(path),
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
