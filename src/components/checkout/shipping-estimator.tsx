"use client";

import { ChevronDown, RefreshCw, Store, Truck, Zap } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Select } from "@/components/ui/field";
import { carrierLabel, formatEta, pickCheapestAndFastest } from "@/components/checkout/shipping-copy";
import { itemsKey, useShippingQuote, type QuoteItem } from "@/components/checkout/shipping-api";
import { usePersistHydrated } from "@/hooks/use-persist-hydrated";
import { getRegion, regions } from "@/lib/chile";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCart, useSellableItems } from "@/stores/cart";
import { useCheckout, useCheckoutHydrated } from "@/stores/checkout";
import { useShippingEstimate } from "@/stores/shipping";
import type { CarrierRate } from "@/server/types";

/** Opciones de la bolsa convertidas al formato de la API. */
function useQuoteItems(): QuoteItem[] {
  const items = useSellableItems();
  return items.map(({ slug, option, quantity }) => ({ slug, option, quantity }));
}

/** Estimación vigente para este carrito (o null si es de otra bolsa/destino). */
export function useEstimatedShipping() {
  const items = useQuoteItems();
  const estimate = useShippingEstimate((state) => state.estimate);
  return estimate && estimate.key === itemsKey(items) ? estimate : null;
}

function RateRow({ label, rate, icon }: { label: string; rate: CarrierRate; icon: React.ReactNode }) {
  const eta = formatEta(rate.etaDays);
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border border-beige text-bronze [&_svg]:size-3.5">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="eyebrow text-[0.5rem] text-taupe">{label}</p>
        <p className="mt-0.5 text-[0.8125rem] leading-snug text-ink">{rate.serviceName}</p>
        {eta && <p className="text-[0.6875rem] text-taupe">{eta}</p>}
      </div>
      <p className="shrink-0 text-[0.8125rem] text-ink tabular-nums">
        {rate.price === 0 ? (
          <span className="text-bronze">Gratis</span>
        ) : (
          formatPrice(rate.price)
        )}
      </p>
    </li>
  );
}

/**
 * «Calcula tu envío»: región + comuna → opción más económica y más rápida. Alimenta la barra de envío gratis
 * y el resumen de la bolsa. La comuna queda guardada en el checkout para no pedirla de nuevo.
 */
