"use client";

import { motion, useReducedMotion, useScroll, useTransform, type MotionStyle } from "motion/react";
import Image, { type StaticImageData } from "next/image";
import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const translateFrom = {
  base: "[translate:0_var(--parallax-y)]",
  md: "md:[translate:0_var(--parallax-y)]",
  lg: "lg:[translate:0_var(--parallax-y)]",
} as const;

/**
 * Bloque que flota a distinta velocidad que el scroll.
 * `distance` en px: positivo = se queda atrás (sube más lento), negativo = se adelanta.
 * `from` limita el efecto a un breakpoint (p. ej. carriles horizontales en móvil).
 */
export function Parallax({
  children,
  className,
  innerClassName,
  distance = 48,
  from = "base",
}: {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  distance?: number;
  from?: keyof typeof translateFrom;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(
    scrollYProgress,
    [0, 1],
    reduce ? ["0px", "0px"] : [`${distance}px`, `${-distance}px`],
  );

  return (
    <div ref={ref} className={className}>
      <motion.div
        style={{ "--parallax-y": y } as MotionStyle}
        className={cn("h-full w-full will-change-[translate]", translateFrom[from], innerClassName)}
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Foto con parallax dentro de su marco: la imagen se desliza suavemente
 * mientras el marco recorre la pantalla. Usar dentro de una caja con alto
 * definido (aspect-ratio o alto explícito).
 */
export function ParallaxImage({
  src,
  alt,
  sizes,
  className,
  imageClassName,
  strength = 8,
  children,
}: {
  src: StaticImageData;
  alt: string;
  sizes: string;
  className?: string;
  imageClassName?: string;
  /** Recorrido máximo en % del alto de la imagen. */
  strength?: number;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(
    scrollYProgress,
    [0, 1],
    reduce ? ["0%", "0%"] : [`${-strength}%`, `${strength}%`],
  );

  return (
    <div ref={ref} className={cn("relative overflow-hidden bg-sand", className)}>
      <motion.div style={{ y }} className="absolute inset-x-0 -top-[10%] h-[120%]">
        <Image src={src} alt={alt} fill sizes={sizes} placeholder="blur" className={cn("object-cover", imageClassName)} />
      </motion.div>
      {children}
    </div>
  );
}
