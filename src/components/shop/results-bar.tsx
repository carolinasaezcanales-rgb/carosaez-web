"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { ActiveChip } from "@/components/shop/filters";

const ease = [0.22, 1, 0.36, 1] as const;

type ResultsBarProps = {
  count: number;
  chips: ActiveChip[];
  onRemove: (key: ActiveChip["key"]) => void;
  onClearAll: () => void;
};

/** Conteo de resultados (anunciado a lectores de pantalla) y filtros activos removibles. */
export function ResultsBar({ count, chips, onRemove, onClearAll }: ResultsBarProps) {
  return (
    <div className="flex min-h-14 flex-wrap items-center gap-x-5 gap-y-3 py-3 md:min-h-24 md:py-8">
      <p aria-live="polite" aria-atomic="true" className="text-[0.75rem] text-taupe">
        <span className="font-medium text-ink tabular-nums">{count}</span> {count === 1 ? "joya" : "joyas"}
      </p>

      <AnimatePresence initial={false}>
        {chips.length > 0 && (
          <motion.div
            key="chips"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.45, ease }}
            className="flex flex-wrap items-center gap-x-5 gap-y-3"
          >
            <span aria-hidden className="hidden h-3.5 w-px bg-line sm:block" />
            <ul aria-label="Filtros activos" className="relative flex flex-wrap items-center gap-2">
              <AnimatePresence mode="popLayout" initial={false}>
                {chips.map((chip) => (
                  <motion.li
                    key={`${chip.key}:${chip.label}`}
                    layout
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.4, ease }}
                  >
                    <button
                      type="button"
                      onClick={() => onRemove(chip.key)}
                      aria-label={`Quitar filtro: ${chip.label}`}
                      className="group inline-flex h-8 items-center gap-2 rounded-full border border-line bg-ivory/80 pr-2.5 pl-3.5 text-[0.75rem] text-ink transition-colors duration-300 hover:border-ink/40"
                    >
                      {chip.label}
                      <X
                        aria-hidden
                        strokeWidth={1.4}
                        className="size-3 text-taupe transition-transform duration-500 ease-luxe group-hover:rotate-90 group-hover:text-ink"
                      />
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            <button
              type="button"
              onClick={onClearAll}
              className="eyebrow text-[0.5625rem] text-taupe transition-colors link-underline hover:text-ink"
            >
              Limpiar todo
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
