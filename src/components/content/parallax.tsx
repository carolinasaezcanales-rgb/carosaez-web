"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Marco con parallax sutil para fotografía editorial.
 * El contenido (normalmente un `next/image` con `fill`) se mueve dentro del marco al hacer scroll.
 */
export function Parallax({
  children,
  className,
  strength = 8,
}: {
  children: ReactNode;
  className?: string;
  /** Desplazamiento máximo en % de la altura de la capa interior. */
  strength?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [`-${strength}%`, `${strength}%`]);

  return (
    <div ref={ref} className={cn("relative overflow-hidden", className)}>
      <motion.div style={{ y: reduced ? 0 : y }} className="absolute inset-x-0 -top-[12%] -bottom-[12%]">
        {children}
      </motion.div>
    </div>
  );
}
