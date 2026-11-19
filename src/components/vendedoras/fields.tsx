import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const bigInputStyles =
  "h-14 w-full rounded-[3px] border-[1.5px] border-beige bg-ivory px-4 text-[1.0625rem] text-ink placeholder:text-taupe/70 transition-[border-color,box-shadow] duration-300 hover:border-bronze/50 focus:border-gold-deep focus:shadow-[0_0_0_3px_rgba(201,169,100,0.28)] focus:outline-none aria-[invalid=true]:border-[#a2533f] disabled:opacity-60";

export function BigInput({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(bigInputStyles, className)} {...props} />;
}

export function BigSelect({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select className={cn(bigInputStyles, "appearance-none pr-12", className)} {...props}>
        {children}
      </select>
      <ChevronDown aria-hidden strokeWidth={1.4} className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-bronze" />
    </div>
  );
}

/** Campo con etiqueta legible (no en versalitas), ayuda y error asociado para lectores de pantalla. */
export function BigField({ label, htmlFor, error, hint, optional, className, children }: { label: string; htmlFor: string; error?: string; hint?: string; optional?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-2 block text-[1.0625rem] font-medium text-ink">
        {label}
        {optional && <span className="ml-2 font-normal text-ink/60">(si quieres)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="mt-2 text-[1rem] leading-snug font-medium text-[#a2533f]">
          {error}
        </p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="mt-2 text-[1rem] leading-snug text-ink/70">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
