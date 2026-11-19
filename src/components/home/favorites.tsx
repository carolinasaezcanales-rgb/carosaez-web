import { ArrowRight } from "lucide-react";
import { ProductTabs } from "@/components/home/product-tabs";
import { Reveal } from "@/components/motion/reveal";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import type { Product } from "@/lib/catalog";

/** "Favoritas de la casa": selección (destacadas por el cálculo de portada) y novedades en pestañas. */
export function Favorites({ selection, newArrivals }: { selection: Product[]; newArrivals: Product[] }) {
  return (
    <section aria-labelledby="favoritas-title" className="py-24 md:py-36">
      <Container>
        <SectionHeading
          eyebrow="Favoritas de la casa"
          title={
            <span id="favoritas-title">
              Las joyas que más <em className="text-bronze">queremos</em>
            </span>
          }
        />
        <Reveal delay={0.1} className="mt-10 md:mt-12">
          <ProductTabs
            label="Favoritas de la casa"
            tabs={[
              { id: "seleccion", label: "Selección de la casa", products: selection },
              { id: "novedades", label: "Novedades", products: newArrivals },
            ]}
          />
        </Reveal>
        <Reveal delay={0.1} className="mt-16 flex justify-center md:mt-20">
          <ButtonLink href="/joyas" variant="outline" size="lg">
            Ver todas las joyas
            <ArrowRight strokeWidth={1.3} />
          </ButtonLink>
        </Reveal>
      </Container>
    </section>
  );
}
