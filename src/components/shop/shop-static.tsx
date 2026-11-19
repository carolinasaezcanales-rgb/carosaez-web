import Link from "next/link";
import { Fragment } from "react";
import { StarDivider } from "@/components/brand/sparkle";
import { WhatsAppIcon } from "@/components/icons/social";
import { ProductCard } from "@/components/product/product-card";
import { gridClassName, PROMO_AFTER, sizesByDensity } from "@/components/shop/grid-layout";
import { PromoTile } from "@/components/shop/promo-tile";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { categories, getCollection, type Product } from "@/lib/catalog";
import { whatsappLink } from "@/lib/site";
import { cn } from "@/lib/utils";

const shimmer =
  "animate-shimmer bg-[linear-gradient(110deg,var(--color-sand)_30%,var(--color-ivory)_50%,var(--color-sand)_70%)] bg-[length:200%_100%]";

/**
 * Catálogo completo renderizado en el servidor: es el fallback de Suspense del explorador, que
 * depende de la URL y solo se arma en el cliente. Así el HTML que reciben Google y la primera
 * pintura ya traen el H1, las categorías y todas las fichas enlazadas. Replica la geometría del
 * explorador (cabecera, barra, grilla, cierre) para que el relevo no produzca saltos; los controles
 * que exigen JavaScript (filtros, orden, densidad) se muestran como placeholders hasta la hidratación.
 */
export function ShopStatic({ products }: { products: Product[] }) {
  const total = products.length;
  const stocked = categories
    .map((category) => ({ ...category, count: products.filter((product) => product.category === category.slug).length }))
    .filter((category) => category.count > 0);
  const promoCollection = getCollection("luz");
  const promo = promoCollection
    ? { collection: promoCollection, count: products.filter((product) => product.collection === promoCollection.slug).length }
    : null;
  const promoIndex = Math.min(PROMO_AFTER, total);
  const promoItem = promo ? (
    <li className="col-span-2">
      <PromoTile collection={promo.collection} count={promo.count} />
    </li>
  ) : null;

  return (
    <div>
      <header className="pt-5 pb-6 md:pt-12 md:pb-14">
        <Container>
          <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Joyas", href: "/joyas" }]} className="max-md:hidden" />
          <div className="grid gap-3 md:mt-12 md:gap-6 lg:grid-cols-12 lg:items-end lg:gap-10">
            <div className="lg:col-span-7">
              <p className="eyebrow text-taupe">La colección completa</p>
              <div className="mt-4 flex items-start gap-3 md:mt-5">
                <h1 className="font-serif text-display-xl text-ink [overflow-wrap:anywhere]">
                  Todas las <em className="text-bronze">joyas</em>
                </h1>
                <span aria-hidden className="mt-[0.4em] font-sans text-[0.75rem] tracking-[0.18em] text-taupe tabular-nums">
                  ({total})
                </span>
              </div>
            </div>
            <p className="max-w-md text-[0.9375rem] leading-relaxed text-taupe max-md:hidden lg:col-span-4 lg:col-start-9 lg:max-w-none lg:pb-3">
              Plata 925, baño de oro 18k y acero quirúrgico hipoalergénico: piezas atemporales, pensadas para
              acompañarte todos los días.
            </p>
          </div>
        </Container>
      </header>

      <div className="border-y border-line bg-cream/90">
        <Container className="flex h-[3.75rem] items-center gap-3 md:h-16 md:gap-5">
          <span aria-hidden className={cn("h-9 w-[5.75rem] shrink-0 rounded-full md:hidden", shimmer)} />
          <span aria-hidden className="h-5 w-px shrink-0 bg-line md:hidden" />
          <nav aria-label="Categorías" className="min-w-0 flex-1">
            <ul className="no-scrollbar relative flex items-center gap-0.5 overflow-x-auto py-1">
              <li className="shrink-0">
                <span
                  aria-current="page"
                  className="flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[0.8125rem] whitespace-nowrap text-cream"
                >
                  Todas <span className="text-[0.625rem] text-cream/55 tabular-nums">{total}</span>
                </span>
              </li>
              {stocked.map((category) => (
                <li key={category.slug} className="shrink-0">
                  <Link
                    href={`/joyas/categoria/${category.slug}`}
                    className="flex h-9 items-center gap-1.5 rounded-full px-4 text-[0.8125rem] whitespace-nowrap text-ink/75 transition-colors duration-500 ease-luxe hover:bg-sand/80 hover:text-ink"
                  >
                    {category.name} <span className="text-[0.625rem] text-taupe/75 tabular-nums">{category.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div aria-hidden className="hidden shrink-0 items-center gap-2 md:flex">
            <span className={cn("h-10 w-28 rounded-full", shimmer)} />
            <span className={cn("h-10 w-28 rounded-full xl:w-52", shimmer)} />
            <span className="ml-1 hidden h-6 w-px bg-line lg:block" />
            <span className={cn("ml-2 hidden h-5 w-14 rounded-[2px] lg:block", shimmer)} />
          </div>
        </Container>
      </div>

      <section aria-labelledby="resultados" className="pb-24 md:pb-32">
        <h2 id="resultados" className="sr-only">
          Resultados
        </h2>
        <Container>
          <div className="flex min-h-14 items-center py-3 md:min-h-24 md:py-8">
            <p className="text-[0.75rem] text-taupe">
              <span className="font-medium text-ink tabular-nums">{total}</span> {total === 1 ? "joya" : "joyas"}
            </p>
          </div>
          <ul className={gridClassName(4)}>
            {products.map((product, index) => (
              <Fragment key={product.slug}>
                {index === promoIndex ? promoItem : null}
                <li>
                  <ProductCard product={product} priority={index < 4} sizes={sizesByDensity[4]} />
                </li>
              </Fragment>
            ))}
            {promoIndex === total ? promoItem : null}
          </ul>

          <div className="mt-24 flex flex-col items-center text-center md:mt-32">
            <StarDivider className="w-28" />
            <p className="mt-8 max-w-xl font-serif text-display-sm text-ink">
              ¿Dudas entre dos? <em className="text-bronze">Te ayudamos a elegir.</em>
            </p>
            <p className="mt-4 max-w-md text-[0.9375rem] leading-relaxed text-taupe">
              Te asesoramos con tallas, materiales o el regalo perfecto, con la calidez de siempre.
            </p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <a
                href={whatsappLink("Hola Caro Sáez, ¿me ayudan a elegir una joya? ✨")}
                target="_blank"
                rel="noreferrer"
                className={buttonStyles({ variant: "outline" })}
              >
                <WhatsAppIcon />
                Escríbenos por WhatsApp
              </a>
              {stocked.some((category) => category.slug === "sets") && (
                <Link href="/joyas/categoria/sets" className={buttonStyles({ variant: "ghost" })}>
                  Ver sets para regalar
                </Link>
              )}
            </div>
          </div>
        </Container>
      </section>
    </div>
  );
}
