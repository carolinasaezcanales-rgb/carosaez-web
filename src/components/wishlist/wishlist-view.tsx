"use client";

import { Heart } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Sparkle } from "@/components/brand/sparkle";
import { WhatsAppIcon } from "@/components/icons/social";
import { useCatalog } from "@/components/catalog-provider";
import { Reveal } from "@/components/motion/reveal";
import { ProductCard } from "@/components/product/product-card";
import { ButtonLink, buttonStyles } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { usePersistHydrated } from "@/hooks/use-persist-hydrated";
import { bestsellers, productHref, relatedProducts, type Product } from "@/lib/catalog";
import { formatPrice, pluralize } from "@/lib/format";
import { commerce, site } from "@/lib/site";
import { useWishlist } from "@/stores/wishlist";

const ease = [0.22, 1, 0.36, 1] as const;
const GRID = "grid grid-cols-2 gap-x-4 gap-y-12 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4";

/** Mensaje para compartir la lista por WhatsApp: nombres y enlaces absolutos. */
function shareLink(products: Product[]) {
  const lines = products.map((product) => `• ${product.name}\n${new URL(productHref(product), site.url).toString()}`);
  const text = [`Mis favoritos de ${site.name} ✨`, "", ...lines].join("\n");
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Joyas recomendadas que no están guardadas: afines a la primera favorita o, si no hay, las más vendidas. */
function recommendations(catalog: readonly Product[], saved: Product[]) {
  const savedSlugs = new Set<string>(saved.map((product) => product.slug));
  const pool = saved.length > 0 ? relatedProducts(catalog, saved[0].slug, 12) : bestsellers(catalog);
  const fill = [...pool, ...bestsellers(catalog)].filter(
    (product, index, list) => !savedSlugs.has(product.slug) && list.findIndex((p) => p.slug === product.slug) === index,
  );
  return fill.slice(0, 4);
}

/** Favoritos guardados en este dispositivo (localStorage), con estado vacío y recomendaciones. */
export function WishlistView() {
  const hydrated = usePersistHydrated(useWishlist);
  const slugs = useWishlist((state) => state.slugs);
  const { products: catalog, bySlug } = useCatalog();
  const saved = slugs.flatMap((slug) => {
    const product = bySlug.get(slug);
    return product ? [product] : [];
  });

  if (!hydrated) return <WishlistSkeleton />;

  return (
    <>
      {saved.length > 0 ? <SavedProducts products={saved} /> : <EmptyWishlist />}
      <Recommendations products={recommendations(catalog, saved)} hasFavorites={saved.length > 0} />
    </>
  );
}

function SavedProducts({ products }: { products: Product[] }) {
  const total = products.reduce((sum, product) => sum + product.price, 0);
  return (
    <section aria-labelledby="favoritos-guardados" className="pb-24 md:pb-32">
      <Container>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, ease }}
          className="flex flex-col gap-5 border-y border-line py-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 id="favoritos-guardados" className="font-sans">
              <span className="eyebrow text-ink">{pluralize(products.length, "joya guardada", "joyas guardadas")}</span>
            </h2>
            <p className="text-[0.8125rem] text-taupe">
              Valor de tu selección: <span className="text-ink tabular-nums">{formatPrice(total)}</span>
              {total >= commerce.freeShippingThreshold && <span> · con envío gratis</span>}
            </p>
          </div>
          <a
            href={shareLink(products)}
            target="_blank"
            rel="noreferrer"
            className={buttonStyles({ variant: "outline", size: "sm", className: "self-start sm:self-auto" })}
          >
            <WhatsAppIcon />
            Compartir por WhatsApp
          </a>
        </motion.div>

        <ul className={`${GRID} mt-12 md:mt-14`}>
          <AnimatePresence mode="popLayout" initial={false}>
            {products.map((product, index) => (
              <motion.li
                key={product.slug}
                layout
                initial={{ opacity: 0, y: 24, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, scale: 0.94, filter: "blur(6px)", transition: { duration: 0.45, ease } }}
                transition={{ duration: 0.9, delay: Math.min(index, 7) * 0.06, ease }}
              >
                <ProductCard product={product} priority={index < 4} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>

        <p className="mt-14 flex items-center justify-center gap-2.5 text-center text-[0.75rem] text-taupe">
          <Sparkle className="size-2 text-gold" />
          Tus favoritos se guardan en este dispositivo. Toca el corazón para quitar una joya.
        </p>
      </Container>
    </section>
  );
}

function EmptyWishlist() {
  return (
    <section aria-labelledby="favoritos-vacio" className="pb-24 md:pb-32">
      <Container>
        <motion.div
          initial={{ opacity: 0, y: 20, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 1, ease }}
          className="relative mx-auto flex max-w-2xl flex-col items-center overflow-hidden rounded-[3px] border border-line bg-ivory/70 px-6 py-16 text-center md:px-16 md:py-20"
        >
          <span className="relative grid size-20 place-items-center rounded-full border border-beige text-bronze">
            <Heart className="size-7" strokeWidth={1.1} />
            <Sparkle className="absolute -top-1 -right-1 size-3 animate-twinkle text-gold" />
          </span>
          <h2 id="favoritos-vacio" className="mt-9 font-serif text-display-sm text-ink">
            Tu joyero está <em className="text-bronze">esperando</em>
          </h2>
          <p className="mt-5 max-w-md text-[0.9375rem] leading-relaxed text-taupe">
            Toca el corazón en cualquier joya para guardarla aquí. Así puedes compararlas con calma, compartirlas o
            volver a ellas cuando quieras.
          </p>
          <div className="mt-10 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
            <ButtonLink href="/joyas">Descubrir joyas</ButtonLink>
            <ButtonLink href="/colecciones" variant="outline">
              Ver colecciones
            </ButtonLink>
          </div>
        </motion.div>
      </Container>
    </section>
  );
}

function Recommendations({ products, hasFavorites }: { products: Product[]; hasFavorites: boolean }) {
  if (products.length === 0) return null;
  return (
    <section aria-labelledby="favoritos-recomendados" className="border-t border-line bg-ivory/40 py-20 md:py-28">
      <Container>
        <SectionHeading
          eyebrow={hasFavorites ? "Combina con tus favoritas" : "Para inspirarte"}
          title={
            <span id="favoritos-recomendados">
              {hasFavorites ? (
                <>
                  También te podría <em className="text-bronze">encantar</em>
                </>
              ) : (
                <>
                  Las más <em className="text-bronze">queridas</em>
                </>
              )}
            </span>
          }
          ornament
        />
        <Reveal className={`${GRID} mt-14`} y={20}>
          {products.map((product) => (
            // Sin morph: una joya recién quitada puede seguir saliendo de la grilla superior.
            <ProductCard key={product.slug} product={product} morph={false} />
          ))}
        </Reveal>
      </Container>
    </section>
  );
}

function WishlistSkeleton() {
  return (
    <section aria-busy="true" aria-label="Cargando tus favoritos" className="pb-24 md:pb-32">
      <Container>
        <div className="h-[4.5rem] border-y border-line" />
        <div className={`${GRID} mt-12 md:mt-14`}>
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex flex-col">
              <div className="aspect-[4/5] animate-pulse rounded-[3px] bg-sand" />
              <div className="mt-4 h-2.5 w-1/3 animate-pulse rounded-full bg-sand" />
              <div className="mt-2.5 h-3.5 w-2/3 animate-pulse rounded-full bg-sand" />
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
