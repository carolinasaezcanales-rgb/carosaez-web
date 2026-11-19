"use client";

import { MapPin, Package, RefreshCw, Store, Timer, Truck } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { RadioCard } from "@/components/checkout/radio-card";
import { carrierLabel, rateDescription, rateKey } from "@/components/checkout/shipping-copy";
import { useShippingQuote, type QuoteItem } from "@/components/checkout/shipping-api";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { commerce } from "@/lib/site";
import type { CarrierRate } from "@/server/types";

type Props = {
  region: string;
  comuna: string;
  items: readonly QuoteItem[];
  /** Tarifa elegida (viaja firmada al servidor). */
  rate: CarrierRate | null;
  /** `true` si el cliente eligió el envío estándar de respaldo (solo cuando la cotización en línea falla). */
  legacySelected: boolean;
  onSelectRate: (rate: CarrierRate | null) => void;
  onSelectLegacy: () => void;
  error?: string;
  errorId?: string;
};

function iconFor(rate: CarrierRate): ReactNode {
  if (rate.tier === "pickup") return <Store strokeWidth={1.2} />;
  if (rate.tier === "express") return <Timer strokeWidth={1.2} />;
  return rate.carrier === "bluex" ? <Package strokeWidth={1.2} /> : <Truck strokeWidth={1.2} />;
}

function Price({ rate }: { rate: CarrierRate }) {
  if (rate.price > 0) return <>{formatPrice(rate.price)}</>;
  return (
    <span className="text-bronze">
      Gratis
      {rate.basePrice ? <s className="ml-2 text-[0.75rem] text-taupe/70">{formatPrice(rate.basePrice)}</s> : null}
    </span>
  );
}

/**
 * Opciones de envío del checkout: Chilexpress, Blue Express y retiro, cotizadas en el servidor
 * al elegir región y comuna. Las tarifas llevan un token firmado que el servidor verifica al pagar.
 */
export function ShippingOptions({
  region,
  comuna,
  items,
  rate,
  legacySelected,
  onSelectRate,
  onSelectLegacy,
  error,
  errorId,
}: Props) {
  const { state, retry } = useShippingQuote(region, comuna, items);

  // Mantiene la selección vigente: refresca precio y token, elige la opción estándar más barata por defecto
  // y limpia la tarifa si cambió el destino.
  useEffect(() => {
    if (state.status === "idle" && rate) {
      onSelectRate(null);
      return;
    }
    if (state.status !== "ready") return;
    const rates = state.data.rates;
    const current = rate ? rates.find((candidate) => rateKey(candidate) === rateKey(rate)) : undefined;
    if (current) {
      if (current.token !== rate?.token || current.price !== rate?.price) onSelectRate(current);
      return;
    }
    const next = rates.find((candidate) => candidate.tier === "standard") ?? rates[0] ?? null;
    if (next || rate) onSelectRate(next);
  }, [state, rate, onSelectRate]);

  // Si el servidor rechazó la tarifa (venció o cambió el carrito), vuelve a cotizar.
  useEffect(() => {
    if (error) retry();
  }, [error, retry]);

  const legacy = commerce.shippingMethods.find((method) => method.id === "estandar");

  return (
    <fieldset aria-describedby={error && errorId ? errorId : undefined} aria-busy={state.status === "loading"}>
      <legend className="sr-only">Método de envío</legend>

      {state.status === "idle" && (
        <div className="flex gap-3.5 rounded-[3px] bg-sand/70 px-5 py-4 text-[0.8125rem] leading-relaxed text-taupe">
          <MapPin className="mt-0.5 size-4 shrink-0 text-bronze" strokeWidth={1.25} />
          <p>Elige tu región y comuna en el paso anterior y te mostramos las opciones de envío con sus precios y plazos.</p>
        </div>
      )}

      {state.status === "loading" && (
        <div role="status" className="grid gap-3">
          <span className="sr-only">Cotizando las opciones de envío…</span>
          {[0, 1, 2].map((index) => (
            <div key={index} aria-hidden className="flex items-center gap-4 rounded-[3px] border border-line bg-ivory/60 px-5 py-4">
              <span className="size-[1.125rem] shrink-0 animate-pulse rounded-full bg-sand" />
              <span className="hidden size-10 shrink-0 animate-pulse rounded-full bg-sand sm:block" />
              <span className="min-w-0 flex-1 space-y-2">
                <span className="block h-3 w-40 animate-pulse rounded-full bg-sand" />
                <span className="block h-2.5 w-28 animate-pulse rounded-full bg-sand/80" />
              </span>
              <span className="h-3 w-14 animate-pulse rounded-full bg-sand" />
            </div>
          ))}
        </div>
      )}

      {state.status === "error" && (
        <div className="grid gap-3">
          <div role="alert" className="rounded-[3px] border border-gold/40 bg-ivory/70 px-5 py-4">
            <p className="text-[0.8125rem] text-ink">No pudimos cotizar el envío en este momento.</p>
            <p className="mt-1 text-[0.75rem] leading-relaxed text-taupe">
              {state.message} Puedes volver a intentarlo o seguir con nuestro envío estándar a todo Chile.
            </p>
            <Button variant="outline" size="sm" onClick={retry} className="mt-4">
              <RefreshCw strokeWidth={1.3} />
              Reintentar
            </Button>
          </div>
          {legacy && (
            <RadioCard
              name="shipping"
              value="estandar"
              checked={legacySelected}
              onChange={onSelectLegacy}
              invalid={Boolean(error) && legacySelected}
              title={legacy.name}
              description={legacy.description}
              icon={<Truck strokeWidth={1.2} />}
              aside={formatPrice(legacy.price)}
            />
          )}
        </div>
      )}

      {state.status === "ready" && (
        <>
          <div className="grid gap-3">
            {state.data.rates.map((option) => (
              <RadioCard
                key={rateKey(option)}
                name="shipping"
                value={rateKey(option)}
                checked={rate !== null && rateKey(rate) === rateKey(option)}
                onChange={() => onSelectRate(option)}
                invalid={Boolean(error) && rate !== null && rateKey(rate) === rateKey(option)}
                title={option.serviceName}
                description={rateDescription(option)}
                hint={
                  option.price === 0 && option.carrier !== "retiro" && option.basePrice
                    ? `Envío gratis por tu compra sobre ${formatPrice(state.data.freeShippingThreshold)}`
                    : undefined
                }
                icon={iconFor(option)}
                aside={<Price rate={option} />}
              />
            ))}
          </div>
          {state.data.rates.length === 0 && (
            <p role="status" className="rounded-[3px] bg-sand/70 px-5 py-4 text-[0.8125rem] text-taupe">
              Por ahora no tenemos opciones de envío para esta comuna. Escríbenos por WhatsApp y lo resolvemos juntas.
            </p>
          )}
          <p aria-live="polite" className="sr-only">
            {state.data.rates.length} opciones de envío disponibles para {comuna}.
          </p>
          {state.data.mode !== "live" && state.data.rates.length > 0 && (
            <p className="mt-3 text-[0.6875rem] leading-relaxed text-taupe">
              Precios según tu zona de despacho. {carrierLabel("chilexpress")} y {carrierLabel("bluex")} entregan con
              seguimiento.
            </p>
          )}
        </>
      )}
    </fieldset>
  );
}
