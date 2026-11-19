"use client";

import { AnimatePresence, motion } from "motion/react";
import type { ReactElement } from "react";
import { ProductCard } from "@/components/product/product-card";
import { gridClassName, PROMO_AFTER, sizesByDensity, type Density } from "@/components/shop/grid-layout";
import { PromoTile } from "@/components/shop/promo-tile";
import type { Collection, Product } from "@/lib/catalog";

export type { Density };

const ease = [0.22, 1, 0.36, 1] as const;

type ProductGridProps = {
  products: Product[];
  density: Density;
  promo: { collection: Collection; count: number } | null;
};

/** Grilla con animaciones de layout al filtrar y una pieza editorial intercalada. */
export function ProductGrid({ products, density, promo }: ProductGridProps) {
  const promoIndex = Math.min(PROMO_AFTER, products.length);

  const promoItem = promo ? (
    <motion.li
      key={`promo-${promo.collection.slug}`}
      layout="position"
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.3, ease } }}
      transition={{ duration: 0.8, ease, layout: { duration: 0.65, ease } }}
      className="col-span-2"
    >
      <PromoTile collection={promo.collection} count={promo.count} />
    </motion.li>
  ) : null;

  const items: ReactElement[] = [];
  products.forEach((product, index) => {
    if (promoItem && index === promoIndex) items.push(promoItem);
    items.push(
      <motion.li
        key={product.slug}
        layout="position"
        initial={{ opacity: 0, y: 28 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.3, ease } }}
        transition={{
          duration: 0.75,
          ease,
          delay: Math.min(index, 8) * 0.04,
          layout: { duration: 0.65, ease, delay: 0 },
        }}
      >
        <ProductCard product={product} priority={index < 4} sizes={sizesByDensity[density]} />
      </motion.li>,
    );
  });
  if (promoItem && promoIndex === products.length) items.push(promoItem);

  return (
    <ul className={gridClassName(density)}>
      <AnimatePresence mode="popLayout" initial={false}>
        {items}
      </AnimatePresence>
    </ul>
  );
}
