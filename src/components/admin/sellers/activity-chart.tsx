"use client";

import { useState } from "react";
import { AreaChart, BarChart, type ChartPoint } from "@/components/admin/ui/charts";
import { formatInt } from "@/components/admin/ui/format";
import { cn } from "@/lib/utils";
import type { SeriesDay } from "./types";

const metrics = [
  { key: "clicks", label: "Enlaces abiertos" },
  { key: "sales", label: "Ventas" },
] as const;

/** Clics y ventas de los últimos 30 días, con selector de medida. */
export function ActivityChart({ points }: { points: SeriesDay[] }) {
  const [metric, setMetric] = useState<(typeof metrics)[number]["key"]>("clicks");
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
      {metric === "clicks" ? (
        <AreaChart data={data} formatValue={formatInt} measure={m.label} ariaLabel="Enlaces abiertos por día" height={220} />
      ) : (
        <BarChart data={data} formatValue={formatInt} measure={m.label} ariaLabel="Ventas atribuidas por día" height={220} />
      )}
    </div>
  );
}
