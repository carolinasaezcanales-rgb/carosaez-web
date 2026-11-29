"use client";

import useEmblaCarousel from "embla-carousel-react";
import { Expand } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import { useEffect, useRef, useState, ViewTransition, type PointerEvent, type ReactNode } from "react";
import { GalleryLightbox } from "@/components/pdp/gallery-lightbox";
import { PromoSticker } from "@/components/campaign/promo-sticker";
import type { ProductPromo } from "@/lib/campaign";
import { cn } from "@/lib/utils";

export type GallerySlide = {
  image: StaticImageData;
  alt: string;
  /** Leyenda editorial sobre la foto (p. ej. "Así llega tu joya"). */
  caption?: { eyebrow: string; title: string };
  /** Encuadre al recortar (object-position), p. ej. "left center". */
  focus?: string;
};

type ProductGalleryProps = {
  slides: GallerySlide[];
  productName: string;
  /** Nombre de View Transition compartido con la ProductCard (morph). */
  transitionName: string;
  /** Campaña vigente que rebaja la joya: pone la pegatina sobre la foto principal. */
  promo?: ProductPromo;
  className?: string;
};

// La misma lista de slides es carrusel en móvil y grilla editorial en escritorio:
// primera imagen a todo el ancho de la columna (7/12) y luego dos por fila.
const HERO_SIZES =
  "(min-width: 1472px) 800px, (min-width: 1024px) 55vw, (min-width: 768px) 60vw, (min-width: 640px) 74vw, 88vw";
const TILE_SIZES =
  "(min-width: 1472px) 400px, (min-width: 1024px) 28vw, (min-width: 768px) 60vw, (min-width: 640px) 74vw, 88vw";

/**
 * Galería de la ficha. Móvil/tablet: carrusel deslizable (Embla) con barra de
 * progreso. Escritorio: imágenes grandes con lupa que sigue al cursor y
 * apertura a pantalla completa.
 */
export function ProductGallery({ slides, productName, transitionName, promo, className }: ProductGalleryProps) {
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: "start",
    containScroll: "trimSnaps",
    breakpoints: { "(min-width: 1024px)": { active: false } },
  });
  const [selected, setSelected] = useState(0);
  const [snapCount, setSnapCount] = useState(slides.length);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const thumbRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => {
      setSelected(emblaApi.selectedScrollSnap());
      setSnapCount(emblaApi.scrollSnapList().length);
    };
    const onScroll = () => {
      const thumb = thumbRef.current;
      if (!thumb) return;
      const steps = Math.max(1, emblaApi.scrollSnapList().length - 1);
      const progress = Math.min(1, Math.max(0, emblaApi.scrollProgress()));
      thumb.style.transform = `translate3d(${progress * steps * 100}%, 0, 0)`;
    };
    emblaApi.on("select", onSelect).on("reInit", onSelect).on("scroll", onScroll).on("reInit", onScroll);
    return () => {
      emblaApi.off("select", onSelect).off("reInit", onSelect).off("scroll", onScroll).off("reInit", onScroll);
    };
  }, [emblaApi]);

  function openLightbox(index: number) {
    setLightboxIndex(index);
    setLightboxOpen(true);
  }

  return (
    <div className={cn("relative", className)}>
      <div
        ref={emblaRef}
        role="region"
        aria-roledescription="carrusel"
        aria-label={`Imágenes de ${productName}`}
        className="overflow-hidden lg:overflow-visible"
      >
        <div className="flex touch-pan-y touch-pinch-zoom gap-1.5 sm:gap-2 lg:grid lg:grid-cols-2 lg:gap-3">
          {slides.map((slide, index) => {
            const hero = index === 0;
            const image = (
              <Image
                src={slide.image}
                alt={slide.alt}
                fill
                sizes={hero ? HERO_SIZES : TILE_SIZES}
                placeholder="blur"
                priority={hero}
                className="object-cover"
                style={slide.focus ? { objectPosition: slide.focus } : undefined}
              />
            );
            return (
              <div
                key={slide.image.src}
                role="group"
                aria-roledescription="diapositiva"
                aria-label={`${index + 1} de ${slides.length}`}
                className={cn(
                  "relative min-w-0 shrink-0 grow-0 basis-[86%] sm:basis-[72%] md:basis-[58%] lg:basis-auto",
                  hero && "lg:col-span-2",
                )}
              >
                {hero && promo && <PromoSticker promo={promo} className="absolute top-3 left-3 z-[1] size-[5.25rem] lg:top-5 lg:left-5 lg:size-[7rem]" />}
                <ZoomFrame
                  image={slide.image}
                  caption={slide.caption}
                  focus={slide.focus}
                  label={`Ver imagen ${index + 1} de ${slides.length} en pantalla completa`}
                  onOpen={() => openLightbox(index)}
                >
                  {hero ? (
                    <ViewTransition name={transitionName} share="morph" default="none">
                      {image}
                    </ViewTransition>
                  ) : (
                    image
                  )}
                </ZoomFrame>
              </div>
            );
          })}
        </div>
      </div>

      {/* Progreso del carrusel (solo móvil/tablet) */}
      <div className="container-luxe mt-5 flex items-center gap-5 lg:hidden" aria-hidden>
        <span className="relative h-px flex-1 overflow-hidden bg-line">
          <span
            ref={thumbRef}
            className="absolute inset-y-0 left-0 bg-ink will-change-transform"
            style={{ width: `${100 / Math.max(1, snapCount)}%` }}
          />
        </span>
        <span className="eyebrow text-[0.625rem] text-taupe tabular-nums">
          <span className="text-ink">{String(selected + 1).padStart(2, "0")}</span>
          <span className="mx-1.5 text-taupe/60">/</span>
          {String(snapCount).padStart(2, "0")}
        </span>
      </div>

      <GalleryLightbox
        slides={slides}
        productName={productName}
        open={lightboxOpen}
        startIndex={lightboxIndex}
        onOpenChange={setLightboxOpen}
      />
    </div>
  );
}

