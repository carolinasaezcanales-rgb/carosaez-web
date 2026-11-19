import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputStyles =
  "h-12 w-full rounded-[2px] border border-line bg-ivory/80 px-4 text-[0.875rem] text-ink placeholder:text-taupe/55 transition-[border-color,background-color] duration-300 hover:border-beige focus:border-gold-deep focus:bg-ivory focus:outline-none aria-[invalid=true]:border-[#b5654f]/70 disabled:opacity-60";

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("eyebrow mb-2.5 block text-[0.625rem] text-taupe", className)} {...props} />;
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputStyles, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputStyles, "h-auto min-h-36 resize-y py-3.5", className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select className={cn(inputStyles, "appearance-none pr-10", className)} {...props}>
        {children}
      </select>
      <ChevronDown
        aria-hidden
        strokeWidth={1.25}
        className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-taupe"
      />
    </div>
  );
}

export function FieldError({ children, id }: { children?: ReactNode; id?: string }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-2 text-[0.75rem] text-[#a2533f]">
      {children}
    </p>
  );
}

/** Campo completo: etiqueta + control + mensaje de error o ayuda. */
export function Field({
  label,
  htmlFor,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <FieldError id={`${htmlFor}-error`}>{error}</FieldError>
      ) : hint ? (
        <p className="mt-2 text-[0.75rem] text-taupe/80">{hint}</p>
      ) : null}
    </div>
  );
}
