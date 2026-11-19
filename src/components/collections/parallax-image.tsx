"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import Image, { type StaticImageData } from "next/image";
import { useRef } from "react";
import { cn } from "@/lib/utils";

type ParallaxImageProps = {
  src: StaticImageData;
  alt: string;
  sizes: string;
  /** Desplazamiento máximo como fracción de la altura del marco. */
  strength?: number;
  preload?: boolean;
  /** Entrada con leve zoom out al montar (héroes). */
  settle?: boolean;
  className?: string;
  imageClassName?: string;
};

/** Imagen a sangre dentro de su marco con un parallax suave ligado al scroll. */
export function ParallaxImage({
  src,
  alt,
  sizes,
  strength = 0.08,
  preload = false,
  settle = false,
  className,
  imageClassName,
}: ParallaxImageProps) {
  const frame = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: frame, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [`${-strength * 100}%`, `${strength * 100}%`]);
  const bleed = `${strength * 100 + 1}%`;

  return (
    <div ref={frame} className={cn("absolute inset-0 overflow-hidden", className)}>
      <motion.div
        style={{ y: reduce ? 0 : y, top: `-${bleed}`, bottom: `-${bleed}` }}
        initial={settle ? { scale: 1.08 } : false}
        animate={{ scale: 1 }}
        transition={{ duration: 2.2, ease: [0.22, 1, 0.36, 1] }}
        className="absolute inset-x-0"
      >
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          placeholder="blur"
          preload={preload}
          className={cn("object-cover", imageClassName)}
        />
      </motion.div>
    </div>
  );
}