/**
 * Marco de imagen con lupa en escritorio: al pasar el cursor la foto se amplía
 * y el punto de origen sigue al puntero. Un clic abre la vista completa.
 */
function ZoomFrame({
  image,
  caption,
  focus,
  label,
  onOpen,
  children,
}: {
  image: StaticImageData;
  caption?: GallerySlide["caption"];
  focus?: string;
  label: string;
  onOpen: () => void;
  children: ReactNode;
}) {
  // La capa en alta resolución solo se pide la primera vez que se usa la lupa.
  const [hiRes, setHiRes] = useState(false);
  const [hiResReady, setHiResReady] = useState(false);

  function track(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== "mouse") return;
    const target = event.currentTarget;
    const rect = target.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    target.style.setProperty("--zoom-x", `${x.toFixed(2)}%`);
    target.style.setProperty("--zoom-y", `${y.toFixed(2)}%`);
  }

  function handleEnter(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== "mouse") return;
    track(event);
    if (!hiRes && window.matchMedia("(min-width: 1024px)").matches) setHiRes(true);
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      onPointerEnter={handleEnter}
      onPointerMove={track}
      aria-label={label}
      className="group/zoom relative block aspect-[4/5] w-full overflow-hidden bg-sand lg:cursor-zoom-in lg:rounded-[3px]"
    >
      <span className="absolute inset-0 block origin-[var(--zoom-x,50%)_var(--zoom-y,50%)] transition-transform duration-[900ms] ease-luxe motion-reduce:transition-none lg:group-hover/zoom:scale-[1.85]">
        {children}
        {hiRes && (
          <Image
            src={image}
            alt=""
            fill
            sizes="100vw"
            onLoad={() => setHiResReady(true)}
            style={focus ? { objectPosition: focus } : undefined}
            className={cn(
              "object-cover transition-opacity duration-500",
              hiResReady ? "opacity-0 group-hover/zoom:opacity-100" : "opacity-0",
            )}
          />
        )}
      </span>

      {caption && (
        <span className="absolute inset-x-3 bottom-3 flex flex-col items-start rounded-[3px] bg-ivory/85 px-4 py-3.5 text-left shadow-[0_14px_40px_-24px_rgba(59,50,42,0.5)] backdrop-blur-md transition-opacity duration-500 sm:inset-x-4 sm:bottom-4 lg:group-hover/zoom:opacity-0">
          <span className="eyebrow text-[0.5625rem] text-bronze">{caption.eyebrow}</span>
          <span className="mt-1.5 font-serif text-[1.0625rem] leading-snug text-ink">{caption.title}</span>
        </span>
      )}

      <span
        aria-hidden
        className="absolute right-4 bottom-4 hidden size-10 place-items-center rounded-full bg-ivory/85 text-ink opacity-0 backdrop-blur-md transition-opacity duration-500 group-hover/zoom:opacity-100 group-focus-visible/zoom:opacity-100 lg:grid"
      >
        <Expand className="size-4" strokeWidth={1.2} />
      </span>
    </button>
  );
}
