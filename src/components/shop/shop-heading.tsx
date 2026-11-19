"use client";

import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/container";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

export type HeadingContent = {
  /** Cambia cuando cambia el contexto (categoría, búsqueda…) para animar el relevo. */
  key: string;
  eyebrow: string;
  title: ReactNode;
  description: ReactNode;
  /** Titulares largos (búsquedas) usan una escala menor. */
  compact?: boolean;
};

type ShopHeadingProps = {
  crumbs: Crumb[];
  heading: HeadingContent;
  count: number;
};

/**
 * Cabecera editorial de la tienda: migas, titular según contexto y conteo. En celular va compacta (sin migas ni
 * descripción, salvo en búsquedas) para que las primeras joyas se vean al llegar, también desde un anuncio.
 */
export function ShopHeading({ crumbs, heading, count }: ShopHeadingProps) {
  return (
    <header className="animate-[vt-fade_0.9s_var(--ease-luxe)_both] pt-5 pb-6 md:pt-12 md:pb-14">
      <Container>
        <Breadcrumbs items={crumbs} className="max-md:hidden" />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={heading.key}
            initial={{ opacity: 0, y: 18, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -10, filter: "blur(6px)", transition: { duration: 0.25, ease } }}
            transition={{ duration: 0.7, ease }}
            className="grid gap-3 md:mt-12 md:gap-6 lg:grid-cols-12 lg:items-end lg:gap-10"
          >
            <div className="lg:col-span-7">
              <p className="eyebrow text-taupe">{heading.eyebrow}</p>
              <div className="mt-4 flex items-start gap-3 md:mt-5">
                <h1
                  className={cn(
                    "font-serif text-ink [overflow-wrap:anywhere]",
                    heading.compact ? "text-display-lg" : "text-display-xl",
                  )}
                >
                  {heading.title}
                </h1>
                <span aria-hidden className="relative mt-[0.4em] inline-flex overflow-hidden">
                  <motion.span
                    key={count}
                    initial={{ y: "100%", opacity: 0 }}
                    animate={{ y: "0%", opacity: 1 }}
                    transition={{ duration: 0.5, ease }}
                    className="font-sans text-[0.75rem] tracking-[0.18em] text-taupe tabular-nums"
                  >
                    ({count})
                  </motion.span>
                </span>
              </div>
            </div>
            <div
              className={cn(
                "max-w-md text-[0.9375rem] leading-relaxed text-taupe lg:col-span-4 lg:col-start-9 lg:max-w-none lg:pb-3",
                !heading.compact && "max-md:hidden",
              )}
            >
              {heading.description}
            </div>
          </motion.div>
        </AnimatePresence>
      </Container>
    </header>
  );
}
