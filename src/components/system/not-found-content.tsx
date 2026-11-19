import Link from "next/link";
import { StarDivider } from "@/components/brand/sparkle";
import { Reveal } from "@/components/motion/reveal";
import { TextReveal } from "@/components/motion/text-reveal";
import { ProductCard } from "@/components/product/product-card";
import { SearchTrigger } from "@/components/search/search-trigger";
import { LostRing } from "@/components/system/lost-ring";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { getBestsellers, getCollections } from "@/lib/data";

/**
 * Contenido de la página 404, compartido por `app/not-found.tsx` (URLs inexistentes)
 * y `app/(store)/not-found.tsx` (llamadas a `notFound()` dentro de la tienda).
 */
export async function NotFoundContent() {
  const [products, collections] = await Promise.all([getBestsellers(4), getCollections()]);

  return (
    <>
      <section className="relative overflow-hidden pt-12 pb-20 md:pt-16 md:pb-28">
        <div
          aria-hidden
          className="pointer-events-none absolute top-0 left-1/2 aspect-square w-[min(56rem,140vw)] -translate-x-1/2 -translate-y-[18%] rounded-full bg-[radial-gradient(closest-side,var(--color-blush),transparent)] opacity-90"
        />
        <Container className="relative flex flex-col items-center text-center">
          <Reveal y={10} blur={false}>
            <p className="eyebrow text-taupe">Error 404 · Página no encontrada</p>
          </Reveal>

          <LostRing className="-mt-2 text-[clamp(7.5rem,4.5rem+15vw,16.5rem)] md:-mt-8" />

          <TextReveal
            as="h1"
            trigger="mount"
            delay={0.35}
            text="Esta página se *escapó* del joyero"
            className="mt-8 max-w-3xl font-serif text-display-lg text-ink md:mt-10"
          />

          <Reveal delay={0.6} y={14} className="mt-7 flex flex-col items-center">
            <p className="max-w-xl text-[0.98rem] leading-relaxed text-taupe">
              Buscamos en cada cajita y no aparece. Puede que el enlace haya cambiado o que esa joya ya no esté
              disponible, pero hay muchas otras esperando por ti.
            </p>
            <div className="mt-10 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <SearchTrigger>Buscar una joya</SearchTrigger>
              <ButtonLink href="/joyas" variant="outline">
                Ver todas las joyas
              </ButtonLink>
            </div>
          </Reveal>

          <Reveal delay={0.75} y={14} className="mt-16 w-full max-w-3xl md:mt-20">
            <StarDivider className="mx-auto w-32" />
            <h2 className="eyebrow mt-8 font-sans text-[0.625rem] text-taupe">O descubre nuestras colecciones</h2>
            <ul className="mt-6 grid overflow-hidden rounded-[3px] border border-line sm:grid-cols-3">
              {collections.map((collection, index) => (
                <li key={collection.slug} className={index > 0 ? "border-t border-line sm:border-t-0 sm:border-l" : undefined}>
                  <Link
                    href={`/colecciones/${collection.slug}`}
                    className="group flex h-full flex-col items-center gap-1.5 bg-cream/60 px-6 py-6 transition-colors duration-500 hover:bg-ivory"
                  >
                    <span className="font-serif text-[1.5rem] leading-tight text-ink transition-colors duration-300 group-hover:text-bronze group-hover:italic">
                      {collection.name}
                    </span>
                    <span className="eyebrow text-[0.5625rem] text-taupe">{collection.eyebrow}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Reveal>
        </Container>
      </section>

      <section className="border-t border-line pt-20 pb-24 md:pt-24 md:pb-32">
        <Container>
          <SectionHeading
            eyebrow="Mientras tanto"
            title={
              <>
                Las más <em className="text-bronze">queridas</em>
              </>
            }
            ornament
          />
          <div className="mt-14 grid grid-cols-2 gap-x-4 gap-y-12 md:grid-cols-4 md:gap-x-6">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
