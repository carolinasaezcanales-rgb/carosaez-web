import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type RadioCardProps = {
  name: string;
  value: string;
  checked: boolean;
  onChange: (value: string) => void;
  title: string;
  description: string;
  icon?: ReactNode;
  aside?: ReactNode;
  hint?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
};

/** Opción de radio nativa con aspecto de tarjeta (envío y pago). */
export function RadioCard({
  name,
  value,
  checked,
  onChange,
  title,
  description,
  icon,
  aside,
  hint,
  disabled,
  invalid,
  describedBy,
}: RadioCardProps) {
  const id = `checkout-${name}-${value}`;
  return (
    <label
      htmlFor={id}
      className={cn(
        "group relative flex cursor-pointer items-center gap-4 rounded-[3px] border bg-ivory/60 px-4 py-4 transition-[border-color,background-color,box-shadow] duration-500 ease-luxe sm:px-5",
        "border-line hover:border-beige has-checked:border-ink/60 has-checked:bg-ivory has-checked:shadow-[0_16px_40px_-28px_rgba(59,50,42,0.55)]",
        "has-focus-visible:outline has-focus-visible:outline-1 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold-deep",
        "has-disabled:cursor-not-allowed has-disabled:bg-transparent has-disabled:opacity-60 has-disabled:hover:border-line",
        invalid && "border-[#b5654f]/60",
      )}
    >
      <input
        id={id}
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange(value)}
        aria-describedby={describedBy}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="grid size-[1.125rem] shrink-0 place-items-center rounded-full border border-taupe/45 transition-colors duration-300 peer-checked:border-ink"
      >
        <span className="size-2 scale-0 rounded-full bg-ink transition-transform duration-500 ease-luxe group-has-checked:scale-100" />
      </span>
      {icon && (
        <span className="hidden size-10 shrink-0 place-items-center rounded-full border border-beige text-bronze sm:grid [&_svg]:size-4">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[0.875rem] font-medium text-ink">{title}</span>
        <span className="mt-0.5 block text-[0.75rem] leading-snug text-taupe">{description}</span>
        {hint && <span className="mt-1 block text-[0.6875rem] text-bronze">{hint}</span>}
      </span>
      {aside && <span className="shrink-0 text-right text-[0.8125rem] text-ink tabular-nums">{aside}</span>}
    </label>
  );
}
