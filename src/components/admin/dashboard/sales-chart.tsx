"use client";

import { useState } from "react";
import { AreaChart, BarChart, type ChartPoint } from "@/components/admin/ui/charts";
import { formatInt } from "@/components/admin/ui/format";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

type Day = { date: string; revenue: number; orders: number };

const short = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", day: "numeric", month: "short" });
const long = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", weekday: "short", day: "numeric", month: "long" });
const at = (d: string) => new Date(`${d}T12:00:00Z`);

/** Ventas por día: ingresos (área) o pedidos (barras). */
export function SalesChart({ days }: { days: Day[] }) {
  const [metric, setMetric] = useState<"revenue" | "orders">("revenue");
  const data: ChartPoint[] = days.map((d) => ({
    label: short.format(at(d.date)).replace(".", ""),
    detail: long.format(at(d.date)).replace(".", ""),
    value: metric === "revenue" ? d.revenue : d.orders,
  }));
  return (
    <div>
      <div role="group" aria-label="Medida" className="mb-3 inline-flex overflow-hidden rounded-[2px] border border-line">
        {(["revenue", "orders"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={metric === m}
            onClick={() => setMetric(m)}
            className={cn("h-8 px-3 text-[0.75rem] transition-colors first:border-r first:border-line", metric === m ? "bg-ink text-cream" : "text-taupe hover:bg-sand hover:text-ink")}
          >
            {m === "revenue" ? "Ingresos" : "Pedidos"}
          </button>
        ))}
      </div>
      {metric === "revenue" ? (
        <AreaChart data={data} formatValue={formatPrice} measure="Ingresos" ariaLabel="Ingresos por día" />
      ) : (
        <BarChart data={data} formatValue={formatInt} measure="Pedidos" ariaLabel="Pedidos por día" />
      )}
    </div>
  );
}
