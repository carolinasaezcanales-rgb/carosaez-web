import { Sparkle } from "@/components/brand/sparkle";
import { cn } from "@/lib/utils";

/** Avatar de Luma: círculo arena con la chispa de la marca. */
export function LumaMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-full border border-beige bg-ivory text-gold-deep", className)}>
      <Sparkle className="size-[42%]" />
    </span>
  );
}
