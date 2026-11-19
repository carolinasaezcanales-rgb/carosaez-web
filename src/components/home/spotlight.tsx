import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { ParallaxImage } from "@/components/home/parallax";
import { Reveal } from "@/components/motion/reveal";
import { TextReveal } from "@/components/motion/text-reveal";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { Marquee } from "@/components/ui/marquee";
import { getCollection, getMaterial, productHref, type Product } from "@/lib/catalog";
import { formatPrice, installment } from "@/lib/format";
import { photos } from "@/lib/images";
import { commerce, site } from "@/lib/site";
import { cn } from "@/lib/utils";

// Constelación fija (sin aleatoriedad en el servidor).
const stars = [
  { className: "top-[9%] left-[7%] size-2.5", delay: "0s" },
  { className: "top-[16%] left-[38%] size-1.5", delay: "1.2s" },
  { className: "top-[7%] right-[24%] size-3", delay: "0.6s" },
  { className: "top-[22%] right-[8%] size-2", delay: "2s" },
  { className: "top-[30%] left-[22%] size-1.5", delay: "2.6s" },
  { className: "top-[4%] left-[62%] size-2", delay: "1.8s" },
];

const words = ["Luz", "Esencia", "Momentos", "Historias", "Brillo", "Promesas", "Detalles"];

/** La pieza firma sobre un cielo nocturno: la joya destacada de la portada brilla en la oscuridad. */
export function Spotlight({ product }: { product: Product }) {
  const material = getMaterial(product.material);
  const href = productHref(product);
  const collection = getCollection(product.collection);
  // Nombre del producto con la última palabra en cursiva dorada: "Collar Latido *Libre*".
  const words_ = product.name.trim().split(/\s+/);
  const title = words_.length > 1 ? `${words_.slice(0, -1).join(" ")} *${words_[words_.length - 1]}*` : product.name;

  return (
    <section className="relative overflow-hidden bg-ink text-cream">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[42rem]">
        {stars.map((star) => (
          <span
            key={star.className}
            className={cn("absolute animate-twinkle text-gold-light/75", star.className)}
            style={{ animationDelay: star.delay }}
          >
            <Sparkle className="size-full" />
          </span>
        ))}
        <div className="absolute top-[-30%] left-1/2 size-[60rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(201,169,100,0.16),transparent)]" />
      </div>

      <Container className="relative pt-24 md:pt-36">
        <Reveal y={12}>
          <p className="eyebrow flex items-center gap-3 text-gold-light/80">
            <Sparkle className="size-2.5 text-gold" />
            La pieza firma{collection ? ` · Colección ${collection.name}` : ""}
          </p>
        </Reveal>
        <TextReveal
          as="h2"
          text={title}
          italicClassName="italic text-gold-light"
          className="mt-6 font-serif text-display-2xl text-ivory"
        />
      </Container>

      <Reveal amount={0.1} className="relative mt-12 md:mt-16">
        <ParallaxImage
          src={photos.editorialSpotlight}
          alt={`${product.name} en ${material?.name.toLowerCase() ?? "plata 925"}, la pieza firma de Caro Sáez`}
          sizes="100vw"
          strength={7}
          className="aspect-[4/5] w-full bg-bronze/30 sm:aspect-[16/10] lg:aspect-[21/9]"
        />
      </Reveal>

      <Container className="relative grid gap-12 pt-14 pb-20 md:pt-20 md:pb-28 lg:grid-cols-12 lg:items-end lg:gap-8">
        <Reveal className="lg:col-span-6">
          <p className="max-w-xl font-serif text-display-sm text-ivory italic">“{site.promise}”</p>
          <p className="mt-6 max-w-md text-[0.9375rem] leading-relaxed text-cream/65">{product.description}</p>
        </Reveal>

        <Reveal delay={0.15} className="lg:col-span-5 lg:col-start-8">
          <dl className="grid grid-cols-2 gap-6 border-t border-cream/15 pt-6">
            <div>
              <dt className="eyebrow text-[0.5625rem] text-cream/55">Material</dt>
              <dd className="mt-2 text-[0.875rem] text-cream/90">{material?.name}</dd>
            </div>
            <div>
              <dt className="eyebrow text-[0.5625rem] text-cream/55">Precio</dt>
              <dd className="mt-1.5 font-serif text-[1.625rem] leading-none text-ivory tabular-nums">
                {formatPrice(product.price)}
              </dd>
              {commerce.interestFreeInstallments && (
                <dd className="mt-2 text-[0.75rem] text-cream/60">
                  o {commerce.installments} cuotas de {formatPrice(installment(product.price, commerce.installments))} sin
                  interés
                </dd>
              )}
            </div>
          </dl>
          <div className="mt-9 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-8">
            <ButtonLink href={href} variant="gold" size="lg" className="w-full sm:w-auto">
              Ver la joya
              <ArrowRight strokeWidth={1.3} />
            </ButtonLink>
            <Link
              href={`/colecciones/${product.collection}`}
              className="eyebrow group inline-flex items-center justify-center gap-2 text-[0.625rem] text-cream/80 transition-colors hover:text-ivory"
            >
              <span className="link-underline pb-1">Explorar {collection?.name ?? "la colección"}</span>
            </Link>
          </div>
        </Reveal>
      </Container>

      <div aria-hidden className="border-t border-cream/10 py-10 md:py-14">
        <Marquee duration={70} trackClassName="gap-10 pr-10 md:gap-14 md:pr-14">
          {words.map((word) => (
            <Fragment key={word}>
              <span className="font-serif text-display-lg whitespace-nowrap text-gold-light italic">{word}</span>
              <Sparkle className="size-4 text-gold md:size-5" />
            </Fragment>
          ))}
        </Marquee>
      </div>
    </section>
  );
}
