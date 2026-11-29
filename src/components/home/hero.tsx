import { ArrowRight, Gift, Leaf, Truck } from "lucide-react";
import { Sparkle } from "@/components/brand/sparkle";
import { HeroMedia, type HeroScene } from "@/components/home/hero-media";
import { Reveal } from "@/components/motion/reveal";
import { TextReveal } from "@/components/motion/text-reveal";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { getMaterial, productHref, type Product } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { photos } from "@/lib/images";
import { heroVideos } from "@/lib/hero-scenes";
import { mediaUrl } from "@/lib/catalog-adapter";
import { commerce } from "@/lib/site";
import { serverEnv } from "@/server/env";

const trust = [
  { icon: Truck, label: `Envío gratis sobre ${formatPrice(commerce.freeShippingThreshold)}` },
  { icon: Leaf, label: "Acero hipoalergénico" },
  { icon: Gift, label: "Caja de regalo" },
];

/** Joya de una escena, con su precio vigente (y el de lista si una campaña la rebaja). */
const sceneProduct = (p: Product) => ({
  name: p.name,
  href: productHref(p),
  price: p.price,
  ...(p.compareAtPrice && p.compareAtPrice > p.price ? { compareAtPrice: p.compareAtPrice } : {}),
  material: getMaterial(p.material)?.short ?? "",
  image: p.images[0],
});

/** Escenas de la portada (foto, video y joya comprable). Las comparten la portada habitual y la de campaña. */
export function heroScenes(signature: Product | null, second?: Product | null): HeroScene[] {
  const video = (id: keyof typeof heroVideos) => {
    const keys = heroVideos[id];
    // Los videos se piden directo (sin optimizador): con CDN configurado, salen de él.
    const base = serverEnv.cdnUrl ? `${serverEnv.cdnUrl}/media` : serverEnv.media.baseUrl;
    return { mp4: mediaUrl(keys.mp4, base), webm: mediaUrl(keys.webm, base), mobile: mediaUrl(keys.mobile, base) };
  };
  if (!signature) return [];
  return [
    {
      id: "corazon-de-miel",
      alt: "Mujer luciendo el collar Corazón de Miel de Caro Sáez, con un corazón de cristal champagne en plata 925",
      desktop: { image: photos.heroPortrait, focus: { x: 0.5, y: 0.4 }, spot: { x: 0.526, y: 0.725 } },
      mobile: { image: photos.heroPortrait, focus: { x: 0.5, y: 0.5 }, spot: { x: 0.526, y: 0.725 } },
      product: sceneProduct(signature),
      video: video("corazon-de-miel"),
    },
    ...(second
      ? [
          {
            id: "gota-aurora",
            alt: "Joven luciendo el collar Gota Aurora de Caro Sáez, con un cristal aurora boreal en forma de gota sobre cadena de plata",
            desktop: { image: photos.heroEscena2, focus: { x: 0.5, y: 0.4 }, spot: { x: 0.49, y: 0.783 } },
            mobile: { image: photos.heroEscena2, focus: { x: 0.5, y: 0.5 }, spot: { x: 0.49, y: 0.783 } },
            product: sceneProduct(second),
            video: video("gota-aurora"),
          } satisfies HeroScene,
        ]
      : []),
  ];
}

/** Portada: composición asimétrica con foto enmascarada por la ola de marca. */
export function Hero({ signature, second }: { signature: Product | null; second?: Product | null }) {
  const scenes = heroScenes(signature, second);

  return (
    <section className="relative flex flex-col-reverse overflow-hidden bg-cream lg:block">
      <Container className="relative z-10 lg:grid lg:min-h-[calc(100svh-10.25rem)] lg:grid-cols-12 lg:items-center">
        <div className="pt-[4.75rem] pb-16 sm:pt-[5.5rem] lg:col-span-6 lg:py-12">
          <Reveal y={12} delay={0.05}>
            <h1 className="eyebrow flex items-center gap-3 text-taupe">
              <Sparkle className="size-2.5 text-gold" />
              Joyas de acero quirúrgico y plata 925
            </h1>
          </Reveal>

          <TextReveal
            as="p"
            trigger="mount"
            delay={0.15}
            text="Joyas que te acompañan en todas tus *historias.*"
            className="mt-6 font-serif text-[clamp(2.6rem,1.35rem+5.6vw,3.6rem)] leading-[1.02] tracking-[-0.02em] text-ink lg:mt-7 lg:text-[clamp(3.6rem,1.2rem+4.4vw,6rem)]"
          />

          <Reveal y={14} delay={0.75}>
            <p className="mt-7 max-w-[26rem] text-[0.95rem] leading-relaxed text-taupe lg:mt-8 lg:text-[1rem]">
              Plata 925, baño de oro 18k y acero quirúrgico en piezas delicadas y atemporales, pensadas para
              quedarse contigo.
            </p>
          </Reveal>

          <Reveal y={14} delay={0.9} className="mt-9 flex flex-col gap-3 sm:flex-row lg:mt-10">
            <ButtonLink href="/joyas" size="lg" className="w-full sm:w-auto">
              Ver colección
              <ArrowRight strokeWidth={1.3} />
            </ButtonLink>
            <ButtonLink href="/colecciones/luz" variant="outline" size="lg" className="w-full sm:w-auto">
              Descubrir Luz
            </ButtonLink>
          </Reveal>

          <Reveal y={10} delay={1.05}>
            <ul className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-6 lg:mt-12">
              {trust.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-2.5 text-[0.6875rem] tracking-[0.06em] text-taupe">
                  <Icon aria-hidden className="size-3.5 text-bronze" strokeWidth={1.2} />
                  {label}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </Container>

      {scenes.length > 0 && (
        <HeroMedia
          scenes={scenes}
          className="h-[min(58svh,32rem)] w-full sm:h-[min(66svh,44rem)] lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[46vw]"
        />
      )}
    </section>
  );
}
