"use client";

import { ArrowRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Price } from "@/components/ui/price";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

export type HotspotProduct = {
  name: string;
  href: string;
  price: number;
  /** Precio de lista, si una campaña rebaja la joya (`price` es el rebajado). */
  compareAtPrice?: number;
  material: string;
  image: StaticImageData;
};

/**
 * Punto comprable sobre la fotografía: se abre al pasar el cursor, al enfocar
 * con teclado o al tocar en pantallas táctiles. Escape o un toque fuera lo cierran.
 */
export function HeroHotspot({
  product,
  className,
  style,
  delay = 1.6,
}: {
  product: HotspotProduct;
  className?: string;
  style?: CSSProperties;
  delay?: number;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | null>(null);
  // Último tipo de puntero: evita que el foco de un toque abra y el clic cierre a la vez.
  const pointer = useRef<string>("keyboard");
  const skipFocusOpen = useRef(false);
  const cardId = useId();
  const reduce = useReducedMotion();

  const cancelClose = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };
  const show = () => {
    cancelClose();
    setOpen(true);
  };
  const hideSoon = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setOpen(false), 160);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      if (rootRef.current?.contains(document.activeElement)) {
        skipFocusOpen.current = true;
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(
    () => () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    },
    [],
  );

  return (
    <motion.div
      ref={rootRef}
      initial={{ opacity: 0, scale: 0.4 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.9, delay, ease }}
      style={style}
      className={cn("absolute z-20 -translate-x-1/2 -translate-y-1/2", className)}
      onPointerEnter={(event) => event.pointerType === "mouse" && show()}
      onPointerLeave={(event) => event.pointerType === "mouse" && hideSoon()}
      onBlur={(event) => {
        if (!rootRef.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={cardId}
        aria-label={`${product.name}: ver detalle de la joya en la foto`}
        onPointerDown={(event) => {
          pointer.current = event.pointerType;
        }}
        onFocus={() => {
          const fromTouch = pointer.current === "touch" || pointer.current === "pen";
          if (!fromTouch && !skipFocusOpen.current) show();
          skipFocusOpen.current = false;
        }}
        onClick={() => {
          if (pointer.current === "mouse") show();
          else setOpen((value) => !value);
          pointer.current = "keyboard";
        }}
        className="relative grid size-11 place-items-center rounded-full focus-visible:outline-offset-0"
      >
        {!reduce && (
          <motion.span
            aria-hidden
            className="absolute size-4 rounded-full bg-gold-light"
            animate={{ scale: [1, 3], opacity: [0.75, 0] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeOut" }}
          />
        )}
        <span
          aria-hidden
          className={cn(
            "relative grid size-[1.125rem] place-items-center rounded-full bg-ivory/90 shadow-[0_6px_18px_-4px_rgba(59,50,42,0.45)] backdrop-blur-sm transition-transform duration-500 ease-luxe",
            open && "scale-110",
          )}
        >
          <span className="size-2 rounded-full bg-gold" />
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={cardId}
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.45, ease }}
            className="absolute top-full left-1/2 z-10 mt-1 w-[16.5rem] origin-top -translate-x-1/2"
          >
            <Link
              href={product.href}
              className="group/card flex items-center gap-4 rounded-[3px] bg-ivory/95 p-2.5 pr-4 text-left shadow-[0_24px_60px_-24px_rgba(59,50,42,0.55)] ring-1 ring-line/70 backdrop-blur-md"
            >
              <span className="relative h-[4.75rem] w-[3.8rem] shrink-0 overflow-hidden rounded-[2px] bg-sand">
                <Image
                  src={product.image}
                  alt=""
                  fill
                  sizes="64px"
                  placeholder="blur"
                  className="object-cover transition-transform duration-700 ease-luxe group-hover/card:scale-105"
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="eyebrow block text-[0.5rem] text-taupe">{product.material}</span>
                <span className="mt-1 block font-serif text-[1rem] leading-tight text-ink">{product.name}</span>
                <span className="mt-2 flex items-center justify-between gap-3">
                  <Price amount={product.price} compareAt={product.compareAtPrice} className="text-[0.8125rem] text-ink" />
                  <span className="eyebrow inline-flex items-center gap-1.5 text-[0.5625rem] text-bronze">
                    Ver joya
                    <ArrowRight
                      aria-hidden
                      className="size-3 transition-transform duration-500 ease-luxe group-hover/card:translate-x-0.5"
                      strokeWidth={1.3}
                    />
                  </span>
                </span>
              </span>
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
