import Image from "next/image";
import { Sparkle } from "@/components/brand/sparkle";
import { Reveal } from "@/components/motion/reveal";
import { getMaterial, type Collection, type Product } from "@/lib/catalog";

/** Relato de la colección: historia, materiales usados y un collage con sus piezas. */
export function CollectionStory({ collection, products }: { collection: Collection; products: Product[] }) {
  const materialSlugs = [...new Set(products.map((product) => product.material))];
  const materials = materialSlugs.flatMap((slug) => getMaterial(slug) ?? []);
  const [lead, second] = [...products].sort((a, b) => b.reviewCount - a.reviewCount);

  return (
    <section id="historia" aria-labelledby="historia-titulo" className="py-24 md:py-36">
      <div className="container-luxe grid gap-16 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-5 lg:pt-10">
          <Reveal>
            <p className="eyebrow text-taupe">La historia</p>
            <h2 id="historia-titulo" className="mt-5 font-serif text-display-md text-ink">
              {collection.description.split(". ")[0].replace(/\.$/, "")}
              <span className="text-bronze">.</span>
            </h2>
            <p className="mt-8 text-[1rem] leading-[1.85] text-taupe first-letter:float-left first-letter:mt-1 first-letter:mr-3 first-letter:font-serif first-letter:text-[3.6rem] first-letter:leading-[0.8] first-letter:text-bronze">
              {collection.story}
            </p>
          </Reveal>

          <Reveal delay={0.15} className="mt-14">
            <p className="eyebrow text-[0.625rem] text-taupe">
              {materials.length > 1 ? "Materiales de la colección" : "Material"}
            </p>
            <ul className="mt-6 divide-y divide-line border-y border-line">
              {materials.map((material) => (
                <li key={material.slug} className="flex gap-4 py-5">
                  <Sparkle className="mt-1.5 size-2.5 text-gold" />
                  <div>
                    <p className="font-serif text-[1.125rem] text-ink">{material.name}</p>
                    <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-taupe">{material.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        {lead && (
          <div className="relative lg:col-span-6 lg:col-start-7">
            <Reveal className="relative ml-auto w-[82%]">
              <figure>
                <div className="relative aspect-[4/5] overflow-hidden rounded-[3px] bg-sand">
                  <Image
                    src={lead.images[1]}
                    alt={`${lead.name}, de la colección ${collection.name}`}
                    fill
                    sizes="(min-width: 1024px) 38vw, 82vw"
                    placeholder="blur"
                    className="object-cover"
                  />
                </div>
                <figcaption className="mt-4 flex items-center justify-end gap-2 text-[0.75rem] text-taupe">
                  <Sparkle className="size-2 text-gold" /> {lead.name}
                </figcaption>
              </figure>
            </Reveal>
            {second && (
              <Reveal delay={0.2} y={60} className="absolute bottom-[12%] left-0 w-[42%]">
                <div className="relative aspect-[4/5] overflow-hidden rounded-[3px] bg-sand shadow-[0_40px_80px_-40px_rgba(59,50,42,0.5)] ring-8 ring-cream">
                  <Image
                    src={second.images[0]}
                    alt={`${second.name}, de la colección ${collection.name}`}
                    fill
                    sizes="(min-width: 1024px) 20vw, 42vw"
                    placeholder="blur"
                    className="object-cover"
                  />
                </div>
              </Reveal>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
