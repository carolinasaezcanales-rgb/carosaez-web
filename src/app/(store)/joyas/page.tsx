import type { Metadata } from "next";
import { Suspense } from "react";
import { CampaignStrip } from "@/components/campaign/campaign-strip";
import { JsonLd } from "@/components/content/json-ld";
import { ShopExplorer } from "@/components/shop/shop-explorer";
import { ShopStatic } from "@/components/shop/shop-static";
import { categories, productHref, type Product } from "@/lib/catalog";
import { getActiveCampaign, getProducts } from "@/lib/data";
import { photos } from "@/lib/images";
import { absoluteUrl, clip, DESCRIPTION_MAX, pageAlternates } from "@/lib/seo";
import { site } from "@/lib/site";

const title = "Joyas de plata 925 y acero quirúrgico";

/** Descripción con las categorías que hoy tienen joyas: no promete pulseras ni anillos antes de que existan. */
function describe(products: Product[]) {
  const stocked = new Set<string>(products.map((product) => product.category));
  const names = categories.filter((category) => stocked.has(category.slug)).map((category) => category.name.toLowerCase());
  const list = names.length > 0 ? new Intl.ListFormat("es", { type: "conjunction" }).format(names) : "joyas";
  const lead = list.charAt(0).toUpperCase() + list.slice(1);
  return clip(
    `${lead} en plata 925, baño de oro 18k y acero quirúrgico hipoalergénico, con caja de regalo y envíos a todo Chile.`,
    DESCRIPTION_MAX,
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const description = describe(await getProducts());
  return {
    // Canónica única: los filtros (?categoria=, ?q=…) no se indexan; las categorías tienen su propia página.
    title: { absolute: `${title} | ${site.shortName}` },
    description,
    alternates: pageAlternates("/joyas"),
    openGraph: {
      type: "website",
      locale: site.locale,
      siteName: site.name,
      url: "/joyas",
      title: `${title} | ${site.shortName}`,
      description,
      images: [
        {
          url: photos.heroMain.src,
          width: photos.heroMain.width,
          height: photos.heroMain.height,
          alt: "Joyas Caro Sáez en plata 925 y baño de oro",
        },
      ],
    },
  };
}

export default async function JoyasPage() {
  const [products, campaign] = await Promise.all([getProducts(), getActiveCampaign()]);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: title,
    description: describe(products),
    url: absoluteUrl("/joyas"),
    inLanguage: "es-CL",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: products.length,
      itemListElement: products.map((product, index) => ({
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
      {campaign && <CampaignStrip campaign={campaign} />}
      {/* El explorador lee la URL (nuqs → useSearchParams) y solo se arma en el cliente: va dentro de Suspense
          con el catálogo completo renderizado en el servidor como fallback (H1, categorías y fichas en el HTML). */}
      <Suspense fallback={<ShopStatic products={products} />}>
        <ShopExplorer products={products} />
      </Suspense>
    </>
  );
}