export function ShippingEstimator({ variant = "card", className }: { variant?: "card" | "compact"; className?: string }) {
  const id = useId();
  const cartReady = usePersistHydrated(useCart);
  const checkoutReady = useCheckoutHydrated();
  const items = useQuoteItems();
  const region = useCheckout((state) => state.draft.region);
  const comuna = useCheckout((state) => state.draft.comuna);
  const updateDraft = useCheckout((state) => state.updateDraft);
  const setEstimate = useShippingEstimate((state) => state.setEstimate);
  const setThreshold = useShippingEstimate((state) => state.setThreshold);
  const [openChoice, setOpenChoice] = useState<boolean | null>(null);

  const ready = cartReady && checkoutReady;
  const { state, retry } = useShippingQuote(ready ? region : "", ready ? comuna : "", items);
  const regionData = getRegion(region);
  const open = openChoice ?? (variant === "card" || Boolean(comuna));

  const rates = state.status === "ready" ? state.data.rates : null;
  const key = itemsKey(items);
  const threshold = state.status === "ready" ? state.data.freeShippingThreshold : null;
  const { cheapest, fastest } = rates ? pickCheapestAndFastest(rates) : { cheapest: null, fastest: null };
  const cheapestPrice = cheapest?.price ?? null;
  const cheapestFree = cheapest ? cheapest.price === 0 : false;

  useEffect(() => {
    if (threshold !== null && threshold > 0) setThreshold(threshold);
  }, [threshold, setThreshold]);

  useEffect(() => {
    if (cheapestPrice !== null && comuna) {
      setEstimate({ key, price: cheapestPrice, free: cheapestFree, destination: comuna });
    } else if (state.status !== "loading") {
      setEstimate(null);
    }
  }, [cheapestPrice, cheapestFree, comuna, key, state.status, setEstimate]);

  const body = (
    <div className={cn("grid gap-4", variant === "card" && "sm:grid-cols-2 lg:grid-cols-1")}>
      <div>
        <label htmlFor={`${id}-region`} className="eyebrow mb-2 block text-[0.5625rem] text-taupe">
          Región
        </label>
        <Select
          id={`${id}-region`}
          value={region}
          onChange={(event) => updateDraft({ region: event.target.value, comuna: "", shippingRate: null })}
          className="h-11"
          autoComplete="address-level1"
        >
          <option value="" disabled>
            Elige tu región
          </option>
          {regions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <label htmlFor={`${id}-comuna`} className="eyebrow mb-2 block text-[0.5625rem] text-taupe">
          Comuna
        </label>
        <Select
          id={`${id}-comuna`}
          value={comuna}
          disabled={!regionData}
          onChange={(event) => updateDraft({ comuna: event.target.value, shippingRate: null })}
          className="h-11"
          autoComplete="address-level2"
        >
          <option value="" disabled>
            {regionData ? "Elige tu comuna" : "Primero elige la región"}
          </option>
          {regionData?.comunas.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );

  return (
    <section aria-labelledby={`${id}-title`} className={className}>
      <button
        type="button"
        id={`${id}-title`}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => setOpenChoice(!open)}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <span className="flex items-center gap-3">
          <Truck className="size-4 text-bronze" strokeWidth={1.2} />
          <span className="eyebrow text-[0.625rem] text-ink">Calcula tu envío</span>
        </span>
        <ChevronDown
          className={cn("size-3.5 text-taupe transition-transform duration-500 ease-luxe", open && "rotate-180")}
          strokeWidth={1.25}
        />
      </button>

      <div id={`${id}-panel`} hidden={!open} className="mt-5">
        {body}

        <div aria-live="polite" className="mt-5 min-h-4">
          {state.status === "loading" && (
            <div role="status" className="space-y-3" aria-label="Calculando tu envío">
              {[0, 1].map((n) => (
                <div key={n} className="flex items-center gap-3">
                  <span className="size-8 animate-pulse rounded-full bg-sand" />
                  <span className="h-3 flex-1 animate-pulse rounded-full bg-sand" />
                  <span className="h-3 w-12 animate-pulse rounded-full bg-sand" />
                </div>
              ))}
            </div>
          )}

          {state.status === "error" && (
            <div role="alert" className="text-[0.75rem] leading-relaxed text-taupe">
              <p>No pudimos calcular el envío ahora. Lo confirmamos al finalizar tu compra.</p>
              <button
                type="button"
                onClick={retry}
                className="mt-2 inline-flex items-center gap-1.5 text-ink underline decoration-beige underline-offset-4"
              >
                <RefreshCw className="size-3" strokeWidth={1.3} />
                Reintentar
              </button>
            </div>
          )}

          {cheapest && (
            <ul className="space-y-4">
              <RateRow
                label={fastest ? "Más económica" : "Tu envío"}
                rate={cheapest}
                icon={<Truck strokeWidth={1.2} />}
              />
              {fastest && <RateRow label="Más rápida" rate={fastest} icon={<Zap strokeWidth={1.2} />} />}
              <li className="flex items-center gap-3 text-[0.6875rem] text-taupe">
                <Store className="size-3.5 shrink-0 text-bronze" strokeWidth={1.2} />
                También puedes retirar sin costo en Providencia.
              </li>
            </ul>
          )}

          {state.status === "ready" && !cheapest && (
            <p className="text-[0.75rem] text-taupe">
              Para {comuna} coordinamos el envío contigo: escríbenos por WhatsApp desde el pie de página.
            </p>
          )}

          {state.status === "ready" && cheapest && (
            <p className="mt-4 text-[0.6875rem] leading-relaxed text-taupe">
              Con {carrierLabel("chilexpress")} o {carrierLabel("bluex")}. El valor final lo confirmas al elegir tu
              envío en el checkout.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
