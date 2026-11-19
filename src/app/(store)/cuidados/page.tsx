import { ArrowRight, Box, Check, Droplets, Moon, ShieldCheck, Sun, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Sparkle } from "@/components/brand/sparkle";
import { HelpFooter } from "@/components/content/help-footer";
import { MaterialSwatch, materialFacts } from "@/components/content/material-swatch";
import { pageMetadata } from "@/components/content/page-metadata";
import { Parallax } from "@/components/content/parallax";
import { SectionNav } from "@/components/content/section-nav";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeading } from "@/components/ui/section-heading";
import { materials, type MaterialSlug } from "@/lib/catalog";
import { policy } from "@/lib/faq";
import { photos } from "@/lib/images";
import { cn } from "@/lib/utils";

export const metadata = pageMetadata({
  title: "Cómo cuidar tus joyas de plata y acero",
  description:
    "Cómo cuidar y limpiar tus joyas de plata 925, baño de oro 18k y acero quirúrgico para que brillen durante años. Consejos simples y cómo guardarlas.",
  path: "/cuidados",
  image: photos.lifestyle[3],
  imageAlt: "Joyas Caro Sáez sobre un plato de cerámica",
});

const rituals = [
  {
    title: "Lo último que te pones, lo primero que te sacas.",
    text: "Perfume, cremas y maquillaje primero; tus joyas al final, cuando todo se haya absorbido.",
  },
  {
    title: "Lejos del cloro, el mar y los químicos.",
    text: "Sácatelas para nadar, limpiar o ir al sauna: son los mayores enemigos del brillo.",
  },
  {
    title: "Secas, limpias y cada una en su lugar.",
    text: "Un paño suave después de usarlas y guardadas por separado para que no se rayen.",
  },
];

type CareGuide = { lead: string; dos: string[]; donts: string[]; cleaning: string };

const guides: Record<MaterialSlug, CareGuide> = {
  "plata-925": {
    lead: "La plata es un metal vivo: con el uso y el contacto con tu piel conserva su brillo.",
    dos: [
      "Límpiala con un paño suave de microfibra después de usarla.",
      "Úsala seguido: el contacto con la piel ayuda a mantener su brillo.",
      "Guárdala en su bolsita, lejos del aire y la humedad.",
    ],
    donts: [
      "Perfumes, cremas y lacas directamente sobre la joya.",
      "Piscinas con cloro, agua de mar y jacuzzis.",
      "Pasta de dientes, bicarbonato o limpiadores abrasivos.",
    ],
    cleaning:
      "Lávala con agua tibia y una gota de jabón neutro, enjuaga y seca muy bien con un paño suave. Si aparece una sombra oscura es oxidación natural: un paño para plata le devuelve el brillo en segundos.",
  },
  "plata-925-bano-oro": {
    lead: "El baño de oro de 18k es una capa delicada: mientras menos roce y químicos, más años de brillo.",
    dos: [
      "Póntela al final, cuando tu perfume y tus cremas ya se hayan absorbido.",
      "Si se moja, sécala con suavidad, sin frotar.",
      "Guárdala por separado para evitar roces con otras joyas.",
    ],
    donts: [
      "Paños o líquidos para limpiar plata: pueden retirar el baño.",
      "Agua con cloro, mar, sauna y vapor.",
      "Usarla al hacer deporte o tareas de limpieza.",
    ],
    cleaning:
      "Basta con un paño suave y seco. Si necesitas más, humedécelo apenas con agua tibia y jabón neutro, y seca de inmediato con toquecitos suaves.",
  },
  "acero-quirurgico": {
    lead: "El acero quirúrgico 316L con baño de oro 18k es nuestro material más resistente, hecho para el día a día.",
    dos: [
      "Úsala todos los días: resiste el agua, el sudor y el calor.",
      "Enjuágala con agua dulce después del mar o la piscina.",
      "Sécala bien para mantener intacto su brillo dorado.",
    ],
    donts: [
      "Cloro concentrado y productos de limpieza fuertes.",
      "Golpes y roces con superficies duras: el baño de oro es resistente, no indestructible.",
      "Esponjas, cepillos metálicos o polvos abrasivos.",
    ],
    cleaning:
      "Agua tibia con jabón neutro y un cepillo de cerdas suaves para los rincones. Enjuaga, seca con un paño y lista para brillar otra vez.",
  },
};

