import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/content/json-ld";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { ProductCard } from "@/components/product/product-card";
import { Container } from "@/components/ui/container";
import type { Product } from "@/lib/catalog";
import { guideHref, guides, type Guide } from "@/lib/guides";
import { absoluteUrl } from "@/lib/seo";
import { site } from "@/lib/site";

/** Bloque de una guía: antetítulo, H2 y párrafos con el ancho de lectura de la marca; debajo, sus joyas (si hay). */
export function GuideSection({
  id,
  eyebrow,
  title,
  children,
  products,
}: {
  id: string;
  eyebrow: string;
  title: ReactNode;
  children: ReactNode;
  products?: readonly Product[];
}) {
  return (
    <section aria-labelledby={id} className="border-t border-line py-12 md:py-24">
      <Container className="max-w-3xl">
        <Reveal>
          <p className="eyebrow text-taupe">{eyebrow}</p>
          <h2 id={id} className="mt-4 font-serif text-display-sm text-ink">
            {title}
          </h2>
        </Reveal>
        <div className="mt-6 space-y-4 text-[0.98rem] leading-relaxed text-taupe [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-2 [&_strong]:font-medium [&_strong]:text-ink">
          {children}
        </div>
      </Container>
      {products && products.length > 0 && (
        <div className="mt-8 md:mt-16">
          <GuideProducts products={products} />
        </div>
      )}
    </section>
  );
}

/**
 * Grilla de joyas reales de la tienda para una guía. Sin animación de forma compartida (`morph={false}`): una misma joya
 * puede aparecer en otra sección de la página.
 */
export function GuideProducts({ products }: { products: readonly Product[] }) {
  if (products.length === 0) return null;
  return (
    <Container className="pb-4">
      <Stagger as="ul" className="flex flex-wrap justify-center gap-x-4 gap-y-12 md:gap-x-6 md:gap-y-16">
        {products.map((product) => (
          <StaggerItem
            as="li"
            key={product.slug}
            className="w-[calc((100%-1rem)/2)] md:w-[calc((100%-3rem)/3)] xl:w-[calc((100%-4.5rem)/4)]"
          >
            <ProductCard
              product={product}
              morph={false}
              sizes="(min-width: 1536px) 340px, (min-width: 1280px) 23vw, (min-width: 768px) 31vw, 46vw"
            />
          </StaggerItem>
        ))}
      </Stagger>
    </Container>
  );
}

/** Datos estructurados `Article` de la guía, con la marca como autora y editora. */
export function GuideJsonLd({ guide }: { guide: Guide }) {
  const organization = { "@type": "Organization", name: site.name, url: site.url };
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "Article",
        headline: guide.title,
        description: guide.description,
        image: absoluteUrl(guide.image.src),
        datePublished: guide.published,
        dateModified: guide.published,
        inLanguage: "es-CL",
        author: organization,
        publisher: organization,
        mainEntityOfPage: absoluteUrl(guideHref(guide.slug)),
      }}
    />
  );
}

/** Tarjeta de guía (índice y «sigue leyendo»). */
export function GuideCard({ guide, priority, heading: Heading = "h2" }: { guide: Guide; priority?: boolean; heading?: "h2" | "h3" }) {
  return (
    <Link href={guideHref(guide.slug)} className="group block">
      <div className="relative aspect-[4/3] overflow-hidden rounded-[3px] bg-sand">
        <Image
          src={guide.image}
          alt={guide.imageAlt}
          fill
          preload={priority}
          placeholder="blur"
          sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 92vw"
          className="object-cover transition-transform duration-[1600ms] ease-luxe group-hover:scale-[1.03]"
        />
      </div>
      <p className="eyebrow mt-6 text-[0.625rem] text-taupe">{guide.eyebrow}</p>
      <Heading className="mt-3 font-serif text-[1.5rem] leading-snug text-ink">{guide.title}</Heading>
      <p className="mt-2 text-[0.9rem] leading-relaxed text-taupe">{guide.excerpt}</p>
      <span className="eyebrow mt-5 inline-flex items-center gap-2 text-[0.625rem] text-ink link-underline">
        Leer la guía <ArrowRight aria-hidden strokeWidth={1.25} className="size-3" />
      </span>
    </Link>
  );
}

/** Las otras guías, al pie de cada una. */
export function MoreGuides({ current }: { current: string }) {
  const others = guides.filter((guide) => guide.slug !== current);
  return (
    <section aria-labelledby="mas-guias" className="border-t border-line bg-sand/60 py-20 md:py-28">
      <Container>
        <h2 id="mas-guias" className="text-center font-serif text-display-sm text-ink">
          Sigue <em className="text-bronze">leyendo</em>
        </h2>
        <ul className="mx-auto mt-12 grid max-w-4xl gap-12 sm:grid-cols-2">
          {others.map((guide) => (
            <li key={guide.slug}>
              <GuideCard guide={guide} heading="h3" />
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
