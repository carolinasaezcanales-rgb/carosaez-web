"use client";

import { Loader2 } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { Field, FieldError, Input, Label, Select, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/utils";

export { Field as FormField, FieldError, Label };

/** Versiones compactas (h-10) de los controles de la tienda. */
export function TextInput({ className, ...props }: ComponentProps<typeof Input>) {
  return <Input className={cn("h-10 text-[0.8125rem]", className)} {...props} />;
}
export function SelectInput({ className, ...props }: ComponentProps<typeof Select>) {
  return <Select className={cn("h-10 text-[0.8125rem]", className)} {...props} />;
}
export function TextArea({ className, ...props }: ComponentProps<typeof Textarea>) {
  return <Textarea className={cn("min-h-24 text-[0.8125rem]", className)} {...props} />;
}

export function Checkbox({
  label,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { label: ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-center gap-2.5 text-[0.8125rem] text-ink", className)}>
      <input type="checkbox" className="size-4 accent-[var(--color-bronze)]" {...props} />
      {label}
    </label>
  );
}

/** Interruptor accesible (checkbox con rol switch). */
export function Switch({ label, className, ...props }: Omit<ComponentProps<"input">, "type"> & { label: ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-center justify-between gap-4 text-[0.8125rem] text-ink", className)}>
      <span>{label}</span>
      <span className="relative inline-flex h-5 w-9 shrink-0">
        <input type="checkbox" role="switch" className="peer sr-only" {...props} />
        <span className="absolute inset-0 rounded-full bg-beige transition-colors peer-checked:bg-bronze peer-focus-visible:outline-1 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold-deep" />
        <span className="absolute top-0.5 left-0.5 size-4 rounded-full bg-ivory shadow transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

/** Botón de envío que se bloquea mientras la acción del formulario corre. */
export function SubmitButton({
  children,
  pendingLabel = "Guardando…",
  variant = "primary",
  className,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size="sm" disabled={pending} aria-disabled={pending} className={className}>
      {pending && <Loader2 className="animate-spin" />}
      {pending ? pendingLabel : children}
    </Button>
  );
}

/** Mensaje de resultado de una acción (éxito o error). */
export function FormMessage({ state }: { state?: { ok?: boolean; error?: string; message?: string } }) {
  if (!state?.error && !state?.message) return null;
  return state.error ? (
    <p role="alert" className="text-[0.8125rem] text-(--adm-bad)">
      {state.error}
    </p>
  ) : (
    <p role="status" className="text-[0.8125rem] text-(--adm-ok)">
      {state.message}
    </p>
  );
}

export { Input, Select, Textarea };
