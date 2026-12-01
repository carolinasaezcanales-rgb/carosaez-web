import { ArrowRight, Gift, ShoppingBag, Truck } from "lucide-react";
import Image from "next/image";
import { Sparkle } from "@/components/brand/sparkle";
import { CAMPAIGN_CATALOG_ID } from "@/components/campaign/campaign-banner";
import { CampaignTimer } from "@/components/campaign/campaign-timer";
import { campaignCopy } from "@/components/campaign/copy";
import { HeroMedia, type HeroScene } from "@/components/home/hero-media";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import type { PublicCampaign } from "@/lib/campaign";
import { formatPrice } from "@/lib/format";
import { photos } from "@/lib/images";

/**
 * La caja oficial Caro Sáez (funda con el logo en dorado, cajón con terciopelo y sobre de gamuza) como imagen de la
 * portada. Un solo elemento para todas las pantallas: en escritorio ocupa la mitad derecha, a toda la altura, y se
 * funde con el fondo oscuro hacia el mensaje; en teléfono y tablet va debajo del mensaje (que sigue viéndose completo,
 * con su botón, sin deslizar).
 */
function BoxShowcase() {
  return (
    <figure className="relative aspect-[4/5] w-full overflow-hidden sm:aspect-[16/11] lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:w-[46vw]">
      <Image
        src={photos.heroCaja}
        alt="La caja Caro Sáez: funda marfil con el logo en dorado, el cajón abierto con el Collar Corazón de Miel sobre terciopelo negro y el sobre de gamuza al lado"
        fill
        placeholder="blur"
        loading="eager"
        fetchPriority="high"
        sizes="(min-width: 1024px) 46vw, 100vw"
        className="object-cover object-[50%_42%]"
      />
      {/* Fundido hacia el mensaje: a la izquierda en escritorio, arriba en teléfono. */}
      <div aria-hidden className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#1e1813] to-transparent lg:inset-y-0 lg:right-auto lg:h-auto lg:w-[34%] lg:bg-gradient-to-r lg:from-[#201a15] lg:via-[#201a15]/55" />
      <figcaption className="absolute bottom-5 left-5 flex items-center gap-2.5 text-[0.5625rem] tracking-[0.28em] text-cream/85 uppercase sm:bottom-7 sm:left-7 lg:left-[24%]">
        <Sparkle aria-hidden className="size-2.5 text-gold" />
        Así llega tu joya
      </figcaption>
    </figure>
  );
}

/**
 * Portada de campaña (Black Friday): reemplaza a la portada habitual mientras la campaña está vigente.
 * Fondo oscuro, el nombre de la campaña en grande, la rebaja máxima, la cuenta regresiva y las mismas escenas
 * (foto, video y joya comprable) de la portada de siempre, solo en escritorio. En teléfono y tablet va solo el
 * mensaje: tiene que verse completo, con su botón, sin deslizar. Server Component: el reloj vive en
 * `CampaignTimer` (cliente).
 *
 * El mensaje va SIN animación de entrada: `Reveal` lo dejaría invisible en el HTML hasta que carguen y corran
 * los scripts, y esta es la primera pantalla de la tienda (el titular es lo más grande que se pinta).
 */
