"use client";

import { ArrowLeft, Gift, Lock, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { CartEmpty } from "@/components/cart/cart-empty";
import { useCatalog, useOfferedPayments } from "@/components/catalog-provider";
import { CartLineItem } from "@/components/cart/cart-line-item";
import { FreeShippingMeter } from "@/components/cart/free-shipping-meter";
import { GiftMessage } from "@/components/cart/gift-message";
import { RemovedNotice } from "@/components/cart/removed-notice";
import { useLineRemoval } from "@/components/cart/use-line-removal";
import { ShippingEstimator, useEstimatedShipping } from "@/components/checkout/shipping-estimator";
import { ProductCard } from "@/components/product/product-card";
import { ButtonLink } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/section-heading";
import { usePersistHydrated } from "@/hooks/use-persist-hydrated";
import { bestsellers, relatedProducts, type Product } from "@/lib/catalog";
import { formatPrice, installment, pluralize } from "@/lib/format";
import { commerce } from "@/lib/site";
import { cn } from "@/lib/utils";
import { summarize, useCart, useCartLines, type CartLine } from "@/stores/cart";

const ease = [0.22, 1, 0.36, 1] as const;

const assurances = [
  { icon: Truck, text: `Envío gratis sobre ${formatPrice(commerce.freeShippingThreshold)}` },
  { icon: Gift, text: "Caja de regalo en cada pedido" },
  { icon: RotateCcw, text: `Cambios en ${commerce.returnDays} días (aros, solo por falla)` },
  { icon: ShieldCheck, text: "Pago 100% seguro" },
];

/** Sugerencias para la página: relacionadas con las joyas de la bolsa, sin repetir. */
function pageSuggestions(catalog: readonly Product[], lines: CartLine[], limit = 4): Product[] {
  const inBag = new Set(lines.map((line) => line.slug));
  const picks = new Map<string, Product>();
  for (const line of lines.slice(0, 3)) {
    for (const product of relatedProducts(catalog, line.slug, 8)) {
      if (!inBag.has(product.slug)) picks.set(product.slug, product);
    }
  }
  const pool = picks.size > 0 ? [...picks.values()] : bestsellers(catalog);
  return pool.filter((product) => !inBag.has(product.slug)).slice(0, limit);
}

/** Contenido de /carrito: líneas, resumen y sugerencias. */
export function CartPageView() {
  const hydrated = usePersistHydrated(useCart);
  const lines = useCartLines();
  const { products: catalog, freeShippingThreshold } = useCatalog();
  const summary = summarize(lines, freeShippingThreshold);
  const { removed, removeLine, undo, dismiss } = useLineRemoval();

  if (!hydrated) return <PageSkeleton />;

  if (lines.length === 0) {
    return (
      <>
        <RemovedNotice
          name={removed?.name ?? null}
          onUndo={undo}
          onDismiss={dismiss}
          className="mx-auto mt-10 max-w-md"
        />
        <CartEmpty
          size="page"
          headingLevel="h2"
          title="Aún no hay joyas en tu bolsa"
          className="py-16 md:py-24"
        />
        <Suggestions
          products={bestsellers(catalog).slice(0, 4)}
          eyebrow="Favoritas de la casa"
          title="Las más queridas"
        />
      </>
    );
  }

  const suggestions = pageSuggestions(catalog, lines);

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 md:mt-8">
        <p className="text-[0.875rem] text-taupe">
          {pluralize(summary.count, "joya", "joyas")} esperando por ti
        </p>
        <Link
          href="/joyas"
          className="group eyebrow inline-flex items-center gap-2 text-[0.5625rem] text-taupe transition-colors hover:text-ink"
        >
          <ArrowLeft
            className="size-3.5 transition-transform duration-500 ease-luxe group-hover:-translate-x-0.5"
            strokeWidth={1.25}
          />
          Seguir comprando
        </Link>
      </div>

      <div className="mt-10 grid gap-14 lg:mt-12 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-16 xl:gap-24">
        <section aria-labelledby="bolsa-lineas">
          <h2 id="bolsa-lineas" className="sr-only">
            Joyas en tu bolsa
          </h2>
          <div
            aria-hidden
            className="eyebrow hidden border-b border-line pb-4 text-[0.5625rem] text-taupe sm:grid sm:grid-cols-[8rem_minmax(0,1fr)_auto_7.5rem] sm:gap-x-8"
          >
            <span className="col-span-2">Joya</span>
            <span className="w-[6.75rem]">Cantidad</span>
            <span className="text-right">Total</span>
          </div>

          <RemovedNotice name={removed?.name ?? null} onUndo={undo} onDismiss={dismiss} className="pt-5" />

          <ul>
            <AnimatePresence initial={false}>
              {lines.map((line) => (
                <motion.li
                  key={line.id}
                  layout="position"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.55, ease }}
                  className="overflow-hidden border-b border-line"
                >
                  <div className="py-7 sm:py-8">
                    <CartLineItem line={line} variant="page" onRemove={removeLine} />
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>

          <GiftMessage tone="card" className="mt-8 sm:max-w-lg" />
        </section>

        <OrderSummaryCard summary={summary} />
      </div>

      {suggestions.length > 0 && (
        <Suggestions products={suggestions} eyebrow="Completa tu look" title="Combínalo con" />
      )}
    </>
  );
}

function OrderSummaryCard({ summary }: { summary: ReturnType<typeof summarize> }) {
  const estimate = useEstimatedShipping();
  const offeredPayments = useOfferedPayments();
  const total = summary.subtotal + (estimate?.price ?? 0);
  return (
    <aside aria-labelledby="bolsa-resumen" className="lg:sticky lg:top-28 lg:self-start">
      <div className="rounded-[3px] border border-line bg-sand/55 px-6 py-8 sm:px-9 sm:py-10">
        <h2 id="bolsa-resumen" className="font-serif text-[1.65rem] leading-tight text-ink">
          Resumen
        </h2>

        <FreeShippingMeter
          className="mt-6"
          progress={summary.freeShippingProgress}
          remaining={summary.freeShippingRemaining}
          qualifies={summary.qualifiesForFreeShipping}
          subtotal={summary.subtotal}
        />

        <ShippingEstimator className="mt-7 border-t border-line pt-6" />

        <dl className="mt-8 space-y-3.5 border-t border-line pt-6 text-[0.875rem]">
          {summary.savings > 0 && (
            <>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-taupe">Precio normal</dt>
                <dd className="text-taupe tabular-nums line-through">{formatPrice(summary.subtotal + summary.savings)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-bronze">Descuento {summary.savingsLabel}</dt>
                <dd className="text-bronze tabular-nums">−{formatPrice(summary.savings)}</dd>
              </div>
            </>
          )}
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-taupe">Subtotal</dt>
            <dd className="text-ink tabular-nums">{formatPrice(summary.subtotal)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-taupe">Envío{estimate && <span className="text-taupe/75"> · {estimate.destination}</span>}</dt>
            <dd
              className={cn(
                "text-right tabular-nums",
                (estimate ? estimate.price === 0 : summary.qualifiesForFreeShipping) ? "text-bronze" : estimate ? "text-ink" : "text-taupe",
              )}
            >
              {estimate
                ? estimate.price === 0
                  ? "Gratis"
                  : formatPrice(estimate.price)
                : summary.qualifiesForFreeShipping
                  ? "Gratis"
                  : "Se calcula al finalizar"}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex items-baseline justify-between gap-4 border-t border-line pt-6">
          <span className="eyebrow text-[0.625rem] text-ink">Total estimado</span>
          <span className="font-serif text-[2rem] leading-none text-ink tabular-nums">
            {formatPrice(total)}
          </span>
        </div>
        {commerce.interestFreeInstallments && (
          <p className="mt-2 text-right text-[0.75rem] text-taupe">
            o {commerce.installments} cuotas sin interés de{" "}
            <span className="text-ink tabular-nums">
              {formatPrice(installment(total, commerce.installments))}
            </span>
          </p>
        )}

        <ButtonLink href="/checkout" size="lg" className="mt-8 w-full">
          <Lock strokeWidth={1.3} />
          Finalizar compra
        </ButtonLink>
        <p className="mt-4 text-center text-[0.75rem] leading-relaxed text-taupe">
          {summary.savings > 0
            ? `Tu descuento ${summary.savingsLabel} ya está aplicado: no necesitas ningún código.`
            : "¿Tienes un código de descuento? Lo agregas en el siguiente paso."}
        </p>

        <ul className="mt-8 grid gap-3.5 border-t border-line pt-7">
          {assurances.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3.5 text-[0.75rem] text-ink/85">
              <span className="grid size-8 shrink-0 place-items-center rounded-full border border-beige text-bronze">
                <Icon className="size-3.5" strokeWidth={1.2} />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>
      {offeredPayments.length > 0 && (
        <p className="eyebrow mt-5 text-center text-[0.5rem] text-taupe">
          {offeredPayments.map((method) => method.name).join(" · ")}
        </p>
      )}
    </aside>
  );
}

function Suggestions({ products, eyebrow, title }: { products: Product[]; eyebrow: string; title: string }) {
  return (
    <section aria-label={title} className="mt-24 border-t border-line pt-20 md:mt-32 md:pt-24">
      <SectionHeading eyebrow={eyebrow} title={title} align="left" />
      <div className="mt-12 grid grid-cols-2 gap-x-4 gap-y-12 md:grid-cols-4 md:gap-x-6">
        {products.map((product) => (
          <ProductCard
            key={product.slug}
            product={product}
            sizes="(min-width: 1280px) 22vw, (min-width: 768px) 25vw, 50vw"
          />
        ))}
      </div>
    </section>
  );
}

function PageSkeleton() {
  return (
    <div aria-hidden className="mt-10 grid gap-14 lg:mt-14 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-16 xl:gap-24">
      <div className="space-y-8 border-t border-line pt-8">
        {[0, 1].map((index) => (
          <div key={index} className="flex gap-6">
            <div className="aspect-[4/5] w-24 animate-pulse rounded-[3px] bg-sand sm:w-32" />
            <div className="flex-1 space-y-3 pt-2">
              <div className="h-2 w-20 animate-pulse rounded-full bg-sand" />
              <div className="h-4 w-48 animate-pulse rounded-full bg-sand" />
              <div className="h-2 w-28 animate-pulse rounded-full bg-sand" />
            </div>
          </div>
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-[3px] bg-sand/60" />
    </div>
  );
}
