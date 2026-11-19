import { ArrowDown } from "lucide-react";
import { ViewTransition } from "react";
import { ParallaxImage } from "@/components/collections/parallax-image";
import { collectionTransitionName } from "@/components/collections/transition";
import { Reveal } from "@/components/motion/reveal";
import { TextReveal } from "@/components/motion/text-reveal";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import type { Collection } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";

type CollectionHeroProps = {
  collection: Collection;
  count: number;
  fromPrice: number;
};

/** Hero inmersivo: foto de la colección a sangre con el titular superpuesto. */
export function CollectionHero({ collection, count, fromPrice }: CollectionHeroProps) {
  return (
    <section className="relative isolate flex h-[min(86svh,54rem)] min-h-[34rem] items-end overflow-hidden bg-sand text-ivory">
      <ViewTransition name={collectionTransitionName(collection.slug)} share="morph" default="none">
        <div className="absolute inset-0 -z-10">
          <ParallaxImage
            src={collection.image}
            alt={`Colección ${collection.name}: ${collection.tagline}`}
            sizes="100vw"
            strength={0.1}
            preload
            settle
            imageClassName="object-[50%_42%]"
          />
        </div>
      </ViewTransition>
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-t from-ink/75 via-ink/25 to-ink/5"
      />
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-40 bg-gradient-to-b from-ink/25 to-transparent" />

      <div className="container-luxe pb-12 md:pb-20">
        <Reveal y={12} className="[&_a]:text-ivory/80 [&_a:hover]:text-ivory [&_li]:text-ivory/80 [&_span[aria-current]]:text-ivory">
          <Breadcrumbs
            items={[
              { label: "Inicio", href: "/" },
              { label: "Colecciones", href: "/colecciones" },
              { label: collection.name },
            ]}
          />
        </Reveal>
        <div className="mt-10 grid gap-8 md:mt-14 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <Reveal y={12} delay={0.1}>
              <p className="eyebrow text-ivory/85">Colección · {collection.eyebrow}</p>
            </Reveal>
            <TextReveal
              as="h1"
              trigger="mount"
              text={collection.name}
              delay={0.2}
              className="mt-5 font-serif text-display-2xl text-ivory"
            />
            <Reveal y={12} delay={0.45}>
              <p className="mt-5 font-serif text-display-sm text-ivory/90 italic">{collection.tagline}</p>
            </Reveal>
          </div>
          <Reveal y={12} delay={0.6} className="lg:col-span-4 lg:pb-3">
            <div className="flex items-end gap-10 border-t border-ivory/25 pt-6 lg:justify-end">
              <dl className="flex gap-10">
              <div>
                <dt className="eyebrow text-[0.5625rem] text-ivory/70">Piezas</dt>
                <dd className="mt-2 font-serif text-[1.6rem] leading-none tabular-nums">{count}</dd>
              </div>
              <div>
                <dt className="eyebrow text-[0.5625rem] text-ivory/70">Desde</dt>
                <dd className="mt-2 font-serif text-[1.6rem] leading-none tabular-nums">{formatPrice(fromPrice)}</dd>
              </div>
              </dl>
              <a
                href="#joyas"
                className="group ml-auto grid size-12 shrink-0 place-items-center rounded-full lg:ml-0 border border-ivory/40 transition-colors duration-500 hover:bg-ivory hover:text-ink"
                aria-label={`Ver las ${count} joyas de ${collection.name}`}
              >
                <ArrowDown className="size-4 transition-transform duration-500 ease-luxe group-hover:translate-y-0.5" strokeWidth={1.2} />
              </a>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
