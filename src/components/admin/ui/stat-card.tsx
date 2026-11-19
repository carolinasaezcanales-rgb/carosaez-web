import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Sparkline } from "./charts";

/** KPI con variación respecto al periodo anterior. `delta` en % (null = sin base de comparación). */
export function StatCard({
  label,
  value,
  delta,
  deltaLabel = "vs. periodo anterior",
  hint,
  spark,
  className,
  icon,
}: {
  label: string;
  value: ReactNode;
  delta?: number | null;
  deltaLabel?: string;
  hint?: ReactNode;
  spark?: number[];
  icon?: ReactNode;
  className?: string;
}) {
  const hasDelta = delta !== undefined;
  const dir = delta == null ? "flat" : delta > 0.05 ? "up" : delta < -0.05 ? "down" : "flat";
  const Icon = dir === "up" ? ArrowUpRight : dir === "down" ? ArrowDownRight : Minus;
  return (
    <div className={cn("flex flex-col rounded-[3px] border border-line bg-ivory p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="eyebrow text-[0.625rem] text-taupe">{label}</p>
        {icon && <span className="text-bronze">{icon}</span>}
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <p className="tnum font-serif text-[1.875rem] leading-none text-ink">{value}</p>
        {spark && <Sparkline values={spark} />}
      </div>
      {(hasDelta || hint) && (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.75rem] text-taupe">
          {hasDelta && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 font-medium",
                dir === "up" && "text-(--adm-ok)",
                dir === "down" && "text-(--adm-bad)",
              )}
            >
              <Icon className="size-3.5" strokeWidth={1.6} aria-hidden />
              {delta == null ? "Sin base" : `${delta > 0 ? "+" : ""}${delta.toFixed(Math.abs(delta) < 10 ? 1 : 0)}%`}
              <span className="sr-only">
                {dir === "up" ? " (aumento)" : dir === "down" ? " (disminución)" : ""}
              </span>
            </span>
          )}
          {hasDelta && <span>{deltaLabel}</span>}
          {hint && <span>{hint}</span>}
        </p>
      )}
    </div>
  );
}
