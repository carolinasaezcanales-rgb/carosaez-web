"use client";

import { motion } from "motion/react";
import { Sparkle } from "@/components/brand/sparkle";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

/** Diamante facetado de línea fina, como el ícono de "materiales de calidad" del brand board. */
function Diamond({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 54" fill="none" className={className} aria-hidden>
      <path
        d="M15 3h34l12 14L32 51 3 17 15 3Z"
        fill="var(--color-ivory)"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M3 17h58M15 3l8 14 9 34M49 3l-8 14-9 34M23 17 32 3l9 14"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
        opacity="0.75"
      />
    </svg>
  );
}

/**
 * "404" editorial: el cero es un anillo dorado y su diamante cae en su lugar.
 * Puramente decorativo (aria-hidden); el mensaje accesible va en el h1.
 */
export function LostRing({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative flex items-end justify-center font-serif leading-[0.82] tracking-[-0.04em] text-ink select-none",
        className,
      )}
    >
      <Digit delay={0.05}>4</Digit>
      <span className="relative mx-[0.03em] inline-block">
        <span className="-mb-[0.08em] inline-block overflow-hidden pb-[0.08em] align-bottom">
          <motion.span
            className="shimmer-gold inline-block"
            initial={{ y: "105%", backgroundPosition: "200% 0" }}
            animate={{ y: "0%", backgroundPosition: ["200% 0", "-200% 0"] }}
            transition={{
              y: { duration: 1.2, delay: 0.15, ease },
              backgroundPosition: { duration: 7, repeat: Infinity, ease: "linear", delay: 1.2 },
            }}
          >
            0
          </motion.span>
        </span>
        {/* Diamante engastado sobre el aro */}
        <motion.span
          className="absolute bottom-[0.86em] left-1/2 block w-[0.24em] -translate-x-1/2 text-gold-deep"
          initial={{ y: "-140%", opacity: 0, rotate: -18 }}
          animate={{ y: "0%", opacity: 1, rotate: 0 }}
          transition={{ duration: 1.1, delay: 1, ease }}
        >
          <Diamond className="w-full" />
          <motion.span
            className="absolute -top-[0.16em] -right-[0.2em] block text-gold"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.7, delay: 1.7, ease }}
          >
            <Sparkle className="size-[0.11em] animate-twinkle" />
          </motion.span>
        </motion.span>
      </span>
      <Digit delay={0.25}>4</Digit>
    </div>
  );
}

function Digit({ children, delay }: { children: string; delay: number }) {
  return (
    <span className="-mb-[0.08em] inline-block overflow-hidden pb-[0.08em] align-bottom">
      <motion.span
        className="inline-block"
        initial={{ y: "105%" }}
        animate={{ y: "0%" }}
        transition={{ duration: 1.2, delay, ease }}
      >
        {children}
      </motion.span>
    </span>
  );
}
