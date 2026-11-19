import { TextReveal } from "@/components/motion/text-reveal";

type ProseRevealProps = {
  /** Admite *cursiva* de acento, como TextReveal. */
  text: string;
  as?: "p" | "div" | "blockquote";
  className?: string;
  italicClassName?: string;
  delay?: number;
  stagger?: number;
};

/**
 * Párrafo revelado palabra por palabra (TextReveal) que sigue siendo legible
 * para lectores de pantalla: el texto plano va en `sr-only` y la animación queda oculta.
 */
export function ProseReveal({ text, as: Tag = "p", className, italicClassName, delay, stagger = 0.035 }: ProseRevealProps) {
  return (
    <Tag className={className}>
      <span className="sr-only">{text.replace(/\*/g, "")}</span>
      <span aria-hidden="true" className="block">
        <TextReveal as="span" text={text} italicClassName={italicClassName} delay={delay} stagger={stagger} />
      </span>
    </Tag>
  );
}
