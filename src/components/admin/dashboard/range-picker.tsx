"use client";

import { CalendarRange } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useQueryParams } from "@/components/admin/ui/filter-bar";

const presets = [
  { key: "hoy", label: "Hoy" },
  { key: "7d", label: "7 días" },
  { key: "30d", label: "30 días" },
  { key: "90d", label: "90 días" },
] as const;

export function RangePicker({ current, from, to }: { current: string; from: string; to: string }) {
  const { set, pending } = useQueryParams();
  const [open, setOpen] = useState(current === "custom");
  const [d1, setD1] = useState(from);
  const [d2, setD2] = useState(to);
  const btn = "h-9 px-3 text-[0.75rem] transition-colors";
  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending}>
      <div role="group" aria-label="Periodo" className="inline-flex overflow-hidden rounded-[2px] border border-line bg-ivory">
        {presets.map((p) => (
          <button
            key={p.key}
            type="button"
            aria-pressed={current === p.key}
            onClick={() => {
              setOpen(false);
              set({ rango: p.key === "30d" ? null : p.key, desde: null, hasta: null });
            }}
            className={cn(btn, "border-r border-line", current === p.key ? "bg-ink text-cream" : "text-taupe hover:bg-sand hover:text-ink")}
          >
            {p.label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={current === "custom"}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className={cn(btn, "inline-flex items-center gap-1.5", current === "custom" ? "bg-ink text-cream" : "text-taupe hover:bg-sand hover:text-ink")}
        >
          <CalendarRange className="size-3.5" strokeWidth={1.4} /> Personalizado
        </button>
      </div>
      {open && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (d1 && d2) set({ rango: "custom", desde: d1, hasta: d2 });
          }}
        >
          <label className="sr-only" htmlFor="rg-from">Desde</label>
          <input id="rg-from" type="date" value={d1} max={d2} onChange={(e) => setD1(e.target.value)} className="h-9 rounded-[2px] border border-line bg-ivory px-2.5 text-[0.75rem] text-ink focus:border-gold-deep focus:outline-none" />
          <span className="text-taupe">–</span>
          <label className="sr-only" htmlFor="rg-to">Hasta</label>
          <input id="rg-to" type="date" value={d2} min={d1} onChange={(e) => setD2(e.target.value)} className="h-9 rounded-[2px] border border-line bg-ivory px-2.5 text-[0.75rem] text-ink focus:border-gold-deep focus:outline-none" />
          <button type="submit" className="h-9 rounded-[2px] bg-bronze px-3.5 text-[0.75rem] text-ivory transition-colors hover:bg-ink">Aplicar</button>
        </form>
      )}
    </div>
  );
}
