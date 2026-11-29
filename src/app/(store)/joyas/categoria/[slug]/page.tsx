import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CampaignStrip } from "@/components/campaign/campaign-strip";
import { JsonLd } from "@/components/content/json-ld";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { ProductCard } from "@/components/product/product-card";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { productHref } from "@/lib/catalog";
import { getActiveCampaign, getCategories, getProducts } from "@/lib/data";
import { guideForCategory, guideHref } from "@/lib/guides";
import { absoluteUrl, categorySeo, pageAlternates } from "@/lib/seo";
import { site } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

/**
 * Páginas de categoría indexables (`/joyas/categoria/aros`…): título, descripción y canónica propios.
 * El explorador `/joyas?categoria=` es un filtro (canónica `/joyas`) y no entra al sitemap.
 * Se prerenderizan todas las categorías del catálogo editorial; una categoría sin joyas activas responde
 * con `noindex` y no aparece en el sitemap. `params` se lee fuera de Suspense para devolver un 404 real.
 */
export const instant = false;

export async function generateStaticParams() {
  const categories = await getCategories();
  return categories.map((category) => ({ slug: category.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const category = (await getCategories()).find((item) => item.slug === slug);
  if (!category) notFound();

  const products = (await getProducts()).filter((product) => product.category === category.slug);
  if (products.length === 0) notFound();
  const { title, description } = categorySeo(category);
  const path = `/joyas/categoria/${category.slug}`;
  const image = products[0]?.images[0] ?? category.image;

  return {
    title: { absolute: title },
    description,
    alternates: pageAlternates(path),
    robots: products.length > 0 ? { index: true, follow: true, googleBot: { "max-image-preview": "large" } } : { index: false, follow: true },
    openGraph: {
      type: "website",
      locale: site.locale,
      siteName: site.name,
      url: path,
      title,
      description,
      images: [{ url: image.src, width: image.width, height: image.height, alt: category.name }],
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  const [categories, allProducts, campaign] = await Promise.all([getCategories(), getProducts(), getActiveCampaign()]);
  const category = categories.find((item) => item.slug === slug);
  if (!category) notFound();

  const products = allProducts.filter((product) => product.category === category.slug);
  // Sin joyas, la categoría no existe para nadie (Google pide no publicar páginas de relleno): 404.
  if (products.length === 0) notFound();
  const seo = categorySeo(category);
  const others = categories.filter(
    (item) => item.slug !== category.slug && allProducts.some((product) => product.category === item.slug),
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: seo.h1,
    description: seo.description,
    url: absoluteUrl(`/joyas/categoria/${category.slug}`),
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

  const guide = guideForCategory(category.slug);

  return (
    <>
      <PageHeader
        eyebrow={`${products.length} ${products.length === 1 ? "pieza" : "piezas"}`}
        title={seo.h1}
        description={category.description}
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Joyas", href: "/joyas" }, { label: category.name }]}
        compact
      />
      {campaign && (
        <div className="mb-10 border-t border-line md:mb-14">
          <CampaignStrip campaign={campaign} />
        </div>
      )}

      <section aria-label={category.name} className="pb-24 md:pb-32">
        <Container>
          {products.length > 0 ? (
            <Stagger as="ul" className="flex flex-wrap justify-center gap-x-4 gap-y-12 md:gap-x-6 md:gap-y-16">
              {products.map((product) => (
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
          ) : (
            <p className="mx-auto max-w-xl text-center text-[0.98rem] leading-relaxed text-taupe">
              Estamos preparando esta categoría. Mientras tanto, descubre todas nuestras joyas.
            </p>
          )}

          {seo.intro && (
            <div className="mx-auto mt-24 max-w-2xl space-y-10 border-t border-line pt-14">
              {seo.intro.map((block) => (
                <section key={block.heading}>
                  <h2 className="font-serif text-[1.5rem] leading-snug text-ink">{block.heading}</h2>
                  <p className="mt-3 text-[0.98rem] leading-relaxed text-taupe">
                    {block.text}
                    {block.link && (
                      <>
                        {" "}
                        <Link href={block.link.href} className="text-ink underline underline-offset-2 hover:text-bronze">
                          {block.link.label}
                        </Link>
                        .
                      </>
                    )}
                  </p>
                </section>
              ))}
            </div>
          )}

          <nav aria-label="Más categorías" className="mt-20 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 border-t border-line pt-10">
            <Link href="/joyas" className="eyebrow inline-flex items-center gap-2 text-[0.625rem] text-ink link-underline">
              Ver todas las joyas <ArrowRight aria-hidden strokeWidth={1.25} className="size-3" />
            </Link>
            {guide && (
              <Link href={guideHref(guide.slug)} className="eyebrow text-[0.625rem] text-bronze link-underline hover:text-ink">
                Guía: {guide.title}
              </Link>
            )}
            {others.map((item) => (
              <Link
                key={item.slug}
                href={`/joyas/categoria/${item.slug}`}
                className="eyebrow text-[0.625rem] text-taupe link-underline hover:text-ink"
              >
                {item.name}
              </Link>
            ))}
          </nav>
        </Container>
      </section>

      <JsonLd data={jsonLd} />
    </>
  );
}
