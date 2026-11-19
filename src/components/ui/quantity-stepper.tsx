"use client";

import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 10,
  size = "md",
  label = "Cantidad",
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  size?: "sm" | "md";
  label?: string;
  className?: string;
}) {
  const button =
    "grid h-full place-items-center px-3 text-taupe transition-colors hover:text-ink disabled:opacity-35 disabled:hover:text-taupe";
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex items-stretch rounded-[2px] border border-line bg-ivory/60",
        size === "sm" ? "h-9" : "h-12",
        className,
      )}
    >
      <button
        type="button"
        className={button}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label="Disminuir cantidad"
      >
        <Minus className="size-3.5" strokeWidth={1.25} />
      </button>
      <output
        aria-live="polite"
        className={cn("grid place-items-center tabular-nums text-ink", size === "sm" ? "w-7 text-[0.8125rem]" : "w-9 text-[0.875rem]")}
      >
        {value}
      </output>
      <button
        type="button"
        className={button}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label="Aumentar cantidad"
      >
        <Plus className="size-3.5" strokeWidth={1.25} />
      </button>
    </div>
  );
}
