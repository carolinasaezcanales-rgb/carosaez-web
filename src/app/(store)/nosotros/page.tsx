import { ArrowDown, ArrowRight, Check, Feather, Gem, Gift, Heart, Leaf, Ribbon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Seal } from "@/components/brand/logo";
import { Sparkle, StarDivider } from "@/components/brand/sparkle";
import { JsonLd } from "@/components/content/json-ld";
import { MaterialSwatch, materialFacts } from "@/components/content/material-swatch";
import { pageMetadata } from "@/components/content/page-metadata";
import { Parallax } from "@/components/content/parallax";
import { ProcessTimeline, type ProcessStep } from "@/components/content/process-timeline";
import { ProseReveal } from "@/components/content/prose-reveal";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { TextReveal } from "@/components/motion/text-reveal";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { materials, type MaterialSlug } from "@/lib/catalog";
import { getProducts } from "@/lib/data";
import { pluralize } from "@/lib/format";
import { photos } from "@/lib/images";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

const description =
  "La historia de Caro Sáez Joyas: piezas delicadas y atemporales en plata 925, baño de oro 18k y acero quirúrgico, pensadas para acompañarte cada día.";

export const metadata = pageMetadata({
  title: "Nosotros: joyas con historia en Chile",
  description,
  path: "/nosotros",
  image: photos.editorialStory,
  imageAlt: "Fotografía editorial de joyas Caro Sáez en tonos cálidos",
});

const manifesto = [
  {
    numeral: "I",
    text: "Creemos en las joyas que no esperan una *ocasión especial,* porque cada día merece su propio brillo.",
    layout: "lg:col-span-9",
  },
  {
    numeral: "II",
    text: "Elegimos piezas *delicadas y atemporales,* que no siguen modas: las vas a querer usar hoy y dentro de diez años.",
    layout: "lg:col-span-9 lg:col-start-4",
  },
  {
    numeral: "III",
    text: "Joyas que te acompañan del café de la mañana a la última conversación de la noche, y que con el tiempo se vuelven *parte de tu historia.*",
    layout: "lg:col-span-10 lg:col-start-2",
  },
];

const values = [
  {
    icon: Gem,
    title: "Materiales de calidad",
    text: "Plata 925 de ley, baño de oro de 18k y acero quirúrgico 316L, elegidos por su nobleza y resistencia.",
  },
  {
    icon: Heart,
    title: "Diseños atemporales",
    text: "Formas delicadas que no pasan de moda, pensadas para combinar con todo lo que ya amas.",
  },
  {
    icon: Leaf,
    title: "Acero hipoalergénico",
    text: "Nuestras joyas de acero quirúrgico 316L son hipoalergénicas: acero de grado médico, hecho para el uso diario. Cada ficha indica su material.",
  },
  {
    icon: Gift,
    title: "Ideales para regalar",
    text: "Cada joya llega en nuestra caja firma, lista para emocionar a quien la recibe. O a ti.",
  },
];

const materialPoints: Record<MaterialSlug, string[]> = {
  "plata-925": ["92,5% plata pura", "Rodinada para un brillo duradero", "Libre de níquel"],
  "plata-925-bano-oro": ["Base de plata 925", "Baño de oro 18k de 5 micras", "Oro amarillo o blanco, según la pieza"],
  "acero-quirurgico": ["Grado médico, hipoalergénico", "Baño de oro 18k de 5 micras", "No se oxida"],
};

const process: ProcessStep[] = [
  {
    title: "Selección",
    detail: "La elección",
    text: "Elegimos cada pieza con una pregunta que nos guía siempre: ¿la usarías todos los días? Formas simples y proporciones delicadas.",
  },
  {
    title: "Materiales",
    detail: "La materia",
    text: "Todas nuestras joyas tienen baño de oro 18k, sobre plata 925 o acero quirúrgico 316L, con circonias y cristales que atrapan la luz.",
  },
  {
    title: "Control de calidad",
    detail: "El detalle",
    text: "Revisamos cada pieza a mano: cierres, engastes, terminaciones y brillo. Si no está perfecta, no llega a tus manos.",
  },
  {
    title: "Empaque a mano",
    detail: "El regalo",
    text: "La guardamos en su sobre de gamuza, dentro de nuestra caja firma con el logo en dorado y, si es un regalo, con una tarjeta con tu mensaje, como si fuera para alguien que queremos. Porque lo es.",
  },
];

