"use client";

import { ArrowRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import type { HotspotProduct } from "@/components/home/hero-hotspot";
import { Price } from "@/components/ui/price";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Soporte de la joya al lado del video: siempre visible (no hay que adivinar dónde tocar). Cambia con la escena y
 * lleva a la ficha.
 */
export function HeroProductCard({
  product,
  className,
}: {
  product: HotspotProduct;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, delay: 1.2, ease }}
      className={cn("absolute z-30", className)}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={product.href}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.45, ease }}
        >
          <Link
            href={product.href}
            className="group/card flex items-center gap-3.5 rounded-[3px] bg-ivory/92 p-2.5 pr-4 text-left shadow-[0_24px_60px_-24px_rgba(59,50,42,0.6)] ring-1 ring-line/70 backdrop-blur-md"
          >
            <span className="relative h-[4.5rem] w-[3.6rem] shrink-0 overflow-hidden rounded-[2px] bg-sand">
              <Image src={product.image} alt="" fill sizes="64px" placeholder="blur" className="object-cover transition-transform duration-700 ease-luxe group-hover/card:scale-105" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="eyebrow block truncate text-[0.5rem] text-taupe">{product.material}</span>
              <span className="mt-1 block font-serif text-[1rem] leading-tight text-ink">{product.name}</span>
              <span className="mt-2 flex items-center justify-between gap-3">
                <Price amount={product.price} compareAt={product.compareAtPrice} className="text-[0.8125rem] text-ink" />
                <span className="eyebrow inline-flex shrink-0 items-center gap-1.5 text-[0.5625rem] whitespace-nowrap text-bronze">
                  {/* Con precio rebajado y precio anterior no cabe «Ver joya» en una línea. */}
                  {product.compareAtPrice ? "Ver" : "Ver joya"}
                  <ArrowRight aria-hidden className="size-3 transition-transform duration-500 ease-luxe group-hover/card:translate-x-0.5" strokeWidth={1.3} />
                </span>
              </span>
            </span>
          </Link>
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}
