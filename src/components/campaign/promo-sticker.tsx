import { Sparkle } from "@/components/brand/sparkle";
import { campaignTheme } from "@/components/campaign/theme";
import { activeThemeOf } from "@/components/campaign/theme-of";
import type { ProductPromo } from "@/lib/campaign";
import { cn } from "@/lib/utils";

/**
 * Pegatina de campaña sobre la foto de una joya: sello redondo, levemente girado, con el nombre de la campaña
 * y la rebaja de esa joya («Black Friday −30%»). El tamaño lo da quien la usa (`size-*`): el texto escala con él.
 */
export function PromoSticker({ promo, className }: { promo: ProductPromo; className?: string }) {
  const [first, ...rest] = promo.name.split(" ");
  return (
    <span
      className={cn(
        "pointer-events-none grid aspect-square -rotate-[9deg] place-items-center rounded-full [container-type:inline-size]",
        campaignTheme(activeThemeOf(promo)).sticker,
        className,
      )}
    >
      <span className="flex flex-col items-center text-center leading-none">
        <span className="flex items-center gap-[3cqw] text-[9.5cqw] font-semibold tracking-[0.2em] uppercase">
          <Sparkle className="size-[7cqw] text-gold" />
          {first}
          <Sparkle className="size-[7cqw] text-gold" />
        </span>
        <span className="mt-[3cqw] font-serif text-[31cqw] leading-[0.9] tracking-[-0.02em] text-gold lining-nums">
          <span className="sr-only">Rebaja de </span>−{promo.percent}%
        </span>
        {rest.length > 0 && <span className="mt-[4cqw] text-[9.5cqw] font-semibold tracking-[0.2em] uppercase">{rest.join(" ")}</span>}
      </span>
    </span>
  );
}
