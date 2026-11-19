import { cn } from "@/lib/utils";

/** Estrella de cuatro puntas, el ornamento firma de la marca. */
export function Sparkle({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={cn("size-3 shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <path d="M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z" />
    </svg>
  );
}

/** Línea fina — estrella — línea fina. */
export function StarDivider({
  className,
  lineClassName,
  starClassName,
}: {
  className?: string;
  lineClassName?: string;
  starClassName?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3 text-gold", className)} aria-hidden>
      <span className={cn("h-px flex-1 bg-current opacity-60", lineClassName)} />
      <Sparkle className={cn("size-2.5", starClassName)} />
      <span className={cn("h-px flex-1 bg-current opacity-60", lineClassName)} />
    </div>
  );
}
