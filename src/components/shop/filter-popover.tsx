"use client";

import { SlidersHorizontal } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Popover } from "radix-ui";
import { useState } from "react";
import { FacetGroup } from "@/components/shop/facet-group";
import { panelFacets, type PanelFacet, type ShopFilters } from "@/components/shop/filters";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

export type FilterPanelProps = {
  filters: ShopFilters;
  counts: Record<PanelFacet, Record<string, number>>;
  resultCount: number;
  activeCount: number;
  onChange: (facet: PanelFacet, value: string | null) => void;
  onClear: () => void;
};

/** Panel de filtros de escritorio: un popover amplio con las cuatro facetas en columnas. */
export function FilterPopover({ filters, counts, resultCount, activeCount, onChange, onClear }: FilterPanelProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        className={cn(
          "inline-flex h-10 items-center gap-2.5 rounded-full border px-4 text-ink transition-colors duration-300",
          open || activeCount > 0 ? "border-ink/70" : "border-line hover:border-ink/40",
        )}
      >
        <SlidersHorizontal className="size-3.5" strokeWidth={1.25} aria-hidden />
        <span className="eyebrow text-[0.625rem]">Filtrar</span>
        {activeCount > 0 && (
          <span className="grid size-[1.125rem] place-items-center rounded-full bg-bronze text-[0.5625rem] font-semibold text-cream tabular-nums">
            {activeCount}
            <span className="sr-only"> filtros activos</span>
          </span>
        )}
      </Popover.Trigger>

      <AnimatePresence>
        {open && (
          <Popover.Portal forceMount>
            <Popover.Content forceMount asChild align="end" sideOffset={14} collisionPadding={24}>
              <motion.div
                initial={{ opacity: 0, y: -10, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
                transition={{ duration: 0.45, ease }}
                aria-label="Filtros"
                className="z-50 w-[min(54rem,calc(100vw-3rem))] rounded-[3px] border border-line bg-ivory/95 shadow-[0_40px_90px_-40px_rgba(59,50,42,0.45)] backdrop-blur-xl"
              >
                <div className="grid grid-cols-4 gap-10 px-9 pt-8 pb-7">
                  {panelFacets.map((facet) => (
                    <FacetGroup
                      key={facet}
                      facet={facet}
                      value={filters[facet]}
                      counts={counts[facet]}
                      onChange={(value) => onChange(facet, value)}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between gap-6 border-t border-line px-9 py-5">
                  <button
                    type="button"
                    onClick={onClear}
                    disabled={activeCount === 0}
                    className="eyebrow text-[0.625rem] text-taupe transition-colors link-underline enabled:hover:text-ink disabled:opacity-40"
                  >
                    Limpiar filtros
                  </button>
                  <Popover.Close asChild>
                    <Button size="sm">
                      Ver {resultCount} {resultCount === 1 ? "joya" : "joyas"}
                    </Button>
                  </Popover.Close>
                </div>
              </motion.div>
            </Popover.Content>
          </Popover.Portal>
        )}
      </AnimatePresence>
    </Popover.Root>
  );
}
