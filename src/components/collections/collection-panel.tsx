import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ViewTransition } from "react";
import { StarDivider } from "@/components/brand/sparkle";
import { ParallaxImage } from "@/components/collections/parallax-image";
import { collectionTransitionName } from "@/components/collections/transition";
import { Reveal } from "@/components/motion/reveal";
import { ButtonLink } from "@/components/ui/button";
import { productHref, type Collection, type Product } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

type CollectionPanelProps = {
  collection: Collection;
  index: number;
  products: Product[];
  /** El primer panel queda sobre el pliegue: su foto se precarga. */
  preload?: boolean;
};

/** Panel editorial a todo el ancho: foto a sangre + relato, alternando lados. */
export function CollectionPanel({ collection, index, products, preload = false }: CollectionPanelProps) {
  const reverse = index % 2 === 1;
  const number = String(index + 1).padStart(2, "0");
  const fromPrice = Math.min(...products.map((product) => product.price));
  const preview = [...products].sort((a, b) => b.reviewCount - a.reviewCount).slice(0, 3);
  const href = `/colecciones/${collection.slug}`;
  const titleId = `coleccion-${collection.slug}`;

  return (
    <section
      aria-labelledby={titleId}
      className={cn("relative overflow-hidden", reverse ? "bg-sand/70" : "bg-cream")}
    >
      <div className="grid lg:min-h-[min(100svh,58rem)] lg:grid-cols-2">
        <Link
          href={href}
          prefetch
          tabIndex={-1}
          aria-hidden
          className={cn("group relative block aspect-[4/5] lg:aspect-auto", reverse && "lg:order-2")}
        >
          <ViewTransition name={collectionTransitionName(collection.slug)} share="morph" default="none">
            <div className="absolute inset-0 overflow-hidden">
              <ParallaxImage
                src={collection.image}
                alt=""
                sizes="(min-width: 1024px) 50vw, 100vw"
                preload={preload}
                imageClassName="transition-transform duration-[1600ms] ease-luxe group-hover:scale-[1.035]"
              />
            </div>
          </ViewTransition>
          <span className="eyebrow absolute top-6 left-6 text-[0.625rem] text-ivory/90 drop-shadow-sm md:top-8 md:left-8">
            {number} / 03
          </span>
        </Link>

        <div className="relative flex items-center px-[clamp(1.25rem,6vw,6.5rem)] py-16 md:py-24">
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute -top-6 font-serif text-[clamp(9rem,18vw,17rem)] leading-none text-beige/45 select-none",
              reverse ? "left-4 lg:left-10" : "right-4 lg:right-10",
            )}
          >
            {number}
          </span>
          <Reveal className="relative w-full max-w-xl">
            <p className="eyebrow text-taupe">
              Colección {number} <span className="text-gold">·</span> {collection.eyebrow}
            </p>
            <h2 id={titleId} className="mt-5 font-serif text-display-xl text-ink">
              {collection.name}
            </h2>
            <p className="mt-4 font-serif text-display-sm text-bronze italic">{collection.tagline}</p>
            <StarDivider className="my-9 w-28" />
            <p className="max-w-lg text-[0.9375rem] leading-relaxed text-taupe">{collection.description}</p>

            <dl className="mt-9 flex gap-12">
              <div>
                <dt className="eyebrow text-[0.5625rem] text-taupe">Piezas</dt>
                <dd className="mt-2 font-serif text-[1.75rem] leading-none text-ink tabular-nums">{products.length}</dd>
              </div>
              <div>
                <dt className="eyebrow text-[0.5625rem] text-taupe">Desde</dt>
                <dd className="mt-2 font-serif text-[1.75rem] leading-none text-ink tabular-nums">
                  {formatPrice(fromPrice)}
                </dd>
              </div>
            </dl>

            <ul className="mt-10 flex gap-3" aria-label={`Destacadas de ${collection.name}`}>
              {preview.map((product) => (
                <li key={product.slug} className="w-[4.75rem] md:w-24">
                  <Link href={productHref(product)} className="group/thumb block" title={product.name}>
                    <span className="relative block aspect-[4/5] overflow-hidden rounded-[2px] bg-sand">
                      <Image
                        src={product.images[0]}
                        alt={product.name}
                        fill
                        sizes="96px"
                        placeholder="blur"
                        className="object-cover transition-transform duration-700 ease-luxe group-hover/thumb:scale-105"
                      />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            <div className="mt-11 flex flex-wrap items-center gap-x-8 gap-y-4">
              <ButtonLink href={href} prefetch>
                Descubrir {collection.name}
                <ArrowRight strokeWidth={1.25} aria-hidden />
              </ButtonLink>
              <Link
                href={`/joyas?coleccion=${collection.slug}`}
                className="eyebrow text-[0.625rem] text-ink link-underline"
              >
                Comprar la colección
              </Link>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
