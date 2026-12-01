import { ArrowRight, Check } from "lucide-react";
import { Seal } from "@/components/brand/logo";
import { Sparkle } from "@/components/brand/sparkle";
import { ParallaxImage } from "@/components/home/parallax";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { TextReveal } from "@/components/motion/text-reveal";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { formatPrice } from "@/lib/format";
import { photos } from "@/lib/images";
import { commerce } from "@/lib/site";

const details = [
  "Caja firma marfil con nuestro logo en dorado",
  "Tarjeta dedicatoria con tu mensaje escrito a mano",
  "Sobre de gamuza con nuestro sello, para guardarla",
  `Envío gratis sobre ${formatPrice(commerce.freeShippingThreshold)}`,
];

/** Experiencia de regalo: pantalla completa; el texto vive en el espacio libre de la foto de packaging, sobre un velo crema que lo hace legible. */
export function GiftExperience() {
  return (
    <section className="relative lg:flex lg:min-h-[100svh] lg:items-center lg:justify-end lg:overflow-hidden">
      <Reveal amount={0.1} className="relative lg:absolute lg:inset-0">
        <ParallaxImage
          src={photos.editorialPackaging}
          alt="Caja de regalo Caro Sáez abierta con un collar de corazón de cristal, papel de seda y tarjeta dedicatoria atada con cinta de lino"
          sizes="100vw"
          strength={5}
          className="aspect-[4/3] w-full sm:aspect-[16/9] lg:aspect-auto lg:size-full"
          imageClassName="object-[72%_50%]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 hidden bg-gradient-to-l from-cream via-cream/80 to-transparent lg:block lg:from-[34%] lg:via-[44%] lg:to-[58%]"
        />
        <Reveal
          delay={0.3}
          className="absolute right-4 bottom-0 z-10 translate-y-1/2 rounded-full bg-cream p-2 shadow-[0_24px_50px_-28px_rgba(59,50,42,0.5)] lg:right-auto lg:bottom-14 lg:left-[44%] lg:translate-y-0"
        >
          <Seal spin className="size-24 md:size-32" />
        </Reveal>
      </Reveal>

      <Container className="relative lg:flex lg:justify-end">
        <div className="pt-20 pb-20 lg:w-[44%] lg:py-24">
          <Reveal y={12}>
            <p className="eyebrow flex items-center gap-3 text-taupe lg:text-ink/80">
              <Sparkle className="size-2.5 text-gold lg:text-gold-deep" />
              Experiencia de regalo
            </p>
          </Reveal>
          <TextReveal
            as="h2"
            text="Cada joya llega lista para *regalar.*"
            className="mt-6 font-serif text-display-lg text-ink"
          />
          <Reveal delay={0.15} y={14}>
            <p className="mt-7 max-w-md text-[1.0625rem] leading-relaxed text-ink/80">
              Preparamos cada pedido a mano, con el cariño de quien envuelve un regalo propio. Tú eliges la
              joya; del resto nos encargamos.
            </p>
          </Reveal>

          <Stagger as="ul" stagger={0.08} className="mt-9 max-w-md border-t border-ink/15">
            {details.map((detail) => (
              <StaggerItem
                as="li"
                key={detail}
                className="flex items-center gap-4 border-b border-ink/15 py-3.5 text-[0.9375rem] font-medium text-ink"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-full border border-gold-deep/60 bg-ivory/60 text-gold-deep">
                  <Check aria-hidden className="size-3.5" strokeWidth={1.4} />
                </span>
                {detail}
              </StaggerItem>
            ))}
          </Stagger>

          <Reveal delay={0.2} y={12} className="mt-10">
            <ButtonLink href="/joyas/categoria/sets" size="lg" className="w-full sm:w-auto">
              Regalos con significado
              <ArrowRight strokeWidth={1.3} />
            </ButtonLink>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
