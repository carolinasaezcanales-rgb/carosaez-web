import Image from "next/image";
import Link from "next/link";
import { Sparkle } from "@/components/brand/sparkle";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import type { Category, CategorySlug } from "@/lib/catalog";
import { pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Categorías en marcos de arco; carril deslizable en móvil, retícula ondulada en escritorio. */
export function CategoryShowcase({
  categories,
  counts,
}: {
  categories: Category[];
  counts: Record<CategorySlug, number>;
}) {
  // Con pocas categorías la retícula se ajusta y se centra (no queda un hueco a la derecha).
  const gridCols = ({ 1: "md:grid-cols-1 md:max-w-xs", 2: "md:grid-cols-2 md:max-w-2xl", 3: "md:grid-cols-3 md:max-w-4xl", 4: "md:grid-cols-4" } as Record<number, string>)[categories.length] ?? "md:grid-cols-5";
  const names = new Intl.ListFormat("es", { type: "conjunction" }).format(categories.map((category) => category.name.toLowerCase()));
  return (
    <section aria-labelledby="categorias-title" className="py-24 md:py-36">
      <Container>
        <SectionHeading
          eyebrow="Categorías"
          title={
            <span id="categorias-title">
              Encuentra tu <em className="text-bronze">joya</em>
            </span>
          }
          description={`${names.charAt(0).toUpperCase()}${names.slice(1)}: para tu día a día y para regalar.`}
          ornament
        />
      </Container>

      <Stagger
        as="ul"
        stagger={0.08}
        className={cn("no-scrollbar mt-14 flex snap-x snap-mandatory gap-4 overflow-x-auto px-[clamp(1.25rem,4vw,3.5rem)] pb-4 scroll-px-[clamp(1.25rem,4vw,3.5rem)] md:container-luxe md:mt-20 md:grid md:snap-none md:gap-5 md:overflow-visible md:pb-0 lg:gap-7", gridCols)}
      >
        {categories.map((category, index) => (
          <StaggerItem
            as="li"
            key={category.slug}
            className={cn("w-[42vw] max-w-[15rem] shrink-0 snap-start md:w-auto md:max-w-none", index % 2 === 1 && "md:mt-14")}
          >
            <Link href={`/joyas/categoria/${category.slug}`} className="group block text-center">
              <div className="relative aspect-[3/4] overflow-hidden rounded-t-full bg-sand">
                <Image
                  src={category.image}
                  alt={`${category.name} Caro Sáez`}
                  fill
                  sizes="(min-width: 1472px) 270px, (min-width: 768px) 19vw, 42vw"
                  placeholder="blur"
                  className="object-cover transition-transform duration-[1600ms] ease-luxe group-hover:scale-[1.07]"
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-2 rounded-t-full border border-ivory/0 transition-colors duration-700 ease-luxe group-hover:border-ivory/70 md:inset-2.5"
                />
                <span
                  aria-hidden
                  className="absolute top-[13%] left-1/2 grid -translate-x-1/2 scale-50 place-items-center opacity-0 transition-[opacity,scale] duration-700 ease-luxe group-hover:scale-100 group-hover:opacity-100"
                >
                  <Sparkle className="size-4 animate-twinkle text-ivory drop-shadow-[0_0_10px_rgba(255,253,249,0.9)]" />
                </span>
              </div>
              <h3 className="mt-5 font-serif text-[1.375rem] leading-none text-ink transition-colors duration-500 group-hover:text-bronze md:mt-6 md:text-[1.5rem] xl:text-[1.75rem]">
                {category.name}
              </h3>
              <p className="eyebrow mt-2.5 text-[0.5625rem] text-taupe">
                {pluralize(counts[category.slug] ?? 0, "joya", "joyas")}
              </p>
            </Link>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}
