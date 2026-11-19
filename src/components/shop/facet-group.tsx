"use client";

import { useId } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { facetOptions, facetTitles, type PanelFacet } from "@/components/shop/filters";
import { cn } from "@/lib/utils";

const swatches: Record<string, string> = {
  dorado: "linear-gradient(135deg, var(--color-gold-light) 0%, var(--color-gold) 48%, var(--color-gold-deep) 100%)",
  plateado: "linear-gradient(135deg, #fbfbf9 0%, #d9d8d4 48%, #a9a8a3 100%)",
};

/** Muestra de color para el tono de la joya (oro o plata). */
export function ToneSwatch({ tone, selected, className }: { tone: string; selected?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative size-5 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgba(59,50,42,0.12)] ring-1 ring-offset-2 ring-offset-ivory transition-shadow duration-300",
        selected ? "ring-ink" : "ring-transparent",
        className,
      )}
      style={{ backgroundImage: swatches[tone] }}
    />
  );
}

type FacetGroupProps = {
  facet: PanelFacet;
  value: string | null;
  counts: Record<string, number>;
  onChange: (value: string | null) => void;
  className?: string;
};

/** Grupo de opciones de un filtro (selección única, se desmarca con un segundo clic). */
export function FacetGroup({ facet, value, counts, onChange, className }: FacetGroupProps) {
  const titleId = useId();
  return (
    <div role="group" aria-labelledby={titleId} className={className}>
      <p id={titleId} className="eyebrow text-[0.625rem] text-taupe">
        {facetTitles[facet]}
      </p>
      <ul className="mt-4 space-y-0.5">
        {facetOptions[facet].map((option) => {
          const selected = value === option.value;
          const count = counts[option.value] ?? 0;
          const disabled = count === 0 && !selected;
          return (
            <li key={option.value}>
              <button
                type="button"
                aria-pressed={selected}
                disabled={disabled}
                onClick={() => onChange(selected ? null : option.value)}
                className={cn(
                  "group/option -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-[2px] px-2 py-2 text-left transition-colors duration-300 disabled:cursor-not-allowed disabled:opacity-40",
                  selected ? "text-ink" : "text-ink/80 enabled:hover:bg-sand/70 enabled:hover:text-ink",
                )}
              >
                {facet === "tono" ? (
                  <ToneSwatch tone={option.value} selected={selected} />
                ) : (
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-4 shrink-0 place-items-center rounded-full border transition-colors duration-300",
                      selected ? "border-ink bg-ink" : "border-taupe/40 group-hover/option:border-taupe",
                    )}
                  >
                    <Sparkle
                      className={cn(
                        "size-2 text-gold-light transition-transform duration-500 ease-luxe",
                        selected ? "scale-100" : "scale-0",
                      )}
                    />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.875rem] leading-snug">{option.label}</span>
                  {option.hint && <span className="block text-[0.6875rem] leading-snug text-taupe">{option.hint}</span>}
                </span>
                <span className="text-[0.6875rem] text-taupe tabular-nums">{count}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
