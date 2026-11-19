"use client";

import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { sortLabels, type EffectiveSort } from "@/components/shop/filters";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

type SortMenuProps = {
  value: EffectiveSort;
  options: EffectiveSort[];
  onChange: (value: EffectiveSort) => void;
};

/** Selector de orden de escritorio. */
export function SortMenu({ value, options, onChange }: SortMenuProps) {
  const [open, setOpen] = useState(false);

  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenu.Trigger
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-ink transition-colors duration-300",
          open ? "border-ink/70" : "border-line hover:border-ink/40",
        )}
      >
        <span className="eyebrow text-[0.625rem]">Ordenar</span>
        <span className="hidden text-[0.75rem] text-taupe xl:inline">· {sortLabels[value]}</span>
        <span className="sr-only xl:hidden">: {sortLabels[value]}</span>
        <ChevronDown
          aria-hidden
          strokeWidth={1.25}
          className={cn("size-3.5 transition-transform duration-500 ease-luxe", open && "rotate-180")}
        />
      </DropdownMenu.Trigger>

      <AnimatePresence>
        {open && (
          <DropdownMenu.Portal forceMount>
            <DropdownMenu.Content forceMount asChild align="end" sideOffset={14} collisionPadding={24}>
              <motion.div
                initial={{ opacity: 0, y: -8, filter: "blur(5px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
                transition={{ duration: 0.4, ease }}
                className="z-50 min-w-60 rounded-[3px] border border-line bg-ivory/95 p-1.5 shadow-[0_30px_70px_-35px_rgba(59,50,42,0.45)] backdrop-blur-xl"
              >
                <DropdownMenu.Label className="eyebrow px-3 pt-2.5 pb-2 text-[0.5625rem] text-taupe">
                  Ordenar por
                </DropdownMenu.Label>
                <DropdownMenu.RadioGroup value={value} onValueChange={(next) => onChange(next as EffectiveSort)}>
                  {options.map((option) => (
                    <DropdownMenu.RadioItem
                      key={option}
                      value={option}
                      className="flex h-10 cursor-pointer items-center justify-between gap-6 rounded-[2px] px-3 text-[0.8125rem] text-ink/80 outline-none transition-colors data-[highlighted]:bg-sand data-[highlighted]:text-ink data-[state=checked]:text-ink"
                    >
                      {sortLabels[option]}
                      <DropdownMenu.ItemIndicator>
                        <Sparkle className="size-2.5 text-gold" />
                      </DropdownMenu.ItemIndicator>
                    </DropdownMenu.RadioItem>
                  ))}
                </DropdownMenu.RadioGroup>
              </motion.div>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        )}
      </AnimatePresence>
    </DropdownMenu.Root>
  );
}
