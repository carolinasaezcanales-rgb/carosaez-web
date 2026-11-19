import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ViewTransition } from "react";
import { collectionTransitionName } from "@/components/collections/transition";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { SectionHeading } from "@/components/ui/section-heading";
import type { Collection } from "@/lib/catalog";

/** Enlaces a las otras colecciones, con morph de imagen hacia su hero. */
export function OtherCollections({ collections, counts }: { collections: Collection[]; counts: Record<string, number> }) {
  return (
    <section aria-labelledby="otras-colecciones" className="border-t border-line bg-sand/60 py-24 md:py-32">
      <div className="container-luxe">
        <SectionHeading
            eyebrow="Sigue explorando"
            title={
              <span id="otras-colecciones">
                Otras <em className="text-bronze">colecciones</em>
              </span>
            }
            ornament
          />
        <Stagger className="mt-14 grid gap-6 md:mt-20 md:grid-cols-2 md:gap-8">
          {collections.map((collection) => (
            <StaggerItem key={collection.slug}>
              <Link
                href={`/colecciones/${collection.slug}`}
                prefetch
                className="group grid grid-cols-[42%_1fr] overflow-hidden rounded-[3px] bg-cream transition-shadow duration-700 ease-luxe hover:shadow-[0_40px_80px_-50px_rgba(59,50,42,0.5)]"
              >
                <ViewTransition name={collectionTransitionName(collection.slug)} share="morph" default="none">
                  <div className="relative aspect-[4/5] overflow-hidden bg-sand">
                    <Image
                      src={collection.image}
                      alt={`Colección ${collection.name}`}
                      fill
                      sizes="(min-width: 1536px) 290px, (min-width: 768px) 20vw, 40vw"
                      placeholder="blur"
                      className="object-cover transition-transform duration-[1400ms] ease-luxe group-hover:scale-105"
                    />
                  </div>
                </ViewTransition>
                <div className="flex flex-col justify-center p-6 md:p-10">
                  <p className="eyebrow text-[0.5625rem] text-taupe">{collection.eyebrow}</p>
                  <h3 className="mt-3 font-serif text-display-sm text-ink">{collection.name}</h3>
                  <p className="mt-3 hidden text-[0.875rem] leading-relaxed text-taupe sm:block">{collection.tagline}</p>
                  <span className="eyebrow mt-6 inline-flex items-center gap-2 text-[0.5625rem] text-ink md:mt-8">
                    {counts[collection.slug] ?? 0} joyas
                    <ArrowRight
                      aria-hidden
                      strokeWidth={1.25}
                      className="size-3 transition-transform duration-500 ease-luxe group-hover:translate-x-1"
                    />
                  </span>
                </div>
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
