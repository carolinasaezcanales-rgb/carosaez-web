"use client";

import { motion, useScroll, useTransform } from "motion/react";
import Image, { type StaticImageData } from "next/image";
import { useRef } from "react";
import { cn } from "@/lib/utils";

/** Foto con un leve desplazamiento vertical al hacer scroll (parallax). */
export function ParallaxImage({
  src,
  alt,
  sizes,
  className,
}: {
  src: StaticImageData;
  alt: string;
  sizes: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["-7%", "7%"]);

  return (
    <div ref={ref} className={cn("relative overflow-hidden bg-sand", className)}>
      <motion.div style={{ y }} className="absolute -inset-y-[8%] inset-x-0">
        <Image src={src} alt={alt} fill sizes={sizes} placeholder="blur" className="object-cover" />
      </motion.div>
    </div>
  );
}
