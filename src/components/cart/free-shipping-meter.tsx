"use client";

import { motion } from "motion/react";
import { Sparkle } from "@/components/brand/sparkle";
import { formatPrice } from "@/lib/format";
import { useShippingEstimate } from "@/stores/shipping";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

/** Barra de avance hacia el envío gratis, con la estrella de marca como marcador. */
export function FreeShippingMeter({
  progress: progressProp,
  remaining: remainingProp,
  qualifies: qualifiesProp,
  subtotal,
  className,
}: {
  progress: number;
  remaining: number;
  qualifies: boolean;
  /** Subtotal de la bolsa: con él la barra usa el umbral vigente del servidor (ajustes de la tienda). */
  subtotal?: number;
  className?: string;
}) {
  const threshold = useShippingEstimate((state) => state.threshold);
  const live = threshold !== null && threshold > 0 && subtotal !== undefined;
  const qualifies = live ? subtotal > 0 && subtotal >= threshold : qualifiesProp;
  const remaining = live ? Math.max(0, threshold - subtotal) : remainingProp;
  const progress = live ? Math.min(1, subtotal / threshold) : progressProp;
  const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);

  return (
    <div className={className}>
      <p aria-live="polite" className="flex min-h-5 items-center gap-2 text-[0.8125rem] leading-snug text-ink">
        {qualifies ? (
          <>
            <Sparkle className="size-2.5 animate-twinkle text-gold" />
            <span className="font-serif text-[0.98rem] text-bronze italic">¡Tu envío es gratis!</span>
          </>
        ) : (
          <span>
            Te faltan <strong className="font-semibold tabular-nums">{formatPrice(remaining)}</strong> para el envío
            gratis
          </span>
        )}
      </p>
      <div
        role="progressbar"
        aria-label="Avance hacia el envío gratis"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="relative mt-3.5 h-[3px] rounded-full bg-beige/70"
      >
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-gold-light via-gold to-gold-deep"
          initial={{ width: "0%" }}
          animate={{ width: `${percent}%` }}
          transition={{ duration: 1.1, ease, delay: 0.15 }}
        />
        <motion.span
          aria-hidden
          className="absolute top-1/2 grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-cream"
          initial={{ left: "0%" }}
          animate={{ left: `${percent}%` }}
          transition={{ duration: 1.1, ease, delay: 0.15 }}
        >
          <Sparkle
            className={cn(
              "size-3 text-gold drop-shadow-[0_0_5px_rgba(201,169,100,0.65)]",
              qualifies && "animate-twinkle text-gold-deep",
            )}
          />
        </motion.span>
      </div>
    </div>
  );
}