const packaging = [
  { icon: Gift, title: "Caja firma", text: "Funda marfil con nuestro logo en dorado." },
  { icon: Ribbon, title: "Cajón y sobre de gamuza", text: "Un cajón con terciopelo y cinta de raso, y un sobre con nuestro sello grabado." },
  { icon: Feather, title: "Tarjeta con tu mensaje", text: "Si es un regalo, escríbelo en tu bolsa o al pagar." },
];

export default async function AboutPage() {
  const products = await getProducts();
  const countByMaterial = (slug: MaterialSlug) => products.filter((product) => product.material === slug).length;
  // Solo materiales con joyas activas: una tarjeta con «Ver 0 joyas» parece contenido de relleno.
  const stockedMaterials = materials.filter((material) => countByMaterial(material.slug) > 0);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "AboutPage",
          name: `Nosotros · ${site.name}`,
          url: new URL("/nosotros", site.url).toString(),
          description,
          mainEntity: {
            "@type": "Organization",
            name: site.name,
            url: site.url,
            slogan: site.tagline,
            email: site.email,
            sameAs: [site.instagram],
            address: { "@type": "PostalAddress", addressLocality: "Santiago", addressCountry: "CL" },
          },
        }}
      />

      {/* ——— Hero editorial dividido ——— */}
      <section className="relative overflow-hidden pt-8 pb-24 md:pt-12 md:pb-36">
        <Container className="grid items-center gap-x-8 gap-y-20 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Nosotros" }]} />
            <Reveal y={12}>
              <p className="eyebrow mt-14 text-taupe md:mt-20">Nuestra historia</p>
            </Reveal>
            <TextReveal
              as="h1"
              trigger="mount"
              delay={0.1}
              text="Una historia hecha de *pequeños detalles.*"
              className="mt-6 font-serif text-display-xl text-ink"
            />
            <Reveal delay={0.35} y={14} className="mt-10 max-w-lg">
              <StarDivider className="w-28" />
              <p className="mt-9 font-serif text-[1.3rem] leading-snug text-ink md:text-[1.45rem]">
                Caro Sáez nace del deseo de reunir joyas que se sientan tuyas desde el primer día.
              </p>
              <p className="mt-5 max-w-md text-[0.9375rem] leading-relaxed text-taupe">
                Piezas delicadas y atemporales en plata 925, baño de oro 18k y acero quirúrgico, elegidas para
                mujeres reales, de todas las edades, que valoran la calidad, la belleza y los detalles.
              </p>
              <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-5">
                <ButtonLink href="/joyas">Descubrir las joyas</ButtonLink>
                <a
                  href="#manifiesto"
                  className="eyebrow inline-flex items-center gap-2.5 py-2 text-[0.625rem] text-ink link-underline"
                >
                  Nuestro manifiesto
                  <ArrowDown aria-hidden className="size-3.5" strokeWidth={1.25} />
                </a>
              </div>
            </Reveal>
          </div>

          <div className="relative mx-auto w-full max-w-xl lg:col-span-6 lg:col-start-7 lg:max-w-none">
            <Reveal blur={false} y={40} className="relative">
              <Parallax className="aspect-[4/5] rounded-[3px] bg-sand">
                <Image
                  src={photos.editorialStory}
                  alt="Fotografía editorial de joyas Caro Sáez en tonos cálidos y luz natural"
                  fill
                  preload
                  placeholder="blur"
                  sizes="(min-width: 1472px) 680px, (min-width: 1024px) 46vw, (min-width: 640px) 576px, 92vw"
                  className="object-cover"
                />
              </Parallax>
            </Reveal>

            <Reveal
              delay={0.5}
              y={30}
              className="absolute -bottom-12 left-3 w-[42%] sm:-left-10 lg:-bottom-16 lg:-left-24 lg:w-[40%]"
            >
              <div className="relative aspect-square overflow-hidden rounded-[3px] bg-sand shadow-[0_30px_60px_-30px_rgba(59,50,42,0.45)] ring-[6px] ring-cream md:ring-8">
                <Image
                  src={photos.lifestyle[0]}
                  alt="Detalle de joyas doradas Caro Sáez sobre la piel"
                  fill
                  placeholder="blur"
                  sizes="(min-width: 1024px) 18vw, 40vw"
                  className="object-cover"
                />
              </div>
            </Reveal>

            <Reveal delay={0.7} y={0} className="absolute -top-10 -right-2 sm:-right-8 lg:-top-12 lg:-right-10">
              <div className="grid size-28 place-items-center rounded-full bg-cream/90 p-1.5 backdrop-blur-sm md:size-36">
                <Seal spin className="size-full" />
              </div>
            </Reveal>
          </div>
        </Container>
      </section>

      {/* ——— Manifiesto ——— */}
      <section
        id="manifiesto"
        aria-labelledby="manifiesto-titulo"
        tabIndex={-1}
        className="scroll-mt-28 border-t border-line py-24 focus:outline-none md:py-36"
      >
        <Container>
          <Reveal className="flex items-center gap-4">
            <Sparkle className="size-2.5 text-gold" />
            <h2 id="manifiesto-titulo" className="eyebrow font-sans text-taupe">
              Nuestro manifiesto
            </h2>
          </Reveal>

          <div className="mt-14 space-y-14 md:mt-24 md:space-y-24">
            {manifesto.map((line) => (
              <div key={line.numeral} className="grid gap-x-8 lg:grid-cols-12">
                <div className={cn("flex gap-5 md:gap-8", line.layout)}>
                  <Reveal y={10} className="pt-2 md:pt-3">
                    <span aria-hidden className="block w-8 font-serif text-[1.05rem] text-bronze italic md:w-10 md:text-xl">
                      {line.numeral}.
                    </span>
                  </Reveal>
                  <ProseReveal
                    text={line.text}
                    className="flex-1 font-serif text-[1.75rem] leading-[1.22] tracking-[-0.012em] text-ink md:text-[2.6rem] lg:text-[3.1rem]"
                  />
                </div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* ——— Valores ——— */}
      <section aria-labelledby="valores-titulo" className="border-y border-line bg-ivory/60 py-20 md:py-28">
        <Container>
          <SectionHeading
            eyebrow="Lo que nos mueve"
            title={
              <span id="valores-titulo">
                Lo que cuidamos en <em className="text-bronze">cada pieza</em>
              </span>
            }
          />
          <Stagger className="mt-16 grid gap-y-14 sm:grid-cols-2 md:mt-20 lg:grid-cols-4 lg:divide-x lg:divide-line">
            {values.map(({ icon: Icon, title, text }) => (
              <StaggerItem key={title} className="flex items-start gap-5 text-left sm:flex-col sm:items-center sm:gap-0 sm:px-4 sm:text-center lg:px-10">
                <span className="grid size-14 shrink-0 place-items-center rounded-full border border-beige text-bronze sm:size-16">
                  <Icon className="size-6" strokeWidth={1.1} />
                </span>
                <div>
                <h3 className="mt-1 font-serif text-[1.3rem] leading-tight text-ink sm:mt-7">{title}</h3>
                <p className="mt-2 max-w-[17rem] sm:mt-3 text-[0.875rem] leading-relaxed text-taupe">{text}</p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        </Container>
      </section>

      {/* ——— Materiales ——— */}
      <section
        id="materiales"
        aria-labelledby="materiales-titulo"
        tabIndex={-1}
        className="scroll-mt-28 bg-sand py-24 focus:outline-none md:py-36"
      >
        <Container>
          <SectionHeading
            eyebrow="Materiales"
            title={
              <span id="materiales-titulo">
                Materiales nobles, hechos para <em className="text-bronze">durar</em>
              </span>
            }
            description="Elegimos cada material por su belleza, su resistencia y lo bien que se siente sobre la piel."
            ornament
          />
          <Stagger className={`mt-16 grid gap-px overflow-hidden rounded-[3px] border border-beige/70 bg-beige/70 md:mt-24 ${stockedMaterials.length === 2 ? "lg:grid-cols-2" : "lg:grid-cols-3"}`}>
            {stockedMaterials.map((material) => {
              const facts = materialFacts[material.slug];
              const count = countByMaterial(material.slug);
              return (
                <StaggerItem as="article" key={material.slug} className="flex flex-col bg-sand p-8 md:p-12">
                  <div className="flex items-center justify-between gap-4">
                    <MaterialSwatch slug={material.slug} className="size-12" />
                    <span className="eyebrow text-[0.5625rem] text-taupe">{facts.caption}</span>
                  </div>
                  <p
                    aria-hidden
                    className="mt-12 font-serif text-[4.5rem] leading-none tracking-[-0.03em] text-ink md:text-[5.5rem]"
                  >
                    {facts.numeral}
                  </p>
                  <h3 className="mt-6 font-serif text-[1.45rem] leading-tight text-ink">{material.name}</h3>
                  <p className="mt-3 text-[0.875rem] leading-relaxed text-taupe lg:min-h-[4.9em]">{material.description}</p>
                  <ul className="mt-7 space-y-2.5 border-t border-beige pt-7">
                    {materialPoints[material.slug].map((point) => (
                      <li key={point} className="flex items-center gap-3 text-[0.8125rem] text-ink/85">
                        <Check aria-hidden className="size-3.5 shrink-0 text-gold-deep" strokeWidth={1.5} />
                        {point}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pt-10">
                    <Link
                      href={`/joyas?material=${material.slug}`}
                      className="eyebrow group inline-flex items-center gap-2 text-[0.625rem] text-ink"
                    >
                      <span className="link-underline">
                        Ver {pluralize(count, "joya", "joyas")}
                      </span>
                      <ArrowRight
                        aria-hidden
                        className="size-3.5 transition-transform duration-500 ease-luxe group-hover:translate-x-1"
                        strokeWidth={1.25}
                      />
                    </Link>
                    <Link
                      href={`/cuidados#${facts.anchor}`}
                      className="text-[0.75rem] text-taupe transition-colors link-underline hover:text-bronze"
                    >
                      Cómo cuidarla
                    </Link>
                  </div>
                </StaggerItem>
              );
            })}
          </Stagger>
        </Container>
      </section>

      {/* ——— Cómo elegimos cada joya ——— */}
      <section aria-labelledby="proceso-titulo" className="py-24 md:py-36">
        <Container className="grid gap-x-8 gap-y-16 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-36">
              <Reveal>
                <p className="eyebrow text-taupe">El proceso</p>
                <h2 id="proceso-titulo" className="mt-5 font-serif text-display-md text-ink">
                  Cómo elegimos cada <em className="text-bronze">joya</em>
                </h2>
                <p className="mt-6 max-w-sm text-[0.9375rem] leading-relaxed text-taupe">
                  Detrás de cada pieza hay decisiones pequeñas y cuidadosas. Así la acompañamos desde que la
                  elegimos hasta tus manos.
                </p>
                <p className="mt-4 max-w-sm text-[0.9375rem] leading-relaxed text-taupe">
                  {site.name} es una tienda online operada por Carolina Sáez (RUT 18.147.047-K). Seleccionamos joyas
                  de proveedores, las revisamos una a una y las enviamos con nuestro empaque.
                </p>
              </Reveal>
              <Reveal delay={0.15} y={36} blur={false} className="mt-12 max-w-md">
                <Parallax strength={6} className="aspect-[4/5] rounded-[3px] bg-sand">
                  <Image
                    src={photos.lifestyle[5]}
                    alt="Aros dorados Caro Sáez sobre un plato de cerámica"
                    fill
                    placeholder="blur"
                    sizes="(min-width: 1024px) 28rem, 92vw"
                    className="object-cover"
                  />
                </Parallax>
              </Reveal>
            </div>
          </div>
          <div className="lg:col-span-6 lg:col-start-7 lg:pt-40">
            <ProcessTimeline steps={process} />
          </div>
        </Container>
      </section>

      {/* ——— Empaque ——— */}
      <section aria-labelledby="empaque-titulo" className="overflow-hidden border-t border-line py-24 md:py-36">
        <Container className="grid items-center gap-x-8 gap-y-24 lg:grid-cols-12">
          <div className="relative lg:col-span-7">
            <Reveal blur={false} y={40}>
              <Parallax strength={6} className="aspect-[4/3] rounded-[3px] bg-sand md:aspect-[3/2]">
                <Image
                  src={photos.editorialPackaging}
                  alt="Caja Caro Sáez: funda marfil con el logo en dorado, el cajón con terciopelo negro y el sobre de gamuza"
                  fill
                  placeholder="blur"
                  sizes="(min-width: 1472px) 800px, (min-width: 1024px) 55vw, 92vw"
                  className="object-cover object-[75%_50%]"
                />
              </Parallax>
            </Reveal>

            <Reveal
              delay={0.3}
              y={30}
              className="absolute -bottom-14 left-4 hidden w-36 -rotate-[5deg] sm:block md:left-8 md:w-44"
            >
              <div className="relative flex aspect-[5/8] flex-col items-center justify-center rounded-[3px] border border-line bg-ivory px-4 text-center shadow-[0_28px_50px_-24px_rgba(59,50,42,0.45)]">
                <span aria-hidden className="absolute top-4 size-3 rounded-full border border-beige bg-cream" />
                <p className="text-[0.5625rem] leading-[2] font-medium tracking-[0.24em] text-bronze uppercase">
                  {site.promise}
                </p>
                <Heart aria-hidden className="mt-4 size-3.5 text-bronze" strokeWidth={1.25} />
              </div>
            </Reveal>

            <div className="absolute -top-12 right-3 size-28 rounded-full bg-cream p-1.5 md:-right-10 md:size-36">
              <Seal spin className="size-full" />
            </div>
          </div>

          <Reveal className="lg:col-span-4 lg:col-start-9">
            <p className="eyebrow text-taupe">Empaque firma</p>
            <h2 id="empaque-titulo" className="mt-5 font-serif text-display-md text-ink">
              Lista para <em className="text-bronze">regalar,</em> o para regalarte
            </h2>
            <p className="mt-6 text-[0.9375rem] leading-relaxed text-taupe">
              Cada pedido llega en nuestra caja firma, con el logo en dorado, la joya en su sobre de gamuza y, si es un
              regalo, una tarjeta con tu mensaje. Porque abrir una joya también debería ser un momento especial.
            </p>
            <ul className="mt-10 divide-y divide-line border-y border-line">
              {packaging.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex items-center gap-5 py-5">
                  <Icon aria-hidden className="size-5 shrink-0 text-bronze" strokeWidth={1.15} />
                  <div>
                    <p className="font-serif text-[1.1rem] leading-tight text-ink">{title}</p>
                    <p className="mt-1 text-[0.8125rem] text-taupe">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <ButtonLink href="/joyas/categoria/sets" variant="outline" className="mt-10">
              Ver sets de regalo
            </ButtonLink>
          </Reveal>
        </Container>
      </section>

      {/* ——— Mensaje de marca ——— */}
      <section aria-label="Mensaje de marca" className="relative overflow-hidden bg-blush py-28 md:py-40">
        <Sparkle className="absolute top-16 left-[12%] size-4 animate-twinkle text-gold" />
        <Sparkle className="absolute right-[14%] bottom-20 size-3 animate-twinkle text-gold/80 [animation-delay:1.4s]" />
        <Container>
          <figure className="mx-auto flex max-w-5xl flex-col items-center text-center">
            <Reveal y={10}>
              <Heart aria-hidden className="size-6 text-bronze" strokeWidth={1} />
            </Reveal>
            <ProseReveal
              as="blockquote"
              text="Más que joyas, *pequeños recordatorios* de lo increíble que eres."
              className="mt-10 max-w-4xl font-serif text-display-lg text-ink [text-wrap:balance]"
              stagger={0.06}
            />
            <figcaption className="mt-12">
              <Reveal delay={0.3} y={10} className="flex flex-col items-center gap-5">
                <StarDivider className="w-28" />
                <span className="eyebrow text-taupe">{site.name}</span>
              </Reveal>
            </figcaption>
          </figure>
        </Container>
      </section>

      {/* ——— Cierre: invitación a la tienda ——— */}
      <section aria-labelledby="cta-titulo" className="overflow-hidden py-24 md:py-36">
        <Container className="grid items-center gap-x-8 gap-y-14 lg:grid-cols-12">
          <Reveal blur={false} y={40} className="hidden lg:col-span-3 lg:block lg:-translate-y-12">
            <div className="relative aspect-[3/4] overflow-hidden rounded-[3px] bg-sand">
              <Image
                src={photos.lifestyle[2]}
                alt="Mujer luciendo aros dorados de corazón de Caro Sáez"
                fill
                placeholder="blur"
                sizes="(min-width: 1472px) 330px, 22vw"
                className="object-cover"
              />
            </div>
          </Reveal>

          <div className="flex flex-col items-center text-center lg:col-span-6">
            <Reveal y={12}>
              <p className="eyebrow text-taupe">Tu próxima historia</p>
            </Reveal>
            <TextReveal
              as="h2"
              text="Encuentra la joya que te *acompañe.*"
              className="mt-6 max-w-xl font-serif text-display-lg text-ink"
            />
            <Reveal delay={0.25} y={12} className="mt-8 flex flex-col items-center">
              <p className="max-w-md text-[0.9375rem] leading-relaxed text-taupe">
                Explora nuestras colecciones y elige la pieza que te va a acompañar en cada momento.
              </p>
              <div className="mt-10 flex flex-wrap justify-center gap-3">
                <ButtonLink href="/joyas" size="lg">
                  Ver todas las joyas
                </ButtonLink>
                <ButtonLink href="/colecciones" variant="outline" size="lg">
                  Colecciones
                </ButtonLink>
              </div>
            </Reveal>
          </div>

          <Reveal blur={false} y={40} delay={0.15} className="hidden lg:col-span-3 lg:block lg:translate-y-12">
            <div className="relative aspect-[3/4] overflow-hidden rounded-[3px] bg-sand">
              <Image
                src={photos.lifestyle[4]}
                alt="Mujer luciendo aros dorados con corazón verde de Caro Sáez"
                fill
                placeholder="blur"
                sizes="(min-width: 1472px) 330px, 22vw"
                className="object-cover"
              />
            </div>
          </Reveal>

          <div className="grid grid-cols-2 gap-3 lg:hidden">
            {[photos.lifestyle[2], photos.lifestyle[4]].map((photo, index) => (
              <div key={photo.src} className="relative aspect-[4/5] overflow-hidden rounded-[3px] bg-sand">
                <Image
                  src={photo}
                  alt={index === 0 ? "Mujer luciendo aros dorados de corazón de Caro Sáez" : "Mujer luciendo aros dorados con corazón verde de Caro Sáez"}
                  fill
                  placeholder="blur"
                  sizes="46vw"
                  className="object-cover"
                />
              </div>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
