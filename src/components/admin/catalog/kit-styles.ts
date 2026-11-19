import { cn } from "@/lib/utils";

/** Estilos de botón sin "use client": usables desde Server Components. */
export type BtnVariant = "primary" | "outline" | "ghost" | "danger" | "gold";
const btnVariants: Record<BtnVariant, string> = {
  primary: "bg-ink text-cream hover:bg-bronze",
  gold: "bg-gold text-ink hover:bg-gold-deep hover:text-ivory",
  outline: "border border-ink/25 text-ink hover:border-ink hover:bg-ink hover:text-cream",
  ghost: "text-ink hover:bg-sand",
  danger: "border border-(--adm-bad)/50 text-(--adm-bad) hover:bg-(--adm-bad) hover:text-white",
};

export const btn = (variant: BtnVariant = "primary", size: "sm" | "md" | "icon" = "md", className?: string) =>
  cn(
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-[2px] font-sans text-[0.6875rem] font-medium tracking-[0.18em] whitespace-nowrap uppercase transition-colors duration-300 select-none disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-3.5 [&_svg]:shrink-0",
    size === "sm" && "h-8 px-3",
    size === "md" && "h-10 px-5",
    size === "icon" && "size-8 px-0",
    btnVariants[variant],
    className,
  );
