"use client";

import { motion, useReducedMotion, useScroll, useSpring } from "motion/react";
import { useRef } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { cn } from "@/lib/utils";

export type ProcessStep = { title: string; text: string; detail: string };

const ease = [0.22, 1, 0.36, 1] as const;

/** Línea de tiempo vertical cuyo filete dorado se dibuja con el scroll. */
export function ProcessTimeline({ steps, className }: { steps: ProcessStep[]; className?: string }) {
  const ref = useRef<HTMLOListElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 75%", "end 55%"] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.4 });

  return (
    <ol ref={ref} className={cn("relative", className)}>
      <span aria-hidden className="absolute top-2 bottom-2 left-[1.1875rem] w-px bg-line" />
      <motion.span
        aria-hidden
        style={{ scaleY: reduced ? 1 : progress }}
        className="absolute top-2 bottom-2 left-[1.1875rem] w-px origin-top bg-gradient-to-b from-gold via-gold to-gold-deep"
      />
      {steps.map((step, index) => (
        <motion.li
          key={step.title}
          initial={{ opacity: 0, y: 24, filter: "blur(6px)" }}
          whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          viewport={{ once: true, amount: 0.6 }}
          transition={{ duration: 1, ease }}
          className="relative grid grid-cols-[2.5rem_1fr] gap-x-6 pb-14 last:pb-0 md:gap-x-10 md:pb-20"
        >
          <span className="relative z-10 grid size-10 place-items-center rounded-full border border-beige bg-cream text-gold">
            <Sparkle className="size-3" />
          </span>
          <div className="pt-1.5">
            <p className="eyebrow text-[0.625rem] text-taupe">
              Paso {String(index + 1).padStart(2, "0")} <span className="mx-2 text-gold">·</span> {step.detail}
            </p>
            <h3 className="mt-4 font-serif text-display-sm text-ink">{step.title}</h3>
            <p className="mt-4 max-w-md text-[0.9375rem] leading-relaxed text-taupe">{step.text}</p>
          </div>
        </motion.li>
      ))}
    </ol>
  );
}
