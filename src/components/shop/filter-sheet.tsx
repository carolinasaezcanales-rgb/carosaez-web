"use client";

import { useLenis } from "lenis/react";
import { SlidersHorizontal, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Dialog } from "radix-ui";
import { useEffect, useId, useState } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { FacetGroup } from "@/components/shop/facet-group";
import type { FilterPanelProps } from "@/components/shop/filter-popover";
import { panelFacets, sortLabels, type EffectiveSort } from "@/components/shop/filters";
import { Button } from "@/components/ui/button";
import { categories, type CategorySlug } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

type FilterSheetProps = FilterPanelProps & {
  sort: EffectiveSort;
  sortOptions: EffectiveSort[];
  onSortChange: (value: EffectiveSort) => void;
  /** Categorías con joyas activas en el catálogo: las vacías no se muestran. */
  available: ReadonlySet<string>;
  categoryCounts: Record<string, number>;
  categoryTotal: number;
  onCategoryChange: (value: CategorySlug | null) => void;
  /** Filtros activos incluyendo categoría y búsqueda (para "Limpiar todo"). */
  totalActive: number;
  onClearAll: () => void;
  className?: string;
};

/** Hoja lateral de filtros y orden para móvil. */
export function FilterSheet({
  filters,
  counts,
  resultCount,
  activeCount,
  onChange,
  sort,
  sortOptions,
  onSortChange,
  available,
  categoryCounts,
  categoryTotal,
  onCategoryChange,
  totalActive,
  onClearAll,
  className,
}: FilterSheetProps) {
  const [open, setOpen] = useState(false);
  const lenis = useLenis();
  const sortTitleId = useId();
  const categoryTitleId = useId();

  // El scroll suave no debe mover la página mientras la hoja está abierta.
  useEffect(() => {
    if (!lenis || !open) return;
    lenis.stop();
    return () => lenis.start();
  }, [lenis, open]);

  const badge = activeCount + (filters.categoria ? 1 : 0);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className={cn(
          "inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-line px-3.5 text-ink transition-colors active:bg-sand",
          className,
        )}
      >
        <SlidersHorizontal className="size-3.5" strokeWidth={1.25} aria-hidden />
        <span className="eyebrow text-[0.5625rem]">Filtrar</span>
        {badge > 0 && (
          <span className="grid size-4 place-items-center rounded-full bg-bronze text-[0.5rem] font-semibold text-cream tabular-nums">
            {badge}
            <span className="sr-only"> filtros activos</span>
          </span>
        )}
      </Dialog.Trigger>

      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-ink/30 backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45, ease }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount aria-describedby={undefined}>
              <motion.div
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ duration: 0.6, ease }}
                className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[26rem] flex-col bg-cream shadow-[-30px_0_80px_-40px_rgba(59,50,42,0.4)]"
              >
                <div className="flex h-[4.25rem] shrink-0 items-center justify-between border-b border-line px-5">
                  <Dialog.Title className="flex items-baseline gap-3 font-serif text-[1.375rem] text-ink">
                    Filtrar y ordenar
                    <span className="font-sans text-[0.6875rem] text-taupe tabular-nums">{resultCount}</span>
                  </Dialog.Title>
                  <Dialog.Close className="-mr-2 grid size-10 place-items-center text-ink" aria-label="Cerrar filtros">
                    <X className="size-5" strokeWidth={1.2} />
                  </Dialog.Close>
                </div>

                <div data-lenis-prevent className="flex-1 overflow-y-auto overscroll-contain px-5 pb-10">
                  <section aria-labelledby={sortTitleId} className="border-b border-line py-7">
                    <p id={sortTitleId} className="eyebrow text-[0.625rem] text-taupe">
                      Ordenar por
                    </p>
                    <ul className="mt-4 flex flex-wrap gap-2">
                      {sortOptions.map((option) => {
                        const selected = option === sort;
                        return (
                          <li key={option}>
                            <button
                              type="button"
                              aria-pressed={selected}
                              onClick={() => onSortChange(option)}
                              className={cn(
                                "inline-flex h-9 items-center gap-2 rounded-full border px-4 text-[0.8125rem] transition-colors duration-300",
                                selected ? "border-ink bg-ink text-cream" : "border-line text-ink active:bg-sand",
                              )}
                            >
                              {selected && <Sparkle className="size-2 text-gold-light" />}
                              {sortLabels[option]}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>

                  <section aria-labelledby={categoryTitleId} className="border-b border-line py-7">
                    <p id={categoryTitleId} className="eyebrow text-[0.625rem] text-taupe">
                      Categoría
                    </p>
                    <ul className="mt-4 flex flex-wrap gap-2">
                      {[{ slug: null, name: "Todas", count: categoryTotal }, ...categories.filter((category) => available.has(category.slug)).map((category) => ({ slug: category.slug, name: category.name, count: categoryCounts[category.slug] ?? 0 }))].map(
                        (item) => {
                          const selected = item.slug === filters.categoria;
                          return (
                            <li key={item.slug ?? "todas"}>
                              <button
                                type="button"
                                aria-pressed={selected}
                                disabled={item.count === 0 && !selected}
                                onClick={() => onCategoryChange(item.slug)}
                                className={cn(
                                  "inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-[0.8125rem] transition-colors duration-300 disabled:opacity-40",
                                  selected ? "border-ink bg-ink text-cream" : "border-line text-ink active:bg-sand",
                                )}
                              >
                                {item.name}
                                <span className={cn("text-[0.625rem] tabular-nums", selected ? "text-cream/60" : "text-taupe")}>
                                  {item.count}
                                </span>
                              </button>
                            </li>
                          );
                        },
                      )}
                    </ul>
                  </section>

                  {panelFacets.map((facet) => (
                    <FacetGroup
                      key={facet}
                      facet={facet}
                      value={filters[facet]}
                      counts={counts[facet]}
                      onChange={(value) => onChange(facet, value)}
                      className="border-b border-line py-7 last:border-b-0"
                    />
                  ))}
                </div>

                <div className="flex shrink-0 items-center gap-4 border-t border-line bg-cream/95 px-5 py-4 backdrop-blur">
                  <button
                    type="button"
                    onClick={onClearAll}
                    disabled={totalActive === 0}
                    className="eyebrow shrink-0 text-[0.625rem] text-taupe transition-colors enabled:active:text-ink disabled:opacity-40"
                  >
                    Limpiar todo
                  </button>
                  <Dialog.Close asChild>
                    <Button className="flex-1">
                      Ver {resultCount} {resultCount === 1 ? "joya" : "joyas"}
                    </Button>
                  </Dialog.Close>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
