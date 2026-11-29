"use client";

import { Lock, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Dialog } from "radix-ui";
import { CartEmpty } from "@/components/cart/cart-empty";
import { useCatalog } from "@/components/catalog-provider";
import { CartLineItem } from "@/components/cart/cart-line-item";
import { CartSuggestions } from "@/components/cart/cart-suggestions";
import { FreeShippingMeter } from "@/components/cart/free-shipping-meter";
import { GiftMessage } from "@/components/cart/gift-message";
import { RemovedNotice } from "@/components/cart/removed-notice";
import { useLineRemoval } from "@/components/cart/use-line-removal";
import { ShippingEstimator, useEstimatedShipping } from "@/components/checkout/shipping-estimator";
import { ButtonLink } from "@/components/ui/button";
import { usePersistHydrated } from "@/hooks/use-persist-hydrated";
import { formatPrice, pluralize } from "@/lib/format";
import { summarize, useCart, useCartLines } from "@/stores/cart";
import { useUI } from "@/stores/ui";

const ease = [0.22, 1, 0.36, 1] as const;

/** Panel lateral de la bolsa. Se abre con useUI().openCart() o useAddToCart(). */
export function CartDrawer() {
  const open = useUI((state) => state.cartOpen);
  const setOpen = useUI((state) => state.setCartOpen);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-ink/30 backdrop-blur-[3px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5, ease }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount aria-describedby={undefined}>
              <motion.div
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ duration: 0.7, ease }}
                className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-cream shadow-[-40px_0_90px_-50px_rgba(59,50,42,0.45)] focus:outline-none"
              >
                <CartPanel onClose={() => setOpen(false)} />
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

function CartPanel({ onClose }: { onClose: () => void }) {
  const hydrated = usePersistHydrated(useCart);
  const lines = useCartLines();
  const { freeShippingThreshold } = useCatalog();
  const summary = summarize(lines, freeShippingThreshold);
  const { removed, removeLine, undo, dismiss } = useLineRemoval();
  const hasLines = hydrated && lines.length > 0;
  const estimate = useEstimatedShipping();

  return (
    <>
      <header className="flex shrink-0 items-center justify-between px-6 pt-6 pb-5 sm:px-8 sm:pt-7">
        <div className="flex items-baseline gap-3">
          <Dialog.Title className="font-serif text-[1.85rem] leading-none text-ink">Tu bolsa</Dialog.Title>
          {hasLines && (
            <span className="eyebrow text-[0.5625rem] text-taupe tabular-nums">
              {pluralize(summary.count, "joya", "joyas")}
            </span>
          )}
        </div>
        <Dialog.Close
          aria-label="Cerrar bolsa"
          className="-mr-2 grid size-10 place-items-center rounded-full text-ink transition-colors hover:text-bronze"
        >
          <X className="size-5" strokeWidth={1.2} />
        </Dialog.Close>
      </header>

      {hasLines && (
        <div className="shrink-0 border-y border-line bg-sand/60 px-6 py-4 sm:px-8">
          <FreeShippingMeter
            progress={summary.freeShippingProgress}
            remaining={summary.freeShippingRemaining}
            qualifies={summary.qualifiesForFreeShipping}
            subtotal={summary.subtotal}
          />
        </div>
      )}

      <motion.div
        data-lenis-prevent
        initial={{ opacity: 0, x: 28 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.8, delay: 0.12, ease }}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
      >
        <RemovedNotice
          name={removed?.name ?? null}
          onUndo={undo}
          onDismiss={dismiss}
          className="px-6 pt-4 sm:px-8"
        />

        {!hydrated ? (
          <LinesSkeleton />
        ) : lines.length === 0 ? (
          <CartEmpty onNavigate={onClose} className="my-auto px-6 py-12 sm:px-8" />
        ) : (
          <>
            <ul aria-label="Joyas en tu bolsa" className="px-6 sm:px-8">
              <AnimatePresence initial={false}>
                {lines.map((line) => (
                  <motion.li
                    key={line.id}
                    layout="position"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.5, ease }}
                    className="overflow-hidden border-b border-line last:border-b-0"
                  >
                    <div className="py-6">
                      <CartLineItem line={line} onNavigate={onClose} onRemove={removeLine} />
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>

            <GiftMessage className="mx-6 border-t border-line py-5 sm:mx-8" />

            <ShippingEstimator variant="compact" className="mx-6 border-t border-line py-5 sm:mx-8" />

            <CartSuggestions
              lines={lines}
              onNavigate={onClose}
              className="mt-auto bg-sand/50 px-6 pt-7 pb-8 sm:px-8"
            />
          </>
        )}
      </motion.div>

      {hasLines && (
        <footer className="shrink-0 border-t border-line bg-cream px-6 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-8 sm:pb-7">
          {summary.savings > 0 && (
            <p className="mb-3 flex items-baseline justify-between gap-4 text-[0.8125rem] text-bronze">
              <span>Descuento {summary.savingsLabel} aplicado</span>
              <span className="tabular-nums">−{formatPrice(summary.savings)}</span>
            </p>
          )}
          <div className="flex items-baseline justify-between gap-4">
            <span className="eyebrow text-[0.625rem] text-ink">Subtotal</span>
            <span className="font-serif text-[1.6rem] leading-none text-ink tabular-nums">
              {formatPrice(summary.subtotal)}
            </span>
          </div>
          <p className="mt-2 text-[0.75rem] text-taupe">
            {estimate
              ? `Impuestos incluidos. Envío a ${estimate.destination}: ${estimate.price === 0 ? "gratis" : `desde ${formatPrice(estimate.price)}`}.`
              : "Impuestos incluidos. Envío calculado al finalizar."}
          </p>
          <ButtonLink href="/checkout" onClick={onClose} size="lg" className="mt-5 w-full">
            <Lock strokeWidth={1.3} />
            Finalizar compra
          </ButtonLink>
          <ButtonLink href="/carrito" onClick={onClose} variant="outline" className="mt-2.5 w-full">
            Ver bolsa
          </ButtonLink>
        </footer>
      )}
    </>
  );
}

function LinesSkeleton() {
  return (
    <div aria-hidden className="space-y-7 px-6 py-6 sm:px-8">
      {[0, 1].map((index) => (
        <div key={index} className="flex gap-4">
          <div className="aspect-[4/5] w-20 animate-pulse rounded-[3px] bg-sand" />
          <div className="flex-1 space-y-2.5 pt-1">
            <div className="h-2 w-16 animate-pulse rounded-full bg-sand" />
            <div className="h-3 w-40 animate-pulse rounded-full bg-sand" />
            <div className="h-2 w-24 animate-pulse rounded-full bg-sand" />
          </div>
        </div>
      ))}
    </div>
  );
}
