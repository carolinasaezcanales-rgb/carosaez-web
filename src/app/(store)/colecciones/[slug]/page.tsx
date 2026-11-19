import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/content/json-ld";
import { CollectionHero } from "@/components/collections/collection-hero";
import { CollectionStory } from "@/components/collections/collection-story";
import { OtherCollections } from "@/components/collections/other-collections";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { ProductCard } from "@/components/product/product-card";
import { SectionHeading } from "@/components/ui/section-heading";
import { productHref } from "@/lib/catalog";
import { getCollectionWithProducts, getCollections, getProducts } from "@/lib/data";
import { collectionSeo, pageAlternates } from "@/lib/seo";
import { site } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

/**
 * Las 3 colecciones se prerenderizan completas con generateStaticParams. Se lee
 * `params` fuera de Suspense a propósito para que un slug desconocido responda
 * con un 404 real (notFound() antes de empezar el streaming), así que esta ruta
 * se excluye de la validación de navegación instantánea.
 */
export const instant = false;

export async function generateStaticParams() {
  const collections = await getCollections();
  return collections.map((collection) => ({ slug: collection.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCollectionWithProducts(slug);
  if (!data) return { title: "Colección no encontrada", robots: { index: false } };

  const { collection, products } = data;
  const { title, description } = collectionSeo(collection);
  const path = `/colecciones/${collection.slug}`;
  return {
    title: { absolute: title },
    description,
    alternates: pageAlternates(path),
    // Una colección sin joyas activas no debe indexarse (tampoco entra al sitemap).
    robots:
      products.length > 0
        ? { index: true, follow: true, googleBot: { "max-image-preview": "large" } }
        : { index: false, follow: true },
    openGraph: {
      type: "website",
      locale: site.locale,
      siteName: site.name,
      url: path,
      title,
      description,
      images: [
        {
          url: collection.image.src,
          width: collection.image.width,
          height: collection.image.height,
          alt: `Colección ${collection.name} de ${site.name}`,
        },
      ],
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function CollectionPage({ params }: Props) {
  const { slug } = await params;
  const [data, collections, allProducts] = await Promise.all([
    getCollectionWithProducts(slug),
    getCollections(),
    getProducts(),
  ]);
  if (!data) notFound();

  const { collection, products } = data;
  const sorted = [...products].sort(
    (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || b.reviewCount - a.reviewCount,
  );
  const fromPrice = Math.min(...products.map((product) => product.price));
  const others = collections.filter((candidate) => candidate.slug !== collection.slug);
  const counts = Object.fromEntries(
    collections.map((candidate) => [
      candidate.slug,
      allProducts.filter((product) => product.collection === candidate.slug).length,
    ]),
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `Colección ${collection.name}`,
    description: collection.description,
    inLanguage: "es-CL",
    url: new URL(`/colecciones/${collection.slug}`, site.url).toString(),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: sorted.length,
      itemListElement: sorted.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: new URL(productHref(product), site.url).toString(),
        name: product.name,
      })),
    },
  };

  return (
    <>
      <CollectionHero collection={collection} count={products.length} fromPrice={fromPrice} />
      <CollectionStory collection={collection} products={products} />

      <section id="joyas" aria-labelledby="joyas-titulo" className="scroll-mt-24 border-t border-line pt-24 pb-28 md:pt-32 md:pb-36">
        <div className="container-luxe">
          <SectionHeading
            align="left"
            eyebrow={`${products.length} piezas · ${collection.eyebrow}`}
            title={
              <span id="joyas-titulo">
                Las joyas de <em className="text-bronze">{collection.name}</em>
              </span>
            }
            action={
              <Link
                href={`/joyas?coleccion=${collection.slug}`}
                className="eyebrow inline-flex items-center gap-2 text-[0.625rem] text-ink link-underline"
              >
                Filtrar en la tienda <ArrowRight aria-hidden strokeWidth={1.25} className="size-3" />
              </Link>
            }
          />
          <Stagger
            as="ul"
            className="mt-14 flex flex-wrap justify-center gap-x-4 gap-y-12 md:mt-20 md:gap-x-6 md:gap-y-16"
          >
            {sorted.map((product) => (
              <StaggerItem
                as="li"
                key={product.slug}
                className="w-[calc((100%-1rem)/2)] md:w-[calc((100%-3rem)/3)] xl:w-[calc((100%-4.5rem)/4)]"
              >
                <ProductCard
                  product={product}
                  sizes="(min-width: 1536px) 340px, (min-width: 1280px) 23vw, (min-width: 768px) 31vw, 46vw"
                />
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      <OtherCollections collections={others} counts={counts} />

      <JsonLd data={jsonLd} />
    </>
  );
}
