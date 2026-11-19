"use client";

import { useState } from "react";
import { AreaChart, BarChart, type ChartPoint } from "@/components/admin/ui/charts";
import { formatInt } from "@/components/admin/ui/format";
import { cn } from "@/lib/utils";

export type SeriesPoint = { label: string; detail: string; views: number; visitors: number; sessions: number };

const metrics = [
  { key: "views", label: "Páginas vistas" },
  { key: "visitors", label: "Visitantes" },
  { key: "sessions", label: "Sesiones" },
] as const;

/** Serie temporal de visitas: por hora (24 h) o por día (7 y 30 días). */
export function VisitsChart({ points, bars }: { points: SeriesPoint[]; bars?: boolean }) {
  const [metric, setMetric] = useState<(typeof metrics)[number]["key"]>("views");
  const m = metrics.find((x) => x.key === metric)!;
  const data: ChartPoint[] = points.map((p) => ({ label: p.label, detail: p.detail, value: p[metric] }));
  return (
    <div>
      <div role="group" aria-label="Medida" className="mb-3 inline-flex overflow-hidden rounded-[2px] border border-line">
        {metrics.map((x) => (
          <button
            key={x.key}
            type="button"
            aria-pressed={metric === x.key}
            onClick={() => setMetric(x.key)}
            className={cn(
              "h-8 border-r border-line px-3 text-[0.75rem] transition-colors last:border-r-0",
              metric === x.key ? "bg-ink text-cream" : "text-taupe hover:bg-sand hover:text-ink",
            )}
          >
            {x.label}
          </button>
        ))}
      </div>
      {bars ? (
        <BarChart data={data} formatValue={formatInt} measure={m.label} ariaLabel={`${m.label} por hora`} />
      ) : (
        <AreaChart data={data} formatValue={formatInt} measure={m.label} ariaLabel={`${m.label} por día`} />
      )}
    </div>
  );
}