const storage = [
  { icon: Box, title: "En su caja o bolsita", text: "Cada joya por separado, para que no se rayen ni se enreden las cadenas." },
  { icon: Droplets, title: "Siempre secas", text: "Antes de guardarlas, asegúrate de que no queden restos de agua o sudor." },
  { icon: Sun, title: "Lejos del sol y la humedad", text: "Evita guardarlas en el baño o junto a una ventana: el calor húmedo las opaca." },
  { icon: Moon, title: "Descansan de noche", text: "Sácatelas para dormir y hacer deporte: tus joyas también agradecen una pausa." },
];

export default function CarePage() {
  const navItems = materials.map((material) => ({
    id: materialFacts[material.slug].anchor,
    label: material.short,
  }));

  return (
    <>
      <PageHeader
        eyebrow="Cuidado de tus joyas"
        title="Para que brillen *por años.*"
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Cuidado de tus joyas" }]}
        description="Nuestras joyas están hechas para acompañarte todos los días. Con unos pocos gestos simples, conservarán su brillo durante mucho tiempo."
      />

      {/* ——— Gestos esenciales ——— */}
      <section aria-labelledby="gestos-titulo" className="pb-24 md:pb-36">
        <Container className="grid items-center gap-x-8 gap-y-14 lg:grid-cols-12">
          <Reveal blur={false} y={40} className="lg:col-span-5">
            <Parallax strength={6} className="aspect-[4/5] rounded-[3px] bg-sand">
              <Image
                src={photos.lifestyle[3]}
                alt="Joyas Caro Sáez sobre un plato de cerámica, listas para guardarse"
                fill
                preload
                placeholder="blur"
                sizes="(min-width: 1472px) 560px, (min-width: 1024px) 38vw, 92vw"
                className="object-cover"
              />
            </Parallax>
          </Reveal>

          <div className="lg:col-span-6 lg:col-start-7">
            <Reveal>
              <p className="eyebrow text-taupe">Lo esencial</p>
              <h2 id="gestos-titulo" className="mt-5 font-serif text-display-md text-ink">
                Tres gestos que hacen la <em className="text-bronze">diferencia</em>
              </h2>
            </Reveal>
            <Stagger as="ol" className="mt-12 divide-y divide-line border-y border-line">
              {rituals.map((ritual, index) => (
                <StaggerItem as="li" key={ritual.title} className="grid grid-cols-[3rem_1fr] gap-x-4 py-8 md:grid-cols-[4.5rem_1fr]">
                  <span aria-hidden className="font-serif text-[2.4rem] leading-none text-bronze italic md:text-[3rem]">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="font-serif text-[1.3rem] leading-snug text-ink md:text-[1.45rem]">{ritual.title}</h3>
                    <p className="mt-2 text-[0.875rem] leading-relaxed text-taupe">{ritual.text}</p>
                  </div>
                </StaggerItem>
              ))}
            </Stagger>
          </div>
        </Container>
      </section>

      {/* ——— Guía por material ——— */}
      <section aria-labelledby="materiales-titulo" className="border-t border-line bg-sand/60 py-24 md:py-36">
        <Container>
          <SectionHeading
            eyebrow="Por material"
            title={
              <span id="materiales-titulo">
                Cada material, su propio <em className="text-bronze">cuidado</em>
              </span>
            }
            description="Revisa en la ficha de tu joya de qué material está hecha y sigue estos consejos."
            ornament
          />
          <div className="mt-12 flex justify-center">
            <SectionNav items={navItems} label="Materiales" variant="chips" className="mx-0 px-0" />
          </div>

          <div className="mt-16 space-y-6 md:mt-20 md:space-y-8">
            {materials.map((material) => {
              const facts = materialFacts[material.slug];
              const guide = guides[material.slug];
              return (
                <section
                  key={material.slug}
                  id={facts.anchor}
                  tabIndex={-1}
                  aria-labelledby={`${facts.anchor}-titulo`}
                  className="scroll-mt-32 rounded-[3px] border border-beige/80 bg-cream p-7 focus:outline-none sm:p-10 lg:p-14"
                >
                  <div className="grid gap-x-12 gap-y-10 lg:grid-cols-12">
                    <Reveal className="lg:col-span-5">
                      <div className="flex items-center gap-5">
                        <MaterialSwatch slug={material.slug} className="size-14" />
                        <div>
                          <p className="eyebrow text-[0.5625rem] text-taupe">{facts.caption}</p>
                          <p aria-hidden className="mt-1 font-serif text-[2rem] leading-none text-ink">
                            {facts.numeral}
                          </p>
                        </div>
                      </div>
                      <h3 id={`${facts.anchor}-titulo`} className="mt-8 font-serif text-display-sm text-ink">
                        {material.name}
                      </h3>
                      <p className="mt-4 text-[0.9375rem] leading-relaxed text-taupe">{guide.lead}</p>
                      <div className="mt-8 border-l border-gold/60 pl-5">
                        <p className="eyebrow text-[0.5625rem] text-ink">Cómo limpiarla</p>
                        <p className="mt-3 text-[0.875rem] leading-relaxed text-taupe">{guide.cleaning}</p>
                      </div>
                    </Reveal>

                    <Reveal delay={0.1} className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
                      {[
                        { title: "Sí, siempre", items: guide.dos, positive: true },
                        { title: "Mejor evita", items: guide.donts, positive: false },
                      ].map((list) => (
                        <div
                          key={list.title}
                          className={cn(
                            "rounded-[3px] p-6 md:p-8",
                            list.positive ? "bg-ivory ring-1 ring-line" : "bg-blush/55",
                          )}
                        >
                          <p className="eyebrow flex items-center gap-2.5 text-[0.5625rem] text-ink">
                            <span
                              className={cn(
                                "grid size-6 place-items-center rounded-full",
                                list.positive ? "bg-gold/20 text-gold-deep" : "bg-bronze/12 text-bronze",
                              )}
                            >
                              {list.positive ? (
                                <Check aria-hidden className="size-3" strokeWidth={1.75} />
                              ) : (
                                <X aria-hidden className="size-3" strokeWidth={1.75} />
                              )}
                            </span>
                            {list.title}
                          </p>
                          <ul className="mt-6 space-y-4">
                            {list.items.map((item) => (
                              <li key={item} className="flex gap-3 text-[0.875rem] leading-relaxed text-ink/85">
                                <Sparkle className={cn("mt-[0.45rem] size-2", list.positive ? "text-gold" : "text-bronze/50")} />
                                {item}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </Reveal>
                  </div>
                </section>
              );
            })}
          </div>
        </Container>
      </section>

      {/* ——— Cómo guardarlas ——— */}
      <section aria-labelledby="guardar-titulo" className="py-24 md:py-36">
        <Container>
          <SectionHeading
            eyebrow="Cómo guardarlas"
            title={
              <span id="guardar-titulo">
                Un lugar <em className="text-bronze">especial</em> para cada joya
              </span>
            }
          />
          <Stagger className="mt-16 grid gap-px overflow-hidden rounded-[3px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {storage.map(({ icon: Icon, title, text }) => (
              <StaggerItem key={title} className="bg-cream p-8 md:p-10">
                <Icon aria-hidden className="size-6 text-bronze" strokeWidth={1.1} />
                <h3 className="mt-8 font-serif text-[1.25rem] leading-tight text-ink">{title}</h3>
                <p className="mt-3 text-[0.875rem] leading-relaxed text-taupe">{text}</p>
              </StaggerItem>
            ))}
          </Stagger>

          <Reveal className="mt-16 flex flex-col items-start gap-8 rounded-[3px] bg-ink p-8 text-cream md:mt-20 md:flex-row md:items-center md:justify-between md:p-12">
            <div className="flex items-start gap-6">
              <span className="grid size-14 shrink-0 place-items-center rounded-full border border-cream/20 text-gold-light">
                <ShieldCheck aria-hidden className="size-6" strokeWidth={1.1} />
              </span>
              <div>
                <p className="font-serif text-[1.6rem] leading-tight md:text-[1.9rem]">
                  {policy.warrantyMonths} meses de <em className="text-gold-light">garantía</em>
                </p>
                <p className="mt-2 max-w-xl text-[0.875rem] leading-relaxed text-cream/70">
                  Si tu joya presenta un defecto de fabricación, la reparamos o la cambiamos. Revisa qué cubre y cómo
                  solicitarla.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/envios-y-cambios#garantia" variant="gold">
                Ver garantía
              </ButtonLink>
              <Link
                href="/joyas"
                className="eyebrow inline-flex h-12 items-center gap-2 px-2 text-[0.625rem] text-cream link-underline"
              >
                Ver joyas <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.25} />
              </Link>
            </div>
          </Reveal>
        </Container>
      </section>

      <HelpFooter current="/cuidados" whatsappText="Hola Caro Sáez, tengo una consulta sobre el cuidado de mis joyas" />
    </>
  );
}
