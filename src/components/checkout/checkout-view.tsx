"use client";

import { ChevronDown, ShoppingBag } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { OrderSummary, RollingPrice } from "@/components/checkout/order-summary";
import { quoteOrder } from "@/components/checkout/pricing";
import { useCatalog } from "@/components/catalog-provider";
import type { FieldErrors } from "@/components/checkout/schema";
import { ButtonLink } from "@/components/ui/button";
import { usePersistHydrated } from "@/hooks/use-persist-hydrated";
import { TrackOnMount } from "@/components/analytics/track-on-mount";
import { pluralize } from "@/lib/format";
import { useCart } from "@/stores/cart";
import { useCheckout, useCheckoutHydrated } from "@/stores/checkout";

const ease = [0.22, 1, 0.36, 1] as const;

export function CheckoutView() {
  const cartHydrated = usePersistHydrated(useCart);
  const checkoutHydrated = useCheckoutHydrated();
  const { products, campaign } = useCatalog();
  const items = useCart((state) => state.items);
  const draft = useCheckout((state) => state.draft);
  const lastOrderNumber = useCheckout((state) => state.lastOrderNumber);
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const [redirecting, setRedirecting] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);

  if (!cartHydrated || !checkoutHydrated) return <CheckoutSkeleton />;
  // Tras confirmar, la bolsa se vacía antes de navegar: la vista sigue montada bajo la pantalla de pago.
  if (items.length === 0 && !redirecting) return <EmptyCheckout lastOrderNumber={lastOrderNumber ?? undefined} />;

  const quote = quoteOrder({
    campaign,
    products,
    items,
    discountCode: draft.discountCode,
    discountInfo: draft.discountInfo,
    shippingId: draft.shipping,
    shippingRate: draft.shippingRate,
    regionId: draft.region,
  });

  return (
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <TrackOnMount event="begin_checkout" items={quote.lines.map((line) => ({ slug: line.slug, name: line.name, price: line.unitPrice, quantity: line.quantity, option: line.optionName }))} />
      {/* Resumen móvil plegable */}
      <div className="border-b border-line bg-sand/60 lg:hidden">
        <button
          type="button"
          aria-expanded={summaryOpen}
          aria-controls="resumen-movil"
          onClick={() => setSummaryOpen((open) => !open)}
          className="container-luxe flex h-16 w-full items-center justify-between gap-4 text-left"
        >
          <span className="flex items-center gap-2.5 text-[0.8125rem] text-ink">
            <ShoppingBag className="size-4 text-bronze" strokeWidth={1.25} />
            {summaryOpen ? "Ocultar resumen" : "Ver resumen del pedido"}
            <ChevronDown
              className={`size-3.5 text-taupe transition-transform duration-500 ease-luxe ${summaryOpen ? "rotate-180" : ""}`}
              strokeWidth={1.25}
            />
          </span>
          <RollingPrice value={quote.total} className="font-serif text-[1.2rem] text-ink" />
        </button>
        <AnimatePresence initial={false}>
          {summaryOpen && (
            <motion.div
              id="resumen-movil"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.55, ease }}
              className="overflow-hidden"
            >
              <OrderSummary quote={quote} discountError={serverErrors.discountCode} className="container-luxe pt-2 pb-9" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Formulario */}
      <div className="px-[clamp(1.25rem,4vw,3.5rem)] pt-10 pb-16 md:pt-14 lg:pr-[clamp(2.5rem,5vw,6rem)] lg:pb-24">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, ease }}
          className="mx-auto w-full max-w-[38rem] lg:mr-0"
        >
          <p className="eyebrow text-[0.5625rem] text-taupe">
            {pluralize(quote.count, "joya", "joyas")} · Paso final
          </p>
          <h1 className="mt-4 font-serif text-display-md text-ink">
            Finalizar <em className="text-bronze">compra</em>
          </h1>
          <p className="mt-3 max-w-md text-[0.875rem] text-taupe">
            Estás a un paso de tus nuevas joyas. Llegan en su caja firma, listas para regalar (o regalarte).
          </p>
          <div className="mt-12">
            <CheckoutForm
              quote={quote}
              serverErrors={serverErrors}
              onServerErrors={setServerErrors}
              onRedirect={() => setRedirecting(true)}
            />
          </div>
        </motion.div>
      </div>

      {/* Resumen escritorio */}
      <aside aria-label="Resumen del pedido" className="hidden border-l border-line bg-sand/55 lg:block">
        <motion.div
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.9, delay: 0.1, ease }}
          className="sticky top-0 max-w-[30rem] px-[clamp(2.5rem,4.5vw,5rem)] pt-14 pb-16"
        >
          <div className="mb-8 flex items-baseline justify-between">
            <h2 className="font-serif text-[1.6rem] text-ink">Tu pedido</h2>
            <Link href="/carrito" className="eyebrow text-[0.5625rem] text-taupe link-underline hover:text-ink">
              Editar bolsa
            </Link>
          </div>
          <OrderSummary quote={quote} discountError={serverErrors.discountCode} />
        </motion.div>
      </aside>
    </div>
  );
}

function EmptyCheckout({ lastOrderNumber }: { lastOrderNumber?: string }) {
  return (
    <div className="container-luxe flex flex-1 flex-col items-center justify-center py-24 text-center">
      <span className="grid size-20 place-items-center rounded-full border border-line">
        <Sparkle className="size-5 animate-twinkle text-gold" />
      </span>
      <h1 className="mt-8 font-serif text-display-sm text-ink">Tu bolsa está vacía</h1>
      <p className="mt-3 max-w-sm text-[0.9rem] text-taupe">
        Para finalizar una compra, primero elige las joyas que quieres llevar contigo.
      </p>
      <ButtonLink href="/joyas" className="mt-9">
        Descubrir joyas
      </ButtonLink>
      {lastOrderNumber && (
        <Link
          href={`/checkout/confirmacion?pedido=${lastOrderNumber}`}
          className="eyebrow mt-6 text-[0.5625rem] text-taupe link-underline hover:text-ink"
        >
          Ver tu último pedido · {lastOrderNumber}
        </Link>
      )}
    </div>
  );
}

function CheckoutSkeleton() {
  return (
    <div aria-hidden className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="px-[clamp(1.25rem,4vw,3.5rem)] pt-14">
        <div className="mx-auto max-w-[38rem] space-y-5 lg:mr-0">
          <div className="h-2 w-28 animate-pulse rounded-full bg-sand" />
          <div className="h-10 w-72 animate-pulse rounded-full bg-sand" />
          <div className="mt-12 h-12 animate-pulse rounded-[2px] bg-sand/70" />
          <div className="h-12 animate-pulse rounded-[2px] bg-sand/70" />
        </div>
      </div>
      <div className="hidden border-l border-line bg-sand/55 lg:block" />
    </div>
  );
}
