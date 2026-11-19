"use client";

import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { Sparkle } from "@/components/brand/sparkle";
import { ButtonLink } from "@/components/ui/button";
import { collections } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

/** Estado vacío de la bolsa: invitación a descubrir joyas y colecciones. */
export function CartEmpty({
  title = "Tu bolsa está vacía",
  headingLevel = "p",
  onNavigate,
  className,
  size = "drawer",
}: {
  title?: string;
  headingLevel?: "p" | "h2";
  onNavigate?: () => void;
  className?: string;
  size?: "drawer" | "page";
}) {
  const Heading = headingLevel;
  const page = size === "page";

  return (
    <div className={cn("flex flex-col items-center text-center", className)}>
      <motion.span
        initial={{ opacity: 0, scale: 0.6, rotate: -45 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ duration: 1, ease }}
        className="relative grid size-20 place-items-center rounded-full border border-line"
      >
        <span aria-hidden className="absolute inset-2 rounded-full border border-dashed border-beige" />
        <Sparkle className="size-5 animate-twinkle text-gold" />
      </motion.span>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 0.1, ease }}
        className="flex flex-col items-center"
      >
        <Heading className={cn("mt-7 font-serif text-ink", page ? "text-display-sm" : "text-[1.75rem] leading-tight")}>
          {title}
        </Heading>
        <p className="mt-3 max-w-xs text-[0.875rem] leading-relaxed text-taupe">
          Descubre joyas pensadas para acompañarte en todas tus historias.
        </p>
        <ButtonLink href="/joyas" onClick={onNavigate} className="mt-8">
          Descubrir joyas
        </ButtonLink>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, delay: 0.25, ease }}
        className={cn("w-full", page ? "mt-20 max-w-4xl" : "mt-14")}
      >
        <p className="eyebrow text-[0.5625rem] text-taupe">O explora nuestras colecciones</p>
        <ul className={cn("mt-5 grid grid-cols-3", page ? "gap-4 md:gap-6" : "gap-3")}>
          {collections.map((collection) => (
            <li key={collection.slug}>
              <Link
                href={`/colecciones/${collection.slug}`}
                onClick={onNavigate}
                className="group block text-left"
              >
                <span className="relative block aspect-[3/4] overflow-hidden rounded-[3px] bg-sand">
                  <Image
                    src={collection.image}
                    alt={`Colección ${collection.name}`}
                    fill
                    sizes={page ? "(min-width: 768px) 280px, 30vw" : "(min-width: 448px) 128px, 30vw"}
                    placeholder="blur"
                    className="object-cover transition-transform duration-[1200ms] ease-luxe group-hover:scale-105"
                  />
                </span>
                <span
                  className={cn(
                    "mt-3 block font-serif text-ink transition-colors group-hover:text-bronze",
                    page ? "text-[1.25rem]" : "text-[1rem]",
                  )}
                >
                  {collection.name}
                </span>
                <span className="eyebrow mt-1 block text-[0.5rem] text-taupe">{collection.eyebrow}</span>
              </Link>
            </li>
          ))}
        </ul>
      </motion.div>
    </div>
  );
}
