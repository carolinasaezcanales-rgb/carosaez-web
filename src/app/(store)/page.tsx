import type { Metadata } from "next";
import { CampaignCatalog } from "@/components/campaign/campaign-banner";
import { CampaignHero } from "@/components/campaign/campaign-hero";
import { BrandConcept } from "@/components/home/brand-concept";
import { BrandMessage } from "@/components/home/brand-message";
import { CategoryShowcase } from "@/components/home/category-showcase";
import { CollectionsShowcase } from "@/components/home/collections-showcase";
import { Favorites } from "@/components/home/favorites";
import { GiftExperience } from "@/components/home/gift-experience";
import { GuidesTeaser } from "@/components/home/guides-teaser";
import { Hero, heroScenes } from "@/components/home/hero";
import { InstagramMosaic } from "@/components/home/instagram-mosaic";
import { LumaBanner } from "@/components/home/luma-banner";
import { Spotlight } from "@/components/home/spotlight";
import { ValuesBar } from "@/components/home/values-bar";
import type { CategorySlug } from "@/lib/catalog";
import {
  getActiveCampaign,
  getFeaturedProducts,
  getCategories,
  getCollections,
  getNewArrivals,
  getProduct,
  getProducts,
  getStoreSettings,
} from "@/lib/data";
import { pageAlternates } from "@/lib/seo";
import { site } from "@/lib/site";

// Pieza firma de la portada (hotspot del hero y vitrina): sale del ranking de ganancia esperada por 1.000 visitas.
const SIGNATURE_SLUG = "collar-corazon-de-miel";
// Segunda escena de la portada (modelo joven, video propio).
const SECOND_SLUG = "collar-gota-aurora";

export const metadata: Metadata = {
  title: { absolute: `${site.name} · Joyas de acero quirúrgico y plata 925` },
  description:
    "Joyas que te acompañan en todas tus historias: plata 925, baño de oro 18k y acero quirúrgico hipoalergénico. Para regalar, con envío a todo Chile.",
  alternates: pageAlternates("/"),
};

export default async function HomePage() {
  const [campaign, settings, categories, collections, products, featured, newArrivals, signature, second] = await Promise.all([
    getActiveCampaign(),
    getStoreSettings(),
    getCategories(),
    getCollections(),
    getProducts(),
    getFeaturedProducts(),
    getNewArrivals(8),
    getProduct(SIGNATURE_SLUG),
    getProduct(SECOND_SLUG),
  ]);

  const counts = Object.fromEntries(
    categories.map((category) => [
      category.slug,
      products.filter((product) => product.category === category.slug).length,
    ]),
  ) as Record<CategorySlug, number>;

  // «Selección de la casa»: las destacadas por el cálculo de la portada, de mayor a menor valor, con los
  // collares más valiosos intercalados entre kits y aros para que la vitrina se vea variada.
  const byValue = (a: (typeof products)[number], b: (typeof products)[number]) => b.price - a.price;
  const necklaces = products.filter((product) => product.category === "collares").sort(byValue).slice(0, 4);
  const others = [...featured].filter((product) => product.category !== "collares").sort(byValue);
  const selection = Array.from({ length: 4 }, (_, i) => [necklaces[i], others[i]])
    .flat()
    .filter((product): product is (typeof products)[number] => Boolean(product));
  // Las categorías sin joyas (por ahora pulseras y anillos) no se muestran en la portada.
  const visibleCategories = categories.filter((category) => counts[category.slug] > 0);

  return (
    <>
      {/* Con campaña vigente (Black Friday, Navidad…) la portada entera es de la campaña; al terminar vuelve sola la habitual. */}
      {campaign ? (
        <>
          <CampaignHero campaign={campaign} scenes={heroScenes(signature, second)} freeShippingThreshold={settings.freeShippingThreshold} />
          <CampaignCatalog campaign={campaign} products={products} />
        </>
      ) : (
        <Hero signature={signature} second={second} />
      )}
      <ValuesBar />
      <CategoryShowcase categories={visibleCategories} counts={counts} />
      <CollectionsShowcase collections={collections} />
      <Favorites selection={selection} newArrivals={newArrivals} />
      <LumaBanner />
      <BrandConcept />
      {signature && <Spotlight product={signature} />}
      <GiftExperience />
      <GuidesTeaser />
      <BrandMessage />
      <InstagramMosaic />
    </>
  );
}
