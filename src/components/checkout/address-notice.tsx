"use client";

import { ArrowRight, BadgeCheck, MapPin, MapPinOff } from "lucide-react";
import type { AddressCheckResponse, AddressSuggestion } from "@/components/checkout/address-check";

type NotFound = Extract<AddressCheckResponse, { status: "not_found" }>;

/** Línea bajo el campo cuando la dirección ya se revisó. */
export function AddressStatus({ status }: { status: "verified" | "confirmed" | "checking" }) {
  if (status === "checking") {
    return (
      <p role="status" className="mt-2 flex items-center gap-2 text-[0.75rem] text-taupe">
        <span aria-hidden className="size-3 animate-spin rounded-full border border-taupe/30 border-t-bronze" />
        Buscando tu dirección en el mapa…
      </p>
    );
  }
  if (status === "verified") {
    return (
      <p role="status" className="mt-2 flex items-center gap-1.5 text-[0.75rem] text-[#4f7a56]">
        <BadgeCheck className="size-3.5 shrink-0" strokeWidth={1.5} />
        Dirección verificada
      </p>
    );
  }
  return (
    <p role="status" className="mt-2 flex items-center gap-1.5 text-[0.75rem] text-taupe">
      <MapPin className="size-3.5 shrink-0 text-bronze" strokeWidth={1.3} />
      Usaremos tu dirección tal como la escribiste.
    </p>
  );
}

const copy = (result: NotFound, address: string, comuna: string) => {
  if (result.reason === "no_number") {
    return {
      title: "¿Tu dirección tiene número?",
      body: "Escribe la calle seguida del número, por ejemplo «Av. Providencia 1234». Si no tiene número, puedes continuar así.",
    };
  }
  const pick = result.suggestions.length > 0 ? (result.suggestions.length === 1 ? " ¿Quisiste decir esta?" : " ¿Quisiste decir alguna de estas?") : "";
  if (result.reason === "number") {
    return {
      title: "Encontramos la calle, pero no ese número",
      body: `Revisa el número de «${address}». Así la buscará el transportista para llegar a tu puerta.${pick}`,
    };
  }
  return {
    title: `No encontramos esta dirección en ${comuna}`,
    body: `Revisa que la calle y el número de «${address}» estén bien escritos, y que la comuna sea la correcta.${pick}`,
  };
};

/**
 * Aviso cuando el mapa del transportista no encuentra la dirección: propone direcciones parecidas que sí existen y
 * deja seguir con la escrita (edificios nuevos, parcelas y sectores rurales no siempre están en el mapa).
 */
export function AddressNotice({
  id,
  result,
  address,
  comuna,
  confirmLabel,
  onPick,
  onConfirm,
}: {
  id: string;
  result: NotFound;
  address: string;
  comuna: string;
  confirmLabel: string;
  onPick: (suggestion: AddressSuggestion) => void;
  onConfirm: () => void;
}) {
  const { title, body } = copy(result, address.trim(), comuna);
  return (
    <div id={id} role="alert" tabIndex={-1} className="rounded-[3px] border border-gold/50 bg-ivory px-4 py-4 outline-none sm:px-5">
      <div className="flex gap-3.5">
        <MapPinOff className="mt-0.5 size-4 shrink-0 text-bronze" strokeWidth={1.3} />
        <div className="min-w-0 flex-1">
          <p className="text-[0.875rem] font-medium text-ink">{title}</p>
          <p className="mt-1 text-[0.75rem] leading-relaxed text-taupe">{body}</p>
        </div>
      </div>
      {result.suggestions.length > 0 && (
        <ul className="mt-3.5 grid gap-2">
          {result.suggestions.map((suggestion) => (
            <li key={suggestion.address}>
              <button
                type="button"
                onClick={() => onPick(suggestion)}
                className="group flex w-full items-center gap-3 rounded-[2px] border border-line bg-cream/60 px-3.5 py-3 text-left transition-colors duration-300 hover:border-ink/50 hover:bg-cream"
              >
                <MapPin className="size-4 shrink-0 text-bronze" strokeWidth={1.3} />
                <span className="min-w-0 flex-1 text-[0.8125rem] text-ink">
                  {suggestion.address}
                  <span className="block text-[0.6875rem] text-taupe">{comuna}</span>
                </span>
                <span className="eyebrow flex shrink-0 items-center gap-1.5 text-[0.5625rem] text-bronze">
                  Usar esta
                  <ArrowRight className="size-3 transition-transform duration-300 group-hover:translate-x-0.5" strokeWidth={1.4} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={onConfirm}
        className="mt-3.5 text-[0.75rem] text-ink underline decoration-gold underline-offset-4 transition-colors hover:text-bronze"
      >
        {confirmLabel}
      </button>
    </div>
  );
}
