import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

export function Price({
  amount,
  compareAt,
  className,
}: {
  amount: number;
  compareAt?: number;
  className?: string;
}) {
  const onSale = compareAt !== undefined && compareAt > amount;
  return (
    <span className={cn("inline-flex items-baseline gap-2 tabular-nums", className)}>
      <span className={cn(onSale && "text-bronze")}>{formatPrice(amount)}</span>
      {onSale && (
        <s className="text-[0.85em] text-taupe/70">
          <span className="sr-only">Antes </span>
          {formatPrice(compareAt)}
        </s>
      )}
    </span>
  );
}
