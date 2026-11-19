"use client";

import type { Density } from "@/components/shop/product-grid";
import { cn } from "@/lib/utils";

const options: Density[] = [3, 4];

function ColumnsIcon({ columns }: { columns: Density }) {
  const gap = 2;
  const width = (19 - gap * (columns - 1)) / columns;
  return (
    <svg viewBox="0 0 20 14" className="h-3 w-[1.125rem]" fill="none" stroke="currentColor" strokeWidth={1} aria-hidden>
      {Array.from({ length: columns }, (_, index) => (
        <rect key={index} x={0.5 + index * (width + gap)} y={0.5} width={width} height={13} rx={0.6} />
      ))}
    </svg>
  );
}

/** Densidad de la grilla en escritorio (3 o 4 columnas). */
export function DensityToggle({
  value,
  onChange,
  className,
}: {
  value: Density;
  onChange: (value: Density) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label="Columnas de la grilla" className={cn("items-center gap-0.5", className)}>
      {options.map((columns) => {
        const active = value === columns;
        return (
          <button
            key={columns}
            type="button"
            aria-pressed={active}
            aria-label={`Ver en ${columns} columnas`}
            onClick={() => onChange(columns)}
            className={cn(
              "grid size-9 place-items-center rounded-full transition-colors duration-300",
              active ? "text-ink" : "text-taupe/55 hover:text-ink",
            )}
          >
            <ColumnsIcon columns={columns} />
          </button>
        );
      })}
    </div>
  );
}
