import { Gem, Gift, Leaf, Sparkles } from "lucide-react";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { Container } from "@/components/ui/container";
import { cn } from "@/lib/utils";

const values = [
  { icon: Gem, title: ["Materiales", "de calidad"], text: "Plata 925 y acero 316L" },
  { icon: Sparkles, title: ["Diseños", "atemporales"], text: "Piezas que no pasan de moda" },
  { icon: Leaf, title: ["Acero 316L", "hipoalergénico"], text: "Acero quirúrgico de grado médico" },
  { icon: Gift, title: ["Ideales", "para regalar"], text: "Caja firma en cada pedido" },
];

/** Los cuatro valores del brand board, con iconos de línea fina y filetes verticales. */
export function ValuesBar() {
  return (
    <section aria-labelledby="valores-title" className="border-y border-line bg-ivory/70">
      <h2 id="valores-title" className="sr-only">
        Lo que nos define
      </h2>
      <Container>
        <Stagger as="ul" stagger={0.1} className="grid grid-cols-2 lg:grid-cols-4">
          {values.map(({ icon: Icon, title, text }, index) => (
            <StaggerItem
              as="li"
              key={text}
              className={cn(
                "relative flex flex-col items-center px-3 py-10 text-center md:py-14",
                // Filetes: verticales entre columnas, horizontal entre filas (2×2 en móvil).
                index % 2 === 1 &&
                  "before:absolute before:top-1/2 before:left-0 before:h-16 before:w-px before:-translate-y-1/2 before:bg-line",
                index === 2 &&
                  "lg:before:absolute lg:before:top-1/2 lg:before:left-0 lg:before:h-16 lg:before:w-px lg:before:-translate-y-1/2 lg:before:bg-line",
                index >= 2 &&
                  "after:absolute after:top-0 after:left-1/2 after:h-px after:w-2/3 after:-translate-x-1/2 after:bg-line lg:after:hidden",
              )}
            >
              <Icon aria-hidden className="size-7 text-bronze" strokeWidth={1.05} />
              <h3 className="eyebrow mt-5 text-[0.625rem] leading-[1.7] text-ink">
                {title[0]}
                <br />
                {title[1]}
              </h3>
              <p className="mt-2 text-[0.75rem] leading-snug text-taupe">{text}</p>
            </StaggerItem>
          ))}
        </Stagger>
      </Container>
    </section>
  );
}
