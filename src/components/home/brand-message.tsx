import { Gem, Gift, Heart, Leaf, ShieldCheck } from "lucide-react";
import { Sparkle } from "@/components/brand/sparkle";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { TextReveal } from "@/components/motion/text-reveal";
import { Container } from "@/components/ui/container";

const promises = [
  { icon: Leaf, label: ["Acero", "quirúrgico"] },
  { icon: Gem, label: ["Plata", "925"] },
  { icon: ShieldCheck, label: ["Baño de", "oro 18k"] },
  { icon: Gift, label: ["Presentación", "especial"] },
];

/** Mensaje de marca del brand board, sobre rubor. */
export function BrandMessage() {
  return (
    <section aria-labelledby="mensaje-title" className="relative overflow-hidden bg-blush py-24 md:py-32">
      <Sparkle className="absolute top-[14%] left-[9%] size-3 animate-twinkle text-gold/70" />
      <Sparkle className="absolute right-[11%] bottom-[30%] size-2 animate-twinkle text-gold/60 [animation-delay:1.4s]" />
      <Container className="relative flex flex-col items-center text-center">
        <Reveal y={12}>
          <h2 id="mensaje-title" className="eyebrow text-taupe">
            Mensaje de marca
          </h2>
        </Reveal>

        <blockquote className="mt-10 md:mt-12">
          <TextReveal
            as="p"
            text="“Más que joyas, *pequeños recordatorios* de lo increíble que eres.”"
            stagger={0.05}
            className="mx-auto max-w-[19ch] font-serif text-display-lg text-ink"
          />
        </blockquote>

        <Reveal delay={0.4} y={10}>
          <Heart aria-hidden className="mt-10 size-6 text-bronze" strokeWidth={1.1} />
        </Reveal>

        <div aria-hidden className="mt-12 h-px w-full max-w-3xl bg-gradient-to-r from-transparent via-bronze/25 to-transparent" />

        <Stagger as="ul" stagger={0.09} className="mt-12 grid w-full max-w-3xl grid-cols-2 gap-y-10 md:grid-cols-4">
          {promises.map(({ icon: Icon, label }) => (
            <StaggerItem as="li" key={label.join(" ")} className="flex flex-col items-center gap-4">
              <Icon aria-hidden className="size-7 text-bronze" strokeWidth={1.05} />
              <span className="eyebrow text-[0.5625rem] leading-[1.7] text-ink">
                {label[0]}
                <br />
                {label[1]}
              </span>
            </StaggerItem>
          ))}
        </Stagger>

        <Reveal delay={0.2} y={8}>
          <p className="mt-12 max-w-md text-[0.6875rem] leading-relaxed text-taupe">
            El acero quirúrgico 316L es hipoalergénico. Revisa el material y los cuidados de cada pieza en su
            ficha.
          </p>
        </Reveal>
      </Container>
    </section>
  );
}
