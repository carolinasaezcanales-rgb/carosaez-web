import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { CollectionStory } from "@/components/pdp/collection-story";
import { lowerFirst, PDP_END_ID } from "@/components/pdp/content";
import { ProductGallery, type GallerySlide } from "@/components/pdp/product-gallery";
import { ProductInfo } from "@/components/pdp/product-info";
import { ProductJsonLd } from "@/components/pdp/product-json-ld";
import { RecentlyViewed } from "@/components/pdp/recently-viewed";
import { StickyAside } from "@/components/pdp/sticky-aside";
import { ProductCard, productTransitionName } from "@/components/product/product-card";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { getMaterial, productHref } from "@/lib/catalog";
import { getCategories, getCollections, getProduct, getProducts, getRelatedProducts, getStoreSettings } from "@/lib/data";
import { TrackOnMount } from "@/components/analytics/track-on-mount";
import { photos } from "@/lib/images";
import { pageAlternates, productDescription, productTitle } from "@/lib/seo";
import { commerce, site } from "@/lib/site";

/**
 * Todas las joyas se prerenderizan completas con generateStaticParams. `params`
 * se lee fuera de Suspense a propósito: así la navegación desde una ProductCard
 * hace commit de la ficha completa en un solo paso (la foto principal "morfea"
 * desde la tarjeta con View Transitions) y un slug desconocido responde con un
 * 404 real. Por eso la ruta se excluye de la validación de navegación instantánea.
 */
export const instant = false;

type ProductPageProps = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const products = await getProducts();
  return products.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const path = productHref(product);
  // Título y descripción únicos por ficha (≤ 60 / ≤ 155 caracteres), con intención de búsqueda.
  const title = productTitle(product);
  const description = productDescription(product);
  const images = [...new Set(product.images.map((image) => image.src))].slice(0, 4);

  return {
    title: { absolute: title },
    description,
    alternates: pageAlternates(path),
    robots: { index: true, follow: true, googleBot: { "max-image-preview": "large" } },
    openGraph: {
      type: "website",
      locale: site.locale,
      siteName: site.name,
      url: path,
      title,
      description,
      images: images.map((src) => ({ url: src, alt: product.name })),
    },
    twitter: { card: "summary_large_image", title, description, images: images.slice(0, 1) },
    other: {
      "product:price:amount": String(product.price),
      "product:price:currency": commerce.currency,
      "product:availability": product.stock > 0 ? "in stock" : "out of stock",
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const [related, categories, collections, settings] = await Promise.all([
    getRelatedProducts(product.slug, 4),
    getCategories(),
    getCollections(),
    getStoreSettings(),
  ]);
  const category = categories.find((item) => item.slug === product.category);
  const collection = collections.find((item) => item.slug === product.collection);
  const material = getMaterial(product.material);
  const url = new URL(productHref(product), site.url).toString();

  const slides: GallerySlide[] = [
    {
      image: product.images[0],
      alt: material ? `${product.name} en ${lowerFirst(material.name)}` : product.name,
    },
    { image: product.images[1], alt: `${product.name}, vista de detalle` },
    // Fotos adicionales de la galería (admin / generadas): se muestran todas, no solo las dos primeras.
    ...product.images.slice(2).map((image, index) => ({ image, alt: `${product.name}, imagen ${index + 3}` })),
    // La foto de caja de referencia solo acompaña a productos con las dos fotos originales.
    ...(product.images.length > 2
      ? []
      : [
          {
            image: photos.editorialPackaging,
            alt: "Caja Caro Sáez, funda marfil con el logo en dorado y sobre de gamuza: así llega cada joya",
            caption: { eyebrow: "Así llega tu joya", title: "En nuestra caja firma, lista para regalar." },
            focus: "72% 50%",
          },
        ]),
  ];

  return (
    <>
      <ProductJsonLd
        product={product}
        category={category}
        material={material}
        freeShippingThreshold={settings.freeShippingThreshold}
        standardShippingPrice={settings.flatShippingPrice && settings.flatShippingPrice > 0 ? settings.flatShippingPrice : undefined}
      />

      <article className="pb-20 lg:pb-28">
        <Container>
          <Breadcrumbs
            className="py-3.5 sm:py-5 lg:pt-8 lg:pb-9"
            items={[
              { label: "Inicio", href: "/" },
              { label: "Joyas", href: "/joyas" },
              ...(category ? [{ label: category.name, href: `/joyas/categoria/${category.slug}` }] : []),
              { label: product.name },
            ]}
          />

          <div className="grid gap-y-6 sm:gap-y-9 lg:grid-cols-12 lg:items-start lg:gap-x-12 xl:gap-x-20">
            <ProductGallery
              key={product.slug}
              slides={slides}
              productName={product.name}
              transitionName={productTransitionName(product.slug)}
              promo={product.promo}
              className="max-lg:-mx-[clamp(1.25rem,4vw,3.5rem)] lg:col-span-7"
            />

            <StickyAside className="lg:col-span-5">
              <ProductInfo product={product} collection={collection} material={material} url={url} />
            </StickyAside>
          </div>
        </Container>
      </article>

      {related.length > 0 && (
        <section aria-labelledby="completa-tu-look" className="border-t border-line py-20 md:py-28">
          <Container>
            <SectionHeading
              eyebrow="Combínala con"
              title={
                <span id="completa-tu-look">
                  Completa tu <em className="text-bronze">look</em>
                </span>
              }
              description="Piezas pensadas para llevarse juntas, de la misma familia de diseño."
              ornament
            />
            <Stagger className="mt-14 grid grid-cols-2 gap-x-4 gap-y-12 md:mt-16 md:grid-cols-4 md:gap-x-6">
              {related.map((item) => (
                <StaggerItem key={item.slug}>
                  <ProductCard product={item} sizes="(min-width: 768px) 25vw, 50vw" />
                </StaggerItem>
              ))}
            </Stagger>
          </Container>
        </section>
      )}

      {collection && <CollectionStory collection={collection} />}

      <TrackOnMount event="view_item" items={[{ slug: product.slug, name: product.name, price: product.price, category: product.category }]} />

      <RecentlyViewed key={product.slug} slug={product.slug} exclude={related.map((item) => item.slug)} />

      <div id={PDP_END_ID} aria-hidden className="h-px" />
    </>
  );
}
