import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Piezas del portal de vendedoras. Pensadas para personas que lo usan desde el celular y poco el computador:
 * texto de 17 px o más, botones de al menos 56 px de alto, contraste alto y una acción principal por pantalla.
 * Mantienen la línea de marca (crema, bronce, dorado, esquinas casi rectas).
 */

export type BigVariant = "primary" | "whatsapp" | "gold" | "outline" | "ghost" | "danger";

const variants: Record<BigVariant, string> = {
  primary: "bg-bronze text-ivory hover:bg-ink focus-visible:bg-ink",
  whatsapp: "bg-[#1b7a48] text-white hover:bg-[#14633a] focus-visible:bg-[#14633a]",
  gold: "bg-gold text-ink hover:bg-gold-deep hover:text-ivory",
  outline: "border-[1.5px] border-bronze/70 bg-ivory/60 text-ink hover:border-ink hover:bg-sand",
  ghost: "text-bronze underline decoration-gold decoration-1 underline-offset-4 hover:text-ink",
  danger: "border-[1.5px] border-[#a2533f]/70 bg-ivory/60 text-[#8a3f2d] hover:bg-[#f7e9e4]",
};

export function bigButtonStyles({ variant = "primary", huge, inline, className }: { variant?: BigVariant; huge?: boolean; inline?: boolean; className?: string } = {}) {
  return cn(
    "inline-flex items-center justify-center gap-3 rounded-[3px] px-6 text-center font-sans font-medium leading-snug transition-colors duration-300 select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-[1.35em] [&_svg]:shrink-0",
    huge ? "min-h-[4.25rem] py-4 text-[1.1875rem]" : "min-h-14 py-3 text-[1.0625rem]",
    inline ? "w-auto" : "w-full",
    variants[variant],
    className,
  );
}

export function BigButton({ variant, huge, inline, className, type = "button", ...props }: ComponentProps<"button"> & { variant?: BigVariant; huge?: boolean; inline?: boolean }) {
  return <button type={type} className={bigButtonStyles({ variant, huge, inline, className })} {...props} />;
}

export function BigLink({ variant, huge, inline, className, ...props }: ComponentProps<typeof Link> & { variant?: BigVariant; huge?: boolean; inline?: boolean }) {
  return <Link className={bigButtonStyles({ variant, huge, inline, className })} {...props} />;
}

export function BigAnchor({ variant, huge, inline, className, ...props }: ComponentProps<"a"> & { variant?: BigVariant; huge?: boolean; inline?: boolean }) {
  return <a className={bigButtonStyles({ variant, huge, inline, className })} {...props} />;
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-[3px] border border-line bg-ivory/80 p-5 sm:p-7", className)} {...props} />;
}

/** Título de página: etiqueta pequeña + titular en serif con acento en cursiva bronce (usa *texto*). */
export function PageTitle({ eyebrow, children, lead }: { eyebrow?: string; children: ReactNode; lead?: ReactNode }) {
  return (
    <header className="mb-7 md:mb-9">
      {eyebrow && <p className="eyebrow text-[0.8125rem] text-bronze">{eyebrow}</p>}
      <h1 className="mt-3 font-serif text-[2rem] leading-[1.12] text-ink md:text-[2.5rem] [&_em]:text-bronze">{children}</h1>
      {lead && <p className="mt-3 max-w-xl text-[1.0625rem] leading-relaxed text-ink/80">{lead}</p>}
    </header>
  );
}

export function SectionTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn("font-serif text-[1.5rem] leading-tight text-ink [&_em]:text-bronze", className)}>{children}</h2>;
}

const noticeTones = {
  info: { box: "border-gold/60 bg-gold-light/25", icon: Info, color: "text-gold-deep" },
  ok: { box: "border-[#1b7a48]/40 bg-[#e8f3ec]", icon: CheckCircle2, color: "text-[#1b7a48]" },
  error: { box: "border-[#a2533f]/50 bg-[#f7e9e4]", icon: AlertCircle, color: "text-[#a2533f]" },
} as const;

export function Notice({ tone = "info", children, className, id }: { tone?: keyof typeof noticeTones; children: ReactNode; className?: string; id?: string }) {
  const t = noticeTones[tone];
  const Icon = t.icon;
  return (
    <div id={id} role={tone === "error" ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-[3px] border px-4 py-3.5 text-[1.0625rem] leading-relaxed text-ink", t.box, className)}>
      <Icon className={cn("mt-0.5 size-6 shrink-0", t.color)} strokeWidth={1.4} aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function StatusPill({ tone, children }: { tone: "wait" | "ok" | "done" | "off"; children: ReactNode }) {
  const styles = {
    wait: "bg-gold-light/50 text-[#6b5320]",
    ok: "bg-[#dcefe3] text-[#14633a]",
    done: "bg-sand text-ink",
    off: "bg-[#f1e2dc] text-[#8a3f2d]",
  } as const;
  return <span className={cn("inline-flex items-center rounded-[2px] px-2.5 py-1 text-[0.9375rem] font-medium leading-none", styles[tone])}>{children}</span>;
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cn("inline-block size-5 animate-spin rounded-full border-2 border-current border-t-transparent", className)} />;
}
