"use client";

import { useLenis } from "lenis/react";
import { Check, Ruler } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { WhatsAppIcon } from "@/components/icons/social";
import { hasSizeGuide, optionPhrase, PDP_END_ID } from "@/components/pdp/content";
import { DeliveryEstimate } from "@/components/pdp/delivery-estimate";
import { OptionSelector } from "@/components/pdp/option-selector";
import { useCatalog } from "@/components/catalog-provider";
import { WishlistButton } from "@/components/product/wishlist-button";
import { Button, buttonStyles } from "@/components/ui/button";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { useAddToCart } from "@/hooks/use-add-to-cart";
import { optionStock, type Product } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { whatsappLink } from "@/lib/site";
import { cn } from "@/lib/utils";
import { MAX_QUANTITY } from "@/stores/cart";

export type PurchaseProduct = Pick<Product, "slug" | "name" | "price" | "option" | "stock" | "stockByOption"> & {
  /** Miniatura para la barra móvil. */
  image: StaticImageData;
  /** URL absoluta de la ficha (para el mensaje de WhatsApp). */
  url: string;
};

const ease = [0.22, 1, 0.36, 1] as const;
const subscribeNothing = () => () => {};

/**
 * Bloque de compra: variante, cantidad, "Agregar a la bolsa", favoritos,
 * stock bajo, compra por WhatsApp y barra fija en móvil cuando el botón
 * principal sale de la pantalla.
 */
