"use client";

import { useQueryParams } from "@/components/admin/ui/filter-bar";
import { cn } from "@/lib/utils";

const options = [
  { key: "24h", label: "24 horas" },
  { key: "7d", label: "7 días" },
  { key: "30d", label: "30 días" },
] as const;

/** Selector de periodo (parámetro `periodo` en la URL). Va dentro de <Suspense>: usa useSearchParams. */
export function PeriodPicker({ current }: { current: string }) {
  const { set, pending } = useQueryParams();
  return (
    <div role="group" aria-label="Periodo" aria-busy={pending} className="inline-flex overflow-hidden rounded-[2px] border border-line bg-ivory">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={current === o.key}
          onClick={() => set({ periodo: o.key === "7d" ? null : o.key })}
          className={cn(
            "h-9 border-r border-line px-3.5 text-[0.75rem] transition-colors last:border-r-0",
            current === o.key ? "bg-ink text-cream" : "text-taupe hover:bg-sand hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
