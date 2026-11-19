import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatDate, type DateVariant } from "./format";

export function Money({ value, className }: { value: number; className?: string }) {
  return <span className={cn("tnum whitespace-nowrap", className)}>{formatPrice(value)}</span>;
}

/** Fecha/hora en America/Santiago. Determinista (misma salida en servidor y cliente). */
export function DateTime({
  value,
  variant = "dateTime",
  className,
}: {
  value?: string | null;
  variant?: DateVariant;
  className?: string;
}) {
  if (!value) return <span className={className}>—</span>;
  return (
    <time dateTime={value} className={cn("tnum whitespace-nowrap", className)}>
      {formatDate(value, variant)}
    </time>
  );
}
