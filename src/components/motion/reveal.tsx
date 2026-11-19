"use client";

import { motion, type Variants } from "motion/react";
import type { ReactNode } from "react";

const ease = [0.22, 1, 0.36, 1] as const;

type RevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  /** Desplazamiento vertical inicial en px. */
  y?: number;
  blur?: boolean;
  /** Fracción visible necesaria para disparar (0–1). */
  amount?: number;
  as?: "div" | "section" | "li" | "article" | "p" | "span" | "header" | "figure";
};

/** Aparición suave al entrar en viewport: fade + desplazamiento + desenfoque. */
export function Reveal({
  children,
  className,
  delay = 0,
  y = 28,
  blur = true,
  amount = 0.2,
  as = "div",
}: RevealProps) {
  const Component = motion[as] as typeof motion.div;
  return (
    <Component
      className={className}
      initial={{ opacity: 0, y, filter: blur ? "blur(8px)" : "blur(0px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, amount }}
      transition={{ duration: 1.1, delay, ease }}
    >
      {children}
    </Component>
  );
}

const staggerParent: Variants = {
  hidden: {},
  visible: (stagger: number = 0.09) => ({ transition: { staggerChildren: stagger } }),
};

const staggerChild: Variants = {
  hidden: { opacity: 0, y: 26, filter: "blur(6px)" },
  visible: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 1, ease } },
};

/** Contenedor que escalona la aparición de sus `StaggerItem`. */
export function Stagger({
  children,
  className,
  stagger = 0.09,
  amount = 0.15,
  as = "div",
}: {
  children: ReactNode;
  className?: string;
  stagger?: number;
  amount?: number;
  as?: "div" | "ul" | "ol" | "section";
}) {
  const Component = motion[as] as typeof motion.div;
  return (
    <Component
      className={className}
      variants={staggerParent}
      custom={stagger}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount }}
    >
      {children}
    </Component>
  );
}

export function StaggerItem({
  children,
  className,
  as = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "li" | "article";
}) {
  const Component = motion[as] as typeof motion.div;
  return (
    <Component className={className} variants={staggerChild}>
      {children}
    </Component>
  );
}
