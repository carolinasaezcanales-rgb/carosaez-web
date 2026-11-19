import { GuideCard } from "@/components/guides/guide-parts";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { guides } from "@/lib/guides";

/** Guías de compra en la portada: enlaces internos hacia ellas y una salida para quien aún no sabe qué elegir. */
export function GuidesTeaser() {
  return (
    <section aria-labelledby="guias-titulo" className="border-t border-line py-24 md:py-32">
      <Container>
        <SectionHeading
          eyebrow="Guías"
          title={
            <span id="guias-titulo">
              Elige con <em className="text-bronze">calma</em>
            </span>
          }
          description="Lo que conviene saber antes de elegir o regalar una joya, con piezas reales de la tienda."
          ornament
        />
        <Stagger as="ul" className="mt-14 grid gap-x-8 gap-y-14 sm:grid-cols-2 md:mt-16 lg:grid-cols-3">
          {guides.map((guide) => (
            <StaggerItem as="li" key={guide.slug}>
              <GuideCard guide={guide} heading="h3" />
            </StaggerItem>
          ))}
        </Stagger>
      </Container>
    </section>
  );
}
