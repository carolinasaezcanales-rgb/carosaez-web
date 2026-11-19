"use client";

import { ArrowUpRight, Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useCatalog } from "@/components/catalog-provider";
import { productHref, relatedProducts, type Product } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCart, type CartLine } from "@/stores/cart";

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Sugerencias "Combínalo con" para una bolsa: relacionadas con la primera
 * línea, sin repetir joyas que ya están en la bolsa. Prioriza las que se
 * pueden agregar en un clic (sin talla ni largo que elegir).
 */
export function cartSuggestions(catalog: readonly Product[], lines: CartLine[], limit = 3): Product[] {
  const first = lines[0];
  if (!first) return [];
  const inBag = new Set(lines.map((line) => line.slug));
  const candidates = relatedProducts(catalog, first.slug, 12).filter((product) => !inBag.has(product.slug));
  return [...candidates.filter((product) => !product.option), ...candidates.filter((product) => product.option)].slice(
    0,
    limit,
  );
}

/** Mini tarjetas con compra rápida para el panel de la bolsa. */
export function CartSuggestions({
  lines,
  onNavigate,
  className,
}: {
  lines: CartLine[];
  onNavigate?: () => void;
  className?: string;
}) {
  const add = useCart((state) => state.add);
  const { products: catalog } = useCatalog();
  const suggestions = cartSuggestions(catalog, lines);
  if (suggestions.length === 0) return null;

  return (
    <section aria-labelledby="bolsa-sugerencias" className={className}>
      <div className="flex items-baseline justify-between gap-4">
        <h3 id="bolsa-sugerencias" className="font-serif text-[1.2rem] text-ink">
          Combínalo con
        </h3>
        <p className="eyebrow text-[0.5rem] text-taupe">Elegidas para ti</p>
      </div>
      <ul className="mt-5 grid grid-cols-3 gap-3">
        <AnimatePresence mode="popLayout" initial={false}>
          {suggestions.map((product) => {
            const href = productHref(product);
            const needsOption = Boolean(product.option);
            return (
              <motion.li
                key={product.slug}
                layout
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.55, ease }}
                className="group/suggestion min-w-0"
              >
                <div className="relative aspect-[4/5] overflow-hidden rounded-[3px] bg-sand">
                  <Link href={href} onClick={onNavigate} tabIndex={-1} aria-hidden className="absolute inset-0">
                    <Image
                      src={product.images[0]}
                      alt={product.name}
                      fill
                      sizes="(min-width: 448px) 128px, 30vw"
                      placeholder="blur"
                      className="object-cover transition-transform duration-[1200ms] ease-luxe group-hover/suggestion:scale-105"
                    />
                  </Link>
                  {needsOption ? (
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-label={`Elegir ${product.option?.name.toLowerCase()} de ${product.name}`}
                      className={quickButton}
                    >
                      <ArrowUpRight className="size-3.5" strokeWidth={1.3} />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => add(product.slug)}
                      aria-label={`Agregar ${product.name} a la bolsa`}
                      className={quickButton}
                    >
                      <Plus className="size-3.5" strokeWidth={1.3} />
                    </button>
                  )}
                </div>
                <p className="mt-2.5 line-clamp-2 font-serif text-[0.8125rem] leading-snug text-ink">
                  <Link href={href} onClick={onNavigate} className="link-underline">
                    {product.name}
                  </Link>
                </p>
                <p className="mt-0.5 text-[0.6875rem] text-taupe tabular-nums">{formatPrice(product.price)}</p>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </section>
  );
}

const quickButton = cn(
  "absolute right-2 bottom-2 grid size-8 place-items-center rounded-full bg-ivory/90 text-ink shadow-[0_6px_18px_-10px_rgba(59,50,42,0.5)] backdrop-blur-md transition-colors duration-300 hover:bg-ink hover:text-cream",
);