export function CampaignHero({
  campaign,
  scenes,
  freeShippingThreshold,
  heading = "Joyas de acero quirúrgico y plata 925",
  showcase = "caja",
}: {
  campaign: PublicCampaign;
  scenes: HeroScene[];
  freeShippingThreshold: number;
  /** Qué acompaña al mensaje: la caja oficial (por defecto) o las escenas con modelo de la portada habitual. */
  showcase?: "caja" | "escenas";
  /** Texto del H1 (la línea pequeña sobre el titular). La portada conserva el de la tienda; la página de la campaña usa el suyo. */
  heading?: string;
}) {
  const copy = campaignCopy(campaign);
  const [first, ...rest] = campaign.name.split(" ");
  const trust = [
    { icon: ShoppingBag, label: "La rebaja se aplica sola en tu bolsa" },
    { icon: Gift, label: "En su caja Caro Sáez" },
    { icon: Truck, label: `Envío gratis sobre ${formatPrice(freeShippingThreshold)}` },
  ];

  return (
    <section className="relative isolate overflow-hidden bg-ink text-cream">
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(70%_90%_at_18%_8%,rgba(201,169,100,0.2),transparent_62%),radial-gradient(60%_80%_at_0%_100%,rgba(135,103,74,0.3),transparent_66%),linear-gradient(180deg,#2a221c_0%,#1c1612_100%)]"
      />
      <Sparkle aria-hidden className="absolute top-[7%] left-[46%] size-4 animate-twinkle text-gold/70 max-lg:hidden" />
      <Sparkle aria-hidden className="absolute top-8 right-6 size-3.5 animate-twinkle text-gold/70 lg:hidden" />

      <Container className="relative z-10 lg:grid lg:min-h-[calc(100svh-10.25rem)] lg:grid-cols-12 lg:items-center">
        <div className="pt-9 pb-12 sm:pt-12 lg:col-span-6 lg:py-10">
          <div>
            {/* El H1 conserva lo que vende la tienda (posicionamiento); el nombre de la campaña es el titular visual. */}
            <h1 className="eyebrow flex items-center gap-3 text-[0.5625rem] text-cream/70 sm:text-[0.625rem]">
              <Sparkle className="size-2.5 shrink-0 text-gold" />
              {heading}
            </h1>
          </div>

          {/* Afiche: el nombre de la campaña y, a su lado (debajo en pantallas angostas), la rebaja máxima. */}
          <div>
            {/* Tamaños en vw con tope: el afiche ocupa ~48 % del ancho y nunca llega a la ola de la foto (≈57 %). */}
            <div className="mt-4 lg:flex lg:items-end lg:gap-[min(2.4vw,2.25rem)]">
              <p className="shrink-0 font-serif text-[clamp(4.6rem,23vw,7rem)] leading-[0.84] tracking-[-0.03em] lg:text-[clamp(6rem,11.2vw,11.25rem)]">
                <span className="block text-cream">{first}</span>
                {rest.length > 0 && <em className="-mt-[0.02em] block pb-[0.08em] text-gold">{rest.join(" ")}</em>}
              </p>
              <div className="mt-5 border-t border-cream/15 pt-5 lg:mt-0 lg:mb-[min(1.1vw,1rem)] lg:shrink-0 lg:border-t-0 lg:border-l lg:border-gold/45 lg:pt-1 lg:pb-1 lg:pl-[min(2.4vw,2.25rem)]">
                <p className="eyebrow text-[0.625rem] text-gold-light sm:text-[0.6875rem] lg:text-[0.5625rem] xl:text-[0.625rem]">Toda la tienda</p>
                <p className="mt-1 font-serif text-cream max-lg:flex max-lg:items-baseline max-lg:gap-x-3 lg:mt-2">
                  <em className="block text-[1.5rem] lg:text-[clamp(1.25rem,0.4rem+1.3vw,2rem)] lg:leading-none">hasta</em>
                  {/* Cifras alineadas (no las antiguas de Playfair, que cuelgan bajo la línea): el número se ve entero y más grande. */}
                  <strong className="block text-[clamp(4.5rem,21vw,6rem)] leading-[0.86] font-normal tracking-[-0.03em] text-gold lining-nums lg:my-[0.06em] lg:text-[clamp(4.25rem,8vw,7.25rem)] lg:leading-[0.9]">
                    {campaign.maxPercent}%
                  </strong>
                  <em className="block text-[1.5rem] lg:text-[clamp(1.25rem,0.4rem+1.3vw,2rem)] lg:leading-none">de descuento</em>
                </p>
              </div>
            </div>
          </div>

          <div>
            <div className="mt-6 grid gap-x-10 gap-y-5 lg:mt-7 lg:border-t lg:border-cream/15 lg:pt-6 xl:grid-cols-[minmax(0,1fr)_17rem] xl:items-center">
              <p className="max-w-[30rem] text-[0.95rem] leading-relaxed text-cream/80 max-sm:hidden lg:text-[1rem]">
                {copy.gifts}: una semana completa, {copy.until.toLowerCase()}.
              </p>
              <CampaignTimer endsAt={campaign.endsAt} label="Termina en" className="sm:max-w-[22rem] lg:max-w-[17rem] xl:max-w-none" />
            </div>
          </div>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            {/* El catálogo completo de la campaña va justo debajo de esta portada. */}
            <ButtonLink href={`#${CAMPAIGN_CATALOG_ID}`} variant="gold" size="lg" className="w-full sm:w-auto">
              Ver todas las ofertas
              <ArrowRight strokeWidth={1.3} />
            </ButtonLink>
            <ButtonLink
              href="/joyas/categoria/sets"
              variant="ghost"
              size="lg"
              // Entre 1024 y 1279 px la columna es angosta y el sello de la foto queda encima: ahí va un solo botón.
              className="w-full border border-cream/30 text-cream hover:border-gold hover:text-gold sm:w-auto lg:max-xl:hidden"
            >
              Sets de regalo
            </ButtonLink>
          </div>

          <div>
            <p className="mt-5 text-[0.8125rem] leading-relaxed text-cream/75 sm:hidden">
              {copy.gifts}, {copy.until.toLowerCase()}.
            </p>
            <ul className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-cream/15 pt-5 lg:mt-8">
              {trust.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-2.5 text-[0.6875rem] tracking-[0.06em] text-cream/70">
                  <Icon aria-hidden className="size-3.5 text-gold" strokeWidth={1.2} />
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Container>

      {showcase === "caja" && <BoxShowcase />}
      {/* Escenas con modelo: solo en escritorio (al lado del mensaje). En teléfono y tablet ni se muestran ni se descargan. */}
      {showcase === "escenas" && scenes.length > 0 && (
        <HeroMedia scenes={scenes} desktopOnly className="max-lg:hidden lg:absolute lg:inset-y-0 lg:right-0 lg:w-[46vw]" />
      )}
    </section>
  );
}
