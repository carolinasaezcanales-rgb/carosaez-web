import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Parallax } from "@/components/home/parallax";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import type { Collection } from "@/lib/catalog";
import { cn } from "@/lib/utils";

// Desfase vertical y velocidad de parallax por tarjeta: una galería que flota.
const layout = [
  { offset: "", distance: 0 },
  { offset: "md:mt-28", distance: 36 },
  { offset: "md:mt-12", distance: 18 },
];

/** Las tres colecciones como tarjetas editoriales altas y escalonadas. */
export function CollectionsShowcase({ collections }: { collections: Collection[] }) {
  return (
    <section aria-labelledby="colecciones-title" className="overflow-hidden bg-sand py-24 md:py-36">
      <Container>
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <SectionHeading
            align="left"
            eyebrow="Colecciones"
            title={
              <span id="colecciones-title">
                Tres colecciones, <em className="text-bronze">una misma luz</em>
              </span>
            }
            className="lg:col-span-7"
          />
          <Reveal delay={0.15} className="lg:col-span-4 lg:col-start-9">
            <p className="max-w-sm text-[0.9375rem] leading-relaxed text-taupe">
              Del brillo de todos los días a los kits que guardas o regalas para tus momentos más
              especiales.
            </p>
            <Link
              href="/colecciones"
              className="eyebrow group mt-6 inline-flex items-center gap-2 text-[0.625rem] text-ink transition-colors hover:text-bronze"
            >
              <span className="link-underline">Ver todas las colecciones</span>
              <ArrowRight
                aria-hidden
                className="size-3.5 transition-transform duration-500 ease-luxe group-hover:translate-x-1"
                strokeWidth={1.25}
              />
            </Link>
          </Reveal>
        </div>
      </Container>

      <Stagger
        as="ul"
        stagger={0.12}
        amount={0.1}
        className="no-scrollbar mt-14 flex snap-x snap-mandatory gap-5 overflow-x-auto px-[clamp(1.25rem,4vw,3.5rem)] scroll-px-[clamp(1.25rem,4vw,3.5rem)] md:container-luxe md:mt-20 md:grid md:snap-none md:grid-cols-3 md:gap-8 md:overflow-visible lg:gap-12"
      >
        {collections.map((collection, index) => {
          const { offset, distance } = layout[index % layout.length];
          return (
            <StaggerItem
              as="li"
              key={collection.slug}
              className={cn("w-[78vw] max-w-[22rem] shrink-0 snap-start md:w-auto md:max-w-none", offset)}
            >
              <Parallax distance={distance} from="md">
                <Link href={`/colecciones/${collection.slug}`} className="group block">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-[3px] bg-beige">
                    <Image
                      src={collection.image}
                      alt={`Colección ${collection.name}: ${collection.tagline}`}
                      fill
                      sizes="(min-width: 1472px) 440px, (min-width: 768px) 30vw, 78vw"
                      placeholder="blur"
                      className="object-cover transition-transform duration-[1600ms] ease-luxe group-hover:scale-[1.05]"
                    />
                    <span
                      aria-hidden
                      className="absolute top-4 left-4 font-serif text-[0.9375rem] text-ivory italic drop-shadow-[0_1px_8px_rgba(59,50,42,0.35)]"
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <div className="mt-8 flex flex-col items-center text-center">
                    <p className="eyebrow text-[0.5625rem] text-taupe">{collection.eyebrow}</p>
                    <h3 className="mt-3 pl-[0.32em] font-serif text-[1.5rem] leading-none tracking-[0.32em] text-ink uppercase md:text-[1.375rem] lg:text-[1.875rem]">
                      {collection.name}
                    </h3>
                    <p className="mt-4 max-w-[17rem] text-[0.875rem] leading-relaxed text-taupe">
                      {collection.tagline}
                    </p>
                    <span className="eyebrow mt-6 inline-flex items-center gap-3 text-[0.625rem] text-ink transition-colors duration-500 group-hover:text-bronze">
                      <span
                        aria-hidden
                        className="h-px w-7 bg-current transition-[width] duration-700 ease-luxe group-hover:w-12"
                      />
                      Descubrir
                      <span
                        aria-hidden
                        className="h-px w-7 bg-current transition-[width] duration-700 ease-luxe group-hover:w-12"
                      />
                    </span>
                  </div>
                </Link>
              </Parallax>
            </StaggerItem>
          );
        })}
      </Stagger>
    </section>
  );
}
