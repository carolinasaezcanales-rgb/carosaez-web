import Image from "next/image";
import { InstagramIcon } from "@/components/icons/social";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { buttonStyles } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { photos } from "@/lib/images";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

// Mosaico: dos piezas grandes (2×2) y cuatro pequeñas. En móvil, 3 columnas compactas.
const large = "(min-width: 1472px) 480px, (min-width: 768px) 32vw, 66vw";
const small = "(min-width: 1472px) 240px, (min-width: 768px) 16vw, 33vw";
const tiles = [
  { span: "col-span-2 row-span-2", sizes: large, alt: "Manos sacando el cajón de la caja Caro Sáez Joyas, con el sobre de gamuza dentro sobre terciopelo negro" },
  { span: "", sizes: small, alt: "Sobre de gamuza Caro Sáez con el logo grabado, junto a la caja marfil con el logo en dorado" },
  { span: "", sizes: small, alt: "Caja Caro Sáez Joyas cerrada, con su cinta de raso, junto al sobre de gamuza sobre lino y una ramita de olivo" },
  {
    span: "md:col-span-2 md:row-span-2",
    sizes: "(min-width: 1472px) 480px, (min-width: 768px) 32vw, 33vw",
    alt: "Mujer con aros dorados de argolla y gota sosteniendo la caja Caro Sáez Joyas, con el logo en dorado",
  },
  { span: "", sizes: small, alt: "Dos cajas Caro Sáez Joyas apiladas y un sobre de gamuza, sobre lino junto a la ventana" },
  { span: "", sizes: small, alt: "Kit Tres Auroras: tres pares de aros de cristal sobre el terciopelo del cajón, junto a la caja y su sobre de gamuza" },
];

/** Comunidad de Instagram: mosaico de fotos de marca. */
export function InstagramMosaic() {
  return (
    <section aria-labelledby="instagram-title" className="py-24 md:py-36">
      <Container>
        <SectionHeading
          align="left"
          eyebrow="Síguenos en Instagram"
          title={
            <span id="instagram-title">
              <em className="text-bronze">{site.instagramHandle}</em>
            </span>
          }
          description="Inspiración, lanzamientos y la forma en que nuestra comunidad lleva sus joyas. Etiquétanos para aparecer aquí."
          action={
            <a
              href={site.instagram}
              target="_blank"
              rel="noreferrer"
              className={buttonStyles({ variant: "outline", className: "w-full sm:w-auto" })}
            >
              <InstagramIcon className="size-4" />
              Seguir en Instagram
              <span className="sr-only"> (se abre en una pestaña nueva)</span>
            </a>
          }
        />

        <Stagger
          as="ul"
          stagger={0.07}
          amount={0.1}
          className="mt-12 grid grid-cols-3 gap-2 md:mt-16 md:grid-cols-6 md:gap-3"
        >
          {photos.social.map((photo, index) => {
            const tile = tiles[index % tiles.length];
            return (
              <StaggerItem as="li" key={photo.src} className={cn("relative", tile.span)}>
                <a
                  href={site.instagram}
                  target="_blank"
                  rel="noreferrer"
                  tabIndex={-1}
                  aria-hidden
                  className="group relative block aspect-square overflow-hidden rounded-[2px] bg-sand"
                >
                  <Image
                    src={photo}
                    alt={tile.alt}
                    fill
                    sizes={tile.sizes}
                    placeholder="blur"
                    className="object-cover transition-transform duration-[1400ms] ease-luxe group-hover:scale-[1.06]"
                  />
                  <span className="absolute inset-0 grid place-items-center bg-ink/0 text-ivory opacity-0 transition duration-500 ease-luxe group-hover:bg-ink/30 group-hover:opacity-100">
                    <InstagramIcon className="size-7 translate-y-2 transition-transform duration-500 ease-luxe group-hover:translate-y-0" />
                  </span>
                </a>
              </StaggerItem>
            );
          })}
        </Stagger>
      </Container>
    </section>
  );
}
