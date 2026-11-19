"use client";

import useEmblaCarousel from "embla-carousel-react";
import { useLenis } from "lenis/react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { GallerySlide } from "@/components/pdp/product-gallery";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

const pad = (value: number) => String(value).padStart(2, "0");

type GalleryLightboxProps = {
  slides: GallerySlide[];
  productName: string;
  open: boolean;
  startIndex: number;
  onOpenChange: (open: boolean) => void;
};

/** Vista a pantalla completa: deslizable, con flechas de teclado y zoom al hacer clic. */
export function GalleryLightbox({ slides, productName, open, startIndex, onOpenChange }: GalleryLightboxProps) {
  const lenis = useLenis();

  // Lenis no debe mover la página detrás del visor.
  useEffect(() => {
    if (!lenis || !open) return;
    lenis.stop();
    return () => lenis.start();
  }, [lenis, open]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-cream"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5, ease }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount aria-describedby={undefined}>
              <motion.div
                data-lenis-prevent
                className="fixed inset-0 z-50 flex flex-col outline-none"
                initial={{ opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.985 }}
                transition={{ duration: 0.55, ease }}
              >
                <Dialog.Title className="sr-only">Galería de {productName}</Dialog.Title>
                <LightboxBody slides={slides} productName={productName} startIndex={startIndex} />
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

function LightboxBody({
  slides,
  productName,
  startIndex,
}: {
  slides: GallerySlide[];
  productName: string;
  startIndex: number;
}) {
  const zoomedRef = useRef(false);
  const [zoomed, setZoomed] = useState(false);
  const [selected, setSelected] = useState(startIndex);
  const [emblaRef, emblaApi] = useEmblaCarousel({
    startIndex,
    loop: slides.length > 2,
    duration: 30,
    // Con la imagen ampliada, arrastrar mueve la lupa en vez de cambiar de foto.
    watchDrag: () => !zoomedRef.current,
  });

  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => {
      setSelected(emblaApi.selectedScrollSnap());
      zoomedRef.current = false;
      setZoomed(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        emblaApi.scrollPrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        emblaApi.scrollNext();
      }
    };
    emblaApi.on("select", onSelect);
    window.addEventListener("keydown", onKey);
    return () => {
      emblaApi.off("select", onSelect);
      window.removeEventListener("keydown", onKey);
    };
  }, [emblaApi]);

  function toggleZoom() {
    zoomedRef.current = !zoomedRef.current;
    setZoomed(zoomedRef.current);
  }

  const current = slides[selected];

  return (
    <>
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 px-5 md:h-20 md:px-8">
        <p className="eyebrow w-28 text-[0.625rem] text-taupe tabular-nums" aria-live="polite">
          <span className="text-ink">{pad(selected + 1)}</span>
          <span className="mx-1.5 text-taupe/60">/</span>
          {pad(slides.length)}
        </p>
        <p className="hidden min-w-0 truncate text-center font-serif text-[1.125rem] text-ink md:block">
          {current?.caption?.eyebrow ?? productName}
        </p>
        <div className="flex w-28 justify-end">
          <Dialog.Close className="group inline-flex items-center gap-3 text-ink" aria-label="Cerrar galería">
            <span className="eyebrow hidden text-[0.625rem] text-taupe transition-colors group-hover:text-ink md:inline">
              Cerrar
            </span>
            <span className="grid size-10 place-items-center rounded-full border border-ink/15 transition-colors duration-300 group-hover:border-ink">
              <X className="size-4" strokeWidth={1.2} />
            </span>
          </Dialog.Close>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={emblaRef} className="h-full overflow-hidden">
          <div className="flex h-full">
            {slides.map((slide, index) => (
              <LightboxSlide
                key={slide.image.src}
                slide={slide}
                position={`${index + 1} de ${slides.length}`}
                zoomed={zoomed && index === selected}
                onToggleZoom={toggleZoom}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => emblaApi?.scrollPrev()}
          aria-label="Imagen anterior"
          className={cn(arrowButton, "left-6 lg:left-10")}
        >
          <ArrowLeft className="size-4" strokeWidth={1.2} />
        </button>
        <button
          type="button"
          onClick={() => emblaApi?.scrollNext()}
          aria-label="Imagen siguiente"
          className={cn(arrowButton, "right-6 lg:right-10")}
        >
          <ArrowRight className="size-4" strokeWidth={1.2} />
        </button>
      </div>

      <footer className="flex shrink-0 flex-col items-center gap-4 px-5 pt-4 pb-6 md:pb-8">
        {current?.caption && (
          <p className="text-center font-serif text-[1rem] text-ink/85 italic md:hidden">{current.caption.title}</p>
        )}
        <div className="flex justify-center gap-2.5">
          {slides.map((slide, index) => (
            <button
              key={slide.image.src}
              type="button"
              onClick={() => emblaApi?.scrollTo(index)}
              aria-label={`Ver imagen ${index + 1} de ${slides.length}`}
              aria-current={index === selected || undefined}
              className={cn(
                "relative h-16 w-[3.2rem] overflow-hidden rounded-[2px] bg-sand outline-offset-4 transition-[opacity,box-shadow] duration-500",
                index === selected
                  ? "opacity-100 shadow-[0_0_0_1px_var(--color-ink)]"
                  : "opacity-50 hover:opacity-100",
              )}
            >
              <Image
                src={slide.image}
                alt=""
                fill
                sizes="56px"
                className="object-cover"
                style={slide.focus ? { objectPosition: slide.focus } : undefined}
              />
            </button>
          ))}
        </div>
      </footer>
    </>
  );
}

const arrowButton =
  "absolute top-1/2 hidden size-12 -translate-y-1/2 place-items-center rounded-full border border-ink/15 bg-ivory/70 text-ink backdrop-blur-md transition-colors duration-300 hover:border-ink hover:bg-ivory md:grid";

function LightboxSlide({
  slide,
  position,
  zoomed,
  onToggleZoom,
}: {
  slide: GallerySlide;
  position: string;
  zoomed: boolean;
  onToggleZoom: () => void;
}) {
  const imageRef = useRef<HTMLImageElement>(null);

  // El punto de ampliación sigue al puntero, relativo a la foto visible.
  function aim(event: PointerEvent<HTMLButtonElement>) {
    const image = imageRef.current;
    if (!image) return;
    const rect = image.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((event.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((event.clientY - rect.top) / rect.height) * 100));
    image.style.setProperty("--zoom-x", `${x.toFixed(2)}%`);
    image.style.setProperty("--zoom-y", `${y.toFixed(2)}%`);
  }

  return (
    <div
      role="group"
      aria-roledescription="diapositiva"
      aria-label={position}
      className="relative flex h-full min-w-0 shrink-0 grow-0 basis-full items-center justify-center overflow-hidden px-4 md:px-28"
    >
      <Image
        ref={imageRef}
        src={slide.image}
        alt={slide.alt}
        sizes="100vw"
        placeholder="blur"
        draggable={false}
        className={cn(
          "pointer-events-none block h-auto max-h-full w-auto max-w-full origin-[var(--zoom-x,50%)_var(--zoom-y,50%)] rounded-[2px] object-contain select-none transition-transform duration-700 ease-luxe motion-reduce:transition-none",
          zoomed && "scale-[2.2]",
        )}
      />
      <button
        type="button"
        onPointerDown={aim}
        onPointerMove={(event) => {
          if (zoomed) aim(event);
        }}
        onClick={onToggleZoom}
        aria-pressed={zoomed}
        aria-label={zoomed ? "Alejar imagen" : "Acercar imagen"}
        className={cn("absolute inset-0", zoomed ? "cursor-zoom-out touch-none" : "cursor-zoom-in")}
      />
    </div>
  );
}
