import { Seal } from "@/components/brand/logo";
import { StarDivider } from "@/components/brand/sparkle";
import { Reveal } from "@/components/motion/reveal";
import { ParallaxImage } from "@/components/pdp/parallax-image";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import type { Collection } from "@/lib/catalog";

/** Banda editorial con la historia de la colección a la que pertenece la joya. */
export function CollectionStory({ collection }: { collection: Collection }) {
  return (
    <section aria-labelledby="historia-coleccion" className="overflow-hidden bg-blush/55 py-20 md:py-28">
      <Container className="grid items-center gap-14 md:grid-cols-12 md:gap-10 lg:gap-16">
        <Reveal className="relative md:col-span-6 lg:col-span-5 lg:col-start-2">
          <ParallaxImage
            src={collection.image}
            alt={`Colección ${collection.name} de Caro Sáez`}
            sizes="(min-width: 1024px) 36vw, (min-width: 768px) 46vw, 90vw"
            className="aspect-[4/5] rounded-[3px]"
          />
          <div className="absolute -right-3 -bottom-10 rounded-full bg-cream p-1.5 shadow-[0_18px_40px_-24px_rgba(59,50,42,0.45)] md:-right-10">
            <Seal spin className="size-24 md:size-28" />
          </div>
        </Reveal>

        <Reveal delay={0.1} className="md:col-span-6 lg:col-span-5 lg:col-start-8">
          <p className="eyebrow text-taupe">La colección · {collection.eyebrow}</p>
          <h2 id="historia-coleccion" className="mt-5 font-serif text-display-md text-ink">
            Colección <em className="text-bronze">{collection.name}</em>
          </h2>
          <StarDivider className="mt-8 w-28" />
          <p className="mt-8 font-serif text-[1.25rem] leading-snug text-ink/85 italic">{collection.tagline}</p>
          <p className="mt-5 max-w-lg text-[0.9375rem] leading-relaxed text-taupe">{collection.story}</p>
          <ButtonLink href={`/colecciones/${collection.slug}`} variant="outline" className="mt-10">
            Descubre la colección
          </ButtonLink>
        </Reveal>
      </Container>
    </section>
  );
}
