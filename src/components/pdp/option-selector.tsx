"use client";

import { motion } from "motion/react";
import { RadioGroup } from "radix-ui";
import { useId, type Ref } from "react";
import type { ProductOption } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

type OptionSelectorProps = {
  option: ProductOption;
  value: string | null;
  onChange: (value: string) => void;
  invalid?: boolean;
  /** Valores sin unidades: se muestran tachados y no se pueden elegir. */
  soldOut?: ReadonlySet<string>;
  labelId: string;
  errorId: string;
  ref?: Ref<HTMLDivElement>;
};

/**
 * Selector de variante como grupo de radios (Radix: flechas, roving focus).
 * Las letras se muestran en una grilla compacta con tipografía serif.
 */
export function OptionSelector({ option, value, onChange, invalid = false, soldOut, labelId, errorId, ref }: OptionSelectorProps) {
  const indicatorId = useId();
  const isLetter = option.name === "Letra";

  return (
    <RadioGroup.Root
      ref={ref}
      value={value ?? ""}
      onValueChange={onChange}
      aria-labelledby={labelId}
      aria-describedby={invalid ? errorId : undefined}
      aria-invalid={invalid || undefined}
      aria-required
      loop
      className={cn(isLetter ? "grid grid-cols-7 gap-1.5 sm:grid-cols-9" : "flex flex-wrap gap-2")}
    >
      {option.values.map((item) => {
        const checked = item === value;
        const unavailable = soldOut?.has(item) ?? false;
        return (
          <RadioGroup.Item
            key={item}
            value={item}
            disabled={unavailable}
            aria-label={unavailable ? `${option.name} ${item}, agotada` : `${option.name} ${item}`}
            className={cn(
              "group/pill relative isolate grid h-11 place-items-center rounded-[2px] border text-ink transition-[border-color,color] duration-300 ease-luxe",
              isLetter
                ? "font-serif text-[1.0625rem] leading-none"
                : "min-w-[4.75rem] px-4 text-[0.8125rem] whitespace-nowrap tabular-nums",
              unavailable && "cursor-not-allowed text-taupe/60 line-through decoration-beige hover:border-line hover:text-taupe/60",
              checked
                ? "border-transparent"
                : invalid
                  ? "border-[#b5654f]/45 text-ink/80 hover:border-ink/40 hover:text-ink"
                  : "border-line text-ink/75 hover:border-ink/40 hover:text-ink",
            )}
          >
            {checked && (
              <motion.span
                layoutId={indicatorId}
                aria-hidden
                className="absolute inset-0 -z-10 rounded-[2px] border border-ink bg-ivory shadow-[0_8px_24px_-16px_rgba(59,50,42,0.45)]"
                transition={{ duration: 0.55, ease }}
              />
            )}
            <span className={cn(checked && "font-medium")}>{item}</span>
          </RadioGroup.Item>
        );
      })}
    </RadioGroup.Root>
  );
}
