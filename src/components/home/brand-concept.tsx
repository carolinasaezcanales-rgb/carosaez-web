import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Sparkle, StarDivider } from "@/components/brand/sparkle";
import { Parallax, ParallaxImage } from "@/components/home/parallax";
import { Reveal } from "@/components/motion/reveal";
import { TextReveal } from "@/components/motion/text-reveal";
import { Container } from "@/components/ui/container";
import { photos } from "@/lib/images";
import { cn } from "@/lib/utils";

const facts = [
  { value: "925", label: "Plata de ley" },
  { value: "18k", label: "Baño de oro" },
  { value: "316L", label: "Acero quirúrgico" },
];

/** Concepto de marca: dos fotos superpuestas y el texto del brand board. */
export function BrandConcept() {
  return (
    <section className="relative overflow-hidden bg-ivory/60 py-24 md:py-36">
      <Container className="grid items-center gap-20 lg:grid-cols-12 lg:gap-8">
        <div className="relative pb-14 lg:col-span-6 lg:pb-20">
          <div aria-hidden className="absolute -top-[6%] left-[22%] h-[78%] w-[64%] rounded-t-full bg-sand" />
          <Reveal amount={0.1} className="relative w-[80%]">
            <ParallaxImage
              src={photos.editorialStory}
              alt="Retrato editorial de una mujer con joyas doradas Caro Sáez"
              sizes="(min-width: 1472px) 560px, (min-width: 1024px) 38vw, 80vw"
              className="aspect-[4/5] rounded-[3px]"
            />
          </Reveal>
          <Parallax distance={-42} className="absolute right-0 bottom-0 w-[46%]">
            <Reveal delay={0.25} amount={0.1}>
              <div className="rounded-[3px] bg-ivory p-2 shadow-[0_30px_70px_-35px_rgba(59,50,42,0.45)] md:p-2.5">
                <div className="relative aspect-[4/5] overflow-hidden rounded-[2px] bg-sand">
                  <Image
                    src={photos.lifestyle[5]}
                    alt="Aros dorados Caro Sáez sobre un plato de cerámica"
                    fill
                    sizes="(min-width: 1472px) 320px, (min-width: 1024px) 22vw, 44vw"
                    placeholder="blur"
                    className="object-cover"
                  />
                </div>
              </div>
            </Reveal>
          </Parallax>
          <Sparkle className="absolute top-[3%] right-[12%] size-5 animate-twinkle text-gold" />
        </div>

        <div className="lg:col-span-5 lg:col-start-8">
          <Reveal y={12}>
            <p className="eyebrow flex items-center gap-3 text-taupe">
              <Sparkle className="size-2.5 text-gold" />
              Concepto de marca
            </p>
          </Reveal>
          <TextReveal
            as="h2"
            text="Creemos en la belleza de los *pequeños detalles.*"
            className="mt-6 font-serif text-display-lg text-ink"
          />
          <Reveal delay={0.2} y={16}>
            <StarDivider className="mt-9 w-28" />
            <p className="mt-8 max-w-[29rem] text-[1rem] leading-[1.85] text-taupe">
              Diseños elegantes, atemporales y versátiles en acero quirúrgico y plata 925, pensados para mujeres
              reales, de todas las edades, que valoran la calidad, la belleza y los detalles.
            </p>
          </Reveal>

          <Reveal delay={0.3} y={16}>
            <dl className="mt-11 grid max-w-[29rem] grid-cols-3 border-y border-line">
              {facts.map((fact, index) => (
                <div
                  key={fact.value}
                  className={cn("flex flex-col gap-2.5 py-6", index > 0 ? "border-l border-line pl-5" : "pr-5")}
                >
                  <dt className="eyebrow text-[0.5625rem] text-taupe">{fact.label}</dt>
                  <dd className="order-first font-serif text-[1.875rem] leading-none text-bronze">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </Reveal>

          <Reveal delay={0.4} y={12}>
            <Link
              href="/nosotros"
              className="eyebrow group mt-11 inline-flex items-center gap-3 text-[0.625rem] text-ink transition-colors hover:text-bronze"
            >
              <span className="link-underline pb-1">Conoce nuestra historia</span>
              <ArrowRight
                aria-hidden
                className="size-3.5 transition-transform duration-500 ease-luxe group-hover:translate-x-1"
                strokeWidth={1.25}
              />
            </Link>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