export function ProductPurchase({ product }: { product: PurchaseProduct }) {
  const addToCart = useAddToCart();
  const lenis = useLenis();
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);

  const { option } = product;
  const [selected, setSelected] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [showError, setShowError] = useState(false);
  const [added, setAdded] = useState(false);
  const [barVisible, setBarVisible] = useState(false);

  const ctaRef = useRef<HTMLDivElement>(null);
  const selectorRef = useRef<HTMLDivElement>(null);
  const addedTimer = useRef<number | undefined>(undefined);

  const labelId = useId();
  const errorId = useId();

  const { lowStockThreshold } = useCatalog();
  // Unidades de la opción elegida (o del producto entero mientras no se elija).
  const available = optionStock(product, selected ?? undefined);
  const soldOut = product.stock <= 0;
  const soldOutOptions = new Set(
    option ? option.values.filter((value) => optionStock(product, value) <= 0) : [],
  );
  const needsOption = option !== undefined && selected === null;
  const maxQuantity = Math.max(1, Math.min(MAX_QUANTITY, available));
  const total = product.price * quantity;
  const lowStock = !soldOut && available > 0 && available <= lowStockThreshold;

  // Barra móvil: visible cuando el CTA principal quedó arriba de la pantalla
  // y aún no se llega al final de la ficha.
  useEffect(() => {
    const cta = ctaRef.current;
    if (!cta) return;
    const end = document.getElementById(PDP_END_ID);
    let pastCta = false;
    let reachedEnd = false;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === cta) {
          pastCta = !entry.isIntersecting && entry.boundingClientRect.bottom <= 0;
        } else {
          reachedEnd = entry.isIntersecting || entry.boundingClientRect.top < 0;
        }
      }
      setBarVisible(pastCta && !reachedEnd);
    });
    observer.observe(cta);
    if (end) observer.observe(end);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => window.clearTimeout(addedTimer.current), []);

  function revealSelector() {
    setShowError(true);
    const node = selectorRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const comfortablyVisible = rect.top >= 96 && rect.bottom <= window.innerHeight - 96;
    if (!comfortablyVisible) {
      if (lenis) lenis.scrollTo(node, { offset: -180, duration: 1.1 });
      else node.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    node.querySelector<HTMLElement>('[role="radio"]')?.focus({ preventScroll: true });
  }

  function handleAdd() {
    if (soldOut) return;
    if (needsOption) {
      revealSelector();
      return;
    }
    addToCart(product, selected ?? undefined, quantity);
    setAdded(true);
    window.clearTimeout(addedTimer.current);
    addedTimer.current = window.setTimeout(() => setAdded(false), 2400);
  }

  function handleSelect(value: string) {
    setSelected(value);
    setQuantity((current) => Math.min(current, Math.max(1, optionStock(product, value))));
    setShowError(false);
  }

  const phrase = option ? optionPhrase(option) : "";
  const status = soldOut ? "soldOut" : added ? "added" : needsOption ? "choose" : "ready";

  const whatsappMessage = [
    "¡Hola, Caro Sáez! Me gustaría comprar esta joya:",
    "",
    product.name,
    option && selected ? `${option.name}: ${selected}` : null,
    `Cantidad: ${quantity}`,
    `Total: ${formatPrice(total)}`,
    "",
    product.url,
  ]
    .filter((line) => line !== null)
    .join("\n");

  return (
    <div className="flex flex-col">
      {option && (
        <div className="mb-7">
          <div className="mb-3.5 flex items-baseline justify-between gap-4">
            <p id={labelId} className="eyebrow text-[0.625rem] text-taupe">
              {option.name}
              {selected && (
                <span
                  className={cn(
                    "ml-2.5 text-ink tracking-normal normal-case",
                    option.name === "Letra" ? "font-serif text-[0.9375rem]" : "text-[0.75rem]",
                  )}
                >
                  {selected}
                </span>
              )}
            </p>
            {hasSizeGuide(option) && (
              <Link
                href="/guia-de-tallas"
                className="inline-flex shrink-0 items-center gap-1.5 text-[0.75rem] text-taupe transition-colors link-underline hover:text-ink"
              >
                <Ruler aria-hidden className="size-3.5" strokeWidth={1.2} />
                Guía de tallas
              </Link>
            )}
          </div>

          <OptionSelector
            ref={selectorRef}
            option={option}
            value={selected}
            onChange={handleSelect}
            invalid={showError}
            soldOut={soldOutOptions}
            labelId={labelId}
            errorId={errorId}
          />

          <AnimatePresence initial={false}>
            {showError && (
              <motion.p
                key="error"
                id={errorId}
                role="alert"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.45, ease }}
                className="overflow-hidden text-[0.75rem] text-[#a2533f]"
              >
                <span className="block pt-3">Elige {phrase} para agregar esta joya a tu bolsa.</span>
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex items-center gap-4">
          <span className="eyebrow text-[0.625rem] text-taupe" aria-hidden>
            Cantidad
          </span>
          <QuantityStepper value={quantity} onChange={setQuantity} max={maxQuantity} size="sm" />
        </div>
        {lowStock && <StockHint stock={available} />}
      </div>

      <div ref={ctaRef} className="@container mt-5 flex gap-2.5">
        <Button
          size="lg"
          onClick={handleAdd}
          disabled={soldOut}
          aria-disabled={needsOption || undefined}
          className="flex-1 px-6 aria-disabled:bg-ink/70 aria-disabled:before:hidden"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={status}
              initial={{ y: "120%", opacity: 0 }}
              animate={{ y: "0%", opacity: 1 }}
              exit={{ y: "-120%", opacity: 0 }}
              transition={{ duration: 0.4, ease }}
              className="flex items-center gap-2.5"
            >
              {status === "soldOut" && "Agotada"}
              {status === "added" && (
                <>
                  <Check aria-hidden strokeWidth={1.5} />
                  Agregada a tu bolsa
                </>
              )}
              {status === "choose" && `Elige ${phrase}`}
              {status === "ready" && (
                <>
                  Agregar a la bolsa
                  <span className="hidden text-cream/70 @md:inline">· {formatPrice(total)}</span>
                </>
              )}
            </motion.span>
          </AnimatePresence>
        </Button>
        <WishlistButton slug={product.slug} name={product.name} variant="outline" className="size-14" />
      </div>

      <a
        href={whatsappLink(whatsappMessage)}
        target="_blank"
        rel="noreferrer"
        className={buttonStyles({ variant: "outline", className: "mt-3 w-full" })}
      >
        <WhatsAppIcon />
        Comprar por WhatsApp
      </a>

      {!soldOut && <DeliveryEstimate className="mt-5" />}

      {mounted &&
        createPortal(
          <AnimatePresence>
            {barVisible && (
              <motion.div
                key="sticky-add"
                initial={{ y: "105%" }}
                animate={{ y: "0%" }}
                exit={{ y: "105%" }}
                transition={{ duration: 0.6, ease }}
                className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-cream/92 pb-[env(safe-area-inset-bottom)] shadow-[0_-24px_60px_-36px_rgba(59,50,42,0.4)] backdrop-blur-xl lg:hidden"
              >
                <div className="container-luxe flex h-[4.5rem] items-center gap-3.5">
                  <div className="relative h-12 w-[2.4rem] shrink-0 overflow-hidden rounded-[2px] bg-sand">
                    <Image src={product.image} alt="" fill sizes="48px" className="object-cover" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-serif text-[0.9375rem] leading-tight text-ink">{product.name}</p>
                    <p className="mt-1 truncate text-[0.6875rem] text-taupe tabular-nums">
                      {formatPrice(total)}
                      {option && selected && (
                        <>
                          <span aria-hidden> · </span>
                          {option.name} {selected}
                        </>
                      )}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={handleAdd}
                    disabled={soldOut}
                    aria-disabled={needsOption || undefined}
                    className="px-5 aria-disabled:bg-ink/75 aria-disabled:before:hidden"
                  >
                    {status === "soldOut" && "Agotada"}
                    {status === "added" && (
                      <>
                        <Check aria-hidden strokeWidth={1.5} />
                        Agregada
                      </>
                    )}
                    {status === "choose" && option && `Elegir ${option.name.toLowerCase()}`}
                    {status === "ready" && "Agregar"}
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}

function StockHint({ stock }: { stock: number }) {
  return (
    <p className="flex items-center gap-2.5 text-[0.75rem] text-bronze">
      <span aria-hidden className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-gold/70" />
        <span className="relative inline-flex size-2 rounded-full bg-gold" />
      </span>
      {stock === 1 ? "¡Queda solo 1 unidad!" : `Quedan solo ${stock} unidades`}
    </p>
  );
}
