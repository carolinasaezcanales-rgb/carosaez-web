"use client";

import { ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { Sparkle } from "@/components/brand/sparkle";
import { useCatalog } from "@/components/catalog-provider";
import { categories, collections, materials } from "@/lib/catalog";

const ease = [0.22, 1, 0.36, 1] as const;

export function MegaMenu({ onNavigate }: { onNavigate: () => void }) {
  const { products } = useCatalog();
  const stocked = categories.filter((category) => products.some((product) => product.category === category.slug));
  return (
    <motion.div
      initial={{ opacity: 0, y: -10, clipPath: "inset(0 0 100% 0)" }}
      animate={{ opacity: 1, y: 0, clipPath: "inset(0 0 0% 0)" }}
      exit={{ opacity: 0, y: -6, clipPath: "inset(0 0 100% 0)" }}
      transition={{ duration: 0.55, ease }}
      className="absolute inset-x-0 top-full hidden border-y border-line bg-cream/97 backdrop-blur-xl lg:block"
    >
      <div className="container-luxe grid grid-cols-12 gap-10 py-12">
        <div className="col-span-3">
          <p className="eyebrow text-[0.625rem] text-taupe">Categorías</p>
          <ul className="mt-6 space-y-2.5">
            {stocked.map((category) => (
              <li key={category.slug}>
                <Link
                  href={`/joyas/categoria/${category.slug}`}
                  onClick={onNavigate}
                  className="group/item inline-flex items-center gap-3 font-serif text-[1.65rem] leading-tight text-ink transition-colors hover:text-bronze"
                >
                  <span className="transition-[font-style] group-hover/item:italic">{category.name}</span>
                  <Sparkle className="size-2 -translate-x-2 text-gold opacity-0 transition duration-500 ease-luxe group-hover/item:translate-x-0 group-hover/item:opacity-100" />
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/joyas"
            onClick={onNavigate}
            className="eyebrow mt-8 inline-flex items-center gap-2 text-[0.625rem] text-ink link-underline"
          >
            Ver todas las joyas <ArrowRight className="size-3" strokeWidth={1.25} />
          </Link>
        </div>

        <div className="col-span-3 border-l border-line pl-10">
          <p className="eyebrow text-[0.625rem] text-taupe">Materiales</p>
          <ul className="mt-6 space-y-3.5">
            {materials.map((material) => (
              <li key={material.slug}>
                <Link
                  href={`/joyas?material=${material.slug}`}
                  onClick={onNavigate}
                  className="text-[0.875rem] text-ink/85 transition-colors hover:text-bronze"
                >
                  {material.name}
                </Link>
              </li>
            ))}
          </ul>
          <p className="eyebrow mt-10 text-[0.625rem] text-taupe">Descubre</p>
          <ul className="mt-6 space-y-3.5 text-[0.875rem] text-ink/85">
            <li>
              <Link href="/joyas?orden=novedades" onClick={onNavigate} className="transition-colors hover:text-bronze">
                Novedades
              </Link>
            </li>
            <li>
              <Link href="/joyas/categoria/sets" onClick={onNavigate} className="transition-colors hover:text-bronze">
                Sets para regalar
              </Link>
            </li>
            <li>
              <Link href="/guia-de-tallas" onClick={onNavigate} className="transition-colors hover:text-bronze">
                Guía de tallas
              </Link>
            </li>
          </ul>
        </div>

        <div className="col-span-6 grid grid-cols-3 gap-5">
          {collections.map((collection, index) => (
            <motion.div
              key={collection.slug}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.08 * index + 0.1, ease }}
            >
              <Link href={`/colecciones/${collection.slug}`} onClick={onNavigate} className="group/card block">
                <div className="relative aspect-[3/4] overflow-hidden rounded-[3px] bg-sand">
                  <Image
                    src={collection.image}
                    alt={`Colección ${collection.name}`}
                    fill
                    sizes="16vw"
                    placeholder="blur"
                    className="object-cover transition-transform duration-[1200ms] ease-luxe group-hover/card:scale-105"
                  />
                </div>
                <p className="mt-4 font-serif text-xl text-ink">{collection.name}</p>
                <p className="eyebrow mt-1 text-[0.5625rem] text-taupe">{collection.eyebrow}</p>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
