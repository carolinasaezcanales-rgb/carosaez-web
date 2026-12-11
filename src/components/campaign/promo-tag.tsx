import { campaignTheme } from "@/components/campaign/theme";
import { activeThemeOf } from "@/components/campaign/theme-of";
import type { ProductPromo } from "@/lib/campaign";
import { cn } from "@/lib/utils";

/** Etiqueta de rebaja de la campaña vigente: «−30%» (con `withName`, «Black Friday −30%»). */
export function PromoTag({
  promo,
  withName = false,
  tone = "solid",
  className,
}: {
  promo: ProductPromo;
  withName?: boolean;
  /** `solid`: sobre fotos (tinta y dorado). `line`: sobre fondo claro (filete dorado). */
  tone?: "solid" | "line";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.5625rem] font-semibold tracking-[0.18em] whitespace-nowrap uppercase tabular-nums",
        tone === "solid" ? campaignTheme(activeThemeOf(promo)).tagSolid : "border border-gold/60 text-bronze",
        className,
      )}
    >
      {withName && <span>{promo.name}</span>}
      <span>
        <span className="sr-only">Rebaja de </span>−{promo.percent}%
      </span>
    </span>
  );
}
