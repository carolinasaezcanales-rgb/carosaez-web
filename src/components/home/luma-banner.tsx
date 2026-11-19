import { ArrowRight } from "lucide-react";
import { Sparkle } from "@/components/brand/sparkle";
import { Reveal } from "@/components/motion/reveal";
import { TextReveal } from "@/components/motion/text-reveal";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";

const steps = ["Cuéntale para quién es", "Elige presupuesto y estilo", "Recibe tu selección"];

/** Invitación a Luma, la asesora de joyas con IA. */
export function LumaBanner() {
  return (
    <section aria-label="Luma, asesora de joyas con IA" className="bg-sand py-24 md:py-32">
      <Container className="flex flex-col items-center text-center">
        <Reveal y={12}>
          <p className="eyebrow flex items-center gap-3 text-taupe">
            <Sparkle className="size-2.5 text-gold-deep" />
            Asesora de joyas con IA
          </p>
        </Reveal>
        <TextReveal
          as="h2"
          text="Deja que Luma elija *por ti.*"
          className="mt-6 max-w-3xl font-serif text-display-lg text-ink"
        />
        <Reveal delay={0.15} y={14}>
          <p className="mx-auto mt-7 max-w-xl text-[1rem] leading-relaxed text-taupe">
            Cuéntale a quién quieres regalar, tu presupuesto y tu estilo, con o sin foto. Luma elige entre nuestras
            piezas las que mejor van y te explica por qué.
          </p>
        </Reveal>
        <Reveal delay={0.2} y={12}>
          <ol className="mt-9 flex flex-col items-center gap-3 text-[0.875rem] text-ink sm:flex-row sm:gap-8">
            {steps.map((step, index) => (
              <li key={step} className="flex items-center gap-3">
                <span className="grid size-7 place-items-center rounded-full border border-gold/60 text-[0.75rem] text-gold-deep tabular-nums">
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </Reveal>
        <Reveal delay={0.25} y={12} className="mt-10 w-full sm:w-auto">
          <ButtonLink href="/luma" size="lg" className="w-full sm:w-auto">
            Probar con Luma
            <ArrowRight strokeWidth={1.3} />
          </ButtonLink>
        </Reveal>
      </Container>
    </section>
  );
}
