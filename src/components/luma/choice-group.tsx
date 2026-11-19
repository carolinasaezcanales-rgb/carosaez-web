"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

type Option<T extends string> = { value: T; label: string };

/** Grupo de opciones tipo radio, con botones grandes para el celular. */
export function ChoiceGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
  error,
  columns = "grid-cols-2 sm:grid-cols-3",
}: {
  legend: string;
  options: readonly Option<T>[];
  value: T | "";
  onChange: (value: T) => void;
  error?: string;
  columns?: string;
}) {
  const name = useId();
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="eyebrow mb-3 text-[0.625rem] text-taupe">{legend}</legend>
      <div className={cn("grid gap-2", columns)}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <label
              key={option.value}
              className={cn(
                "relative flex min-h-12 cursor-pointer items-center justify-center rounded-[2px] border px-3 py-2 text-center text-[0.875rem] transition-colors duration-300 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold-deep",
                selected ? "border-ink bg-ink text-cream" : "border-line bg-ivory/80 text-ink hover:border-beige",
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={selected}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          );
        })}
      </div>
      {error && (
        <p id={`${name}-error`} role="alert" className="mt-2 text-[0.75rem] text-[#a2533f]">
          {error}
        </p>
      )}
    </fieldset>
  );
}
