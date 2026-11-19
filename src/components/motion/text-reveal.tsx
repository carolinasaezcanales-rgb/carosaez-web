"use client";

import { motion } from "motion/react";
import { Fragment } from "react";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

type TextRevealProps = {
  /** Texto a revelar palabra por palabra. Envuelve palabras en *asteriscos* para cursiva de acento. */
  text: string;
  as?: "h1" | "h2" | "h3" | "p" | "span";
  className?: string;
  italicClassName?: string;
  delay?: number;
  stagger?: number;
  /** "mount" anima al montar (hero); "inView" al entrar en pantalla. */
  trigger?: "mount" | "inView";
};

function tokenize(text: string) {
  const tokens: { word: string; italic: boolean }[] = [];
  let italic = false;
  for (const raw of text.split(/\s+/).filter(Boolean)) {
    let word = raw;
    const opens = word.startsWith("*");
    if (opens) word = word.slice(1);
    const closes = word.endsWith("*") || word.endsWith("*.") || word.endsWith("*,");
    word = word.replace(/\*(?=[.,]?$)/, "");
    tokens.push({ word, italic: italic || opens });
    if (opens) italic = true;
    if (closes) italic = false;
  }
  return tokens;
}

/** Titular con revelado por palabras enmascaradas, al estilo editorial. */
export function TextReveal({
  text,
  as = "h2",
  className,
  italicClassName = "italic text-bronze",
  delay = 0,
  stagger = 0.06,
  trigger = "inView",
}: TextRevealProps) {
  const Tag = motion[as] as typeof motion.h2;
  const tokens = tokenize(text);
  const label = tokens.map((token) => token.word).join(" ");

  return (
    <Tag
      className={className}
      aria-label={label}
      initial="hidden"
      animate={trigger === "mount" ? "visible" : undefined}
      whileInView={trigger === "inView" ? "visible" : undefined}
      viewport={{ once: true, amount: 0.5 }}
      transition={{ staggerChildren: stagger, delayChildren: delay }}
    >
      {tokens.map((token, index) => (
        <Fragment key={`${token.word}-${index}`}>
          <span aria-hidden className="-mb-[0.14em] inline-block overflow-hidden pb-[0.14em] align-bottom">
            <motion.span
              className={cn("inline-block will-change-transform", token.italic && italicClassName)}
              variants={{
                hidden: { y: "108%", rotate: 2 },
                visible: { y: "0%", rotate: 0, transition: { duration: 1.15, ease } },
              }}
            >
              {token.word}
            </motion.span>
          </span>
          {index < tokens.length - 1 ? " " : null}
        </Fragment>
      ))}
    </Tag>
  );
}
