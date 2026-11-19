"use client";

import { Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Sección numerada del checkout; el número se vuelve ✓ cuando está completa. */
export function CheckoutSection({
  id,
  step,
  title,
  description,
  complete,
  children,
  className,
}: {
  id: string;
  step: number;
  title: string;
  description?: string;
  complete: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={`${id}-titulo`} className={cn("border-t border-line py-10 first:border-t-0 first:pt-0", className)}>
      <div className="flex items-center gap-4">
        <span
          aria-hidden
          className={cn(
            "relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border font-serif text-[1rem] transition-colors duration-500",
            complete ? "border-gold bg-gold text-ivory" : "border-beige text-bronze",
          )}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={complete ? "ok" : "step"}
              initial={{ y: 14, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -14, opacity: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="grid place-items-center"
            >
              {complete ? <Check className="size-4" strokeWidth={1.6} /> : step}
            </motion.span>
          </AnimatePresence>
        </span>
        <div>
          <h2 id={`${id}-titulo`} className="font-serif text-[1.6rem] leading-tight text-ink">
            {title}
            {complete && <span className="sr-only"> (completo)</span>}
          </h2>
          {description && <p className="mt-0.5 text-[0.75rem] text-taupe">{description}</p>}
        </div>
      </div>
      <div className="mt-7">{children}</div>
    </section>
  );
}
