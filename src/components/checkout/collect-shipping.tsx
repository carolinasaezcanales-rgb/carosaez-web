"use client";

import { HandCoins, House, Store, Truck } from "lucide-react";
import type { ComponentProps } from "react";
import { CourierLogo } from "@/components/checkout/courier-logo";
import { RadioCard } from "@/components/checkout/radio-card";
import { Field, Input } from "@/components/ui/field";
import {
  BRANCH_MAX_LENGTH,
  COLLECT_COURIERS,
  collectCourierName,
  type CollectCourier,
  type CollectMode,
} from "@/lib/shipping-collect";
import { cn } from "@/lib/utils";

const errorText = (id: string, message?: string) =>
  message ? (
    <p id={id} role="alert" className="mt-3 text-[0.75rem] text-[#a2533f]">
      {message}
    </p>
  ) : null;

/** ¿Quién paga el envío? Pagado (en la tienda, con la tarifa del courier) o por pagar (al recibir). */
export function ShippingPaymentChoice({
  value,
  onChange,
}: {
  value: "pagado" | "por_pagar";
  onChange: (value: "pagado" | "por_pagar") => void;
}) {
  return (
    <fieldset className="mb-6">
      <legend className="sr-only">¿Cómo quieres pagar el envío?</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <RadioCard
          name="shippingPayment"
          value="pagado"
          checked={value !== "por_pagar"}
          onChange={() => onChange("pagado")}
          title="Envío pagado"
          description="Lo pagas ahora, junto con tu compra."
          icon={<Truck strokeWidth={1.2} />}
        />
        <RadioCard
          name="shippingPayment"
          value="por_pagar"
          checked={value === "por_pagar"}
          onChange={() => onChange("por_pagar")}
          title="Envío por pagar"
          description="Lo pagas al recibir, directamente al courier."
          icon={<HandCoins strokeWidth={1.2} />}
        />
      </div>
    </fieldset>
  );
}

/**
 * Envío por pagar: a domicilio (con la dirección del paso «Entrega») o retiro en una sucursal del courier que elija,
 * escribiendo la sucursal. Nunca muestra un monto: lo cobra el courier al recibir, según su tarifa.
 */
export function CollectShipping({
  mode,
  courier,
  address,
  branchInput,
  errors,
  onMode,
  onCourier,
  onEditAddress,
}: {
  mode: CollectMode | "";
  courier: CollectCourier | "";
  /** Dirección escrita en «Entrega», ya armada para mostrar. */
  address: { name: string; lines: string[] };
  /** Props del campo de la sucursal, enlazado al borrador (id, valor, errores…). */
  branchInput: ComponentProps<typeof Input>;
  errors: { mode?: string; courier?: string; branch?: string };
  onMode: (mode: CollectMode) => void;
  onCourier: (courier: CollectCourier) => void;
  onEditAddress: () => void;
}) {
  const courierName = courier ? collectCourierName(courier) : "";
  return (
    <div>
      <div className="mb-5 flex gap-3.5 rounded-[3px] bg-sand/70 px-5 py-4 text-[0.75rem] leading-relaxed text-taupe">
        <HandCoins className="mt-0.5 size-4 shrink-0 text-bronze" strokeWidth={1.25} />
        <p>
          El envío lo pagas al recibir, directamente al courier y según su tarifa.{" "}
          <span className="text-ink">No se suma a tu compra.</span>
        </p>
      </div>

      <fieldset aria-describedby={errors.mode ? "checkout-collectMode-error" : undefined}>
        <legend className="eyebrow mb-3 text-[0.625rem] text-taupe">¿Dónde lo recibes?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <RadioCard
            name="collectMode"
            value="domicilio"
            checked={mode === "domicilio"}
            onChange={() => onMode("domicilio")}
            invalid={Boolean(errors.mode)}
            title="A domicilio"
            description="En la dirección que escribiste."
            icon={<House strokeWidth={1.2} />}
          />
          <RadioCard
            name="collectMode"
            value="sucursal"
            checked={mode === "sucursal"}
            onChange={() => onMode("sucursal")}
            invalid={Boolean(errors.mode)}
            title="Retiro en sucursal"
            description="En la sucursal del courier que elijas."
            icon={<Store strokeWidth={1.2} />}
          />
        </div>
        {errorText("checkout-collectMode-error", errors.mode)}
      </fieldset>

      {mode === "domicilio" && (
        <div className="mt-5 rounded-[3px] border border-line bg-cream/60 px-5 py-4">
          <p className="eyebrow text-[0.5625rem] text-taupe">Lo enviamos a</p>
          <p className="mt-2 text-[0.875rem] text-ink">{address.name}</p>
          {address.lines.map((line) => (
            <p key={line} className="text-[0.8125rem] leading-relaxed text-taupe">
              {line}
            </p>
          ))}
          <button
            type="button"
            onClick={onEditAddress}
            className="mt-3 text-[0.75rem] text-ink underline decoration-gold underline-offset-4 transition-colors hover:text-bronze"
          >
            Cambiar dirección
          </button>
        </div>
      )}

      {mode === "sucursal" && (
        <div className="mt-6">
          <fieldset aria-describedby={errors.courier ? "checkout-collectCourier-error" : undefined}>
            <legend className="eyebrow mb-3 text-[0.625rem] text-taupe">Elige el courier</legend>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {COLLECT_COURIERS.map((option) => (
                <label
                  key={option.id}
                  htmlFor={`checkout-collectCourier-${option.id}`}
                  className={cn(
                    "relative grid h-[4.5rem] cursor-pointer place-items-center rounded-[3px] border bg-white/70 px-2 transition-[border-color,box-shadow,background-color] duration-500 ease-luxe sm:h-20",
                    "border-line hover:border-beige has-checked:border-ink/60 has-checked:bg-white has-checked:shadow-[0_16px_40px_-28px_rgba(59,50,42,0.55)]",
                    "has-focus-visible:outline has-focus-visible:outline-1 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold-deep",
                    errors.courier && "border-[#b5654f]/60",
                  )}
                >
                  <input
                    id={`checkout-collectCourier-${option.id}`}
                    type="radio"
                    name="collectCourier"
                    value={option.id}
                    checked={courier === option.id}
                    onChange={() => onCourier(option.id)}
                    className="peer sr-only"
                  />
                  <CourierLogo id={option.id} />
                  <span
                    aria-hidden
                    className="absolute top-2 right-2 grid size-4 scale-0 place-items-center rounded-full bg-ink text-cream transition-transform duration-500 ease-luxe peer-checked:scale-100"
                  >
                    <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M2.5 6.2 5 8.5l4.5-5" />
                    </svg>
                  </span>
                </label>
              ))}
            </div>
            {errorText("checkout-collectCourier-error", errors.courier)}
          </fieldset>

          {courier && (
            <Field
              label={`Sucursal de ${courierName} donde lo retiras`}
              htmlFor="checkout-collectBranch"
              error={errors.branch}
              hint={`Escribe el nombre o la dirección de la sucursal, tal como aparece en el sitio de ${courierName}.`}
              className="mt-6"
            >
              <Input {...branchInput} maxLength={BRANCH_MAX_LENGTH} autoComplete="off" placeholder="Nombre o dirección de la sucursal" />
            </Field>
          )}
        </div>
      )}
    </div>
  );
}
