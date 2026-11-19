"use client";

import { CreditCard, Landmark, Lock, ShieldCheck, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { GiftMessage } from "@/components/cart/gift-message";
import { AccountStep, SavedAddressPicker } from "@/components/checkout/account-step";
import { CheckoutSection } from "@/components/checkout/checkout-section";
import { enabledPaymentMethods, getPaymentMethod, isPaymentEnabled, type OrderQuote } from "@/components/checkout/pricing";
import { ProcessingOverlay } from "@/components/checkout/processing-overlay";
import { RadioCard } from "@/components/checkout/radio-card";
import { ShippingOptions } from "@/components/checkout/shipping-options";
import { goToPayment } from "@/components/checkout/webpay-redirect";
import {
  fieldOrder,
  validateCheckout,
  type CheckoutField,
  type CheckoutInput,
  type FieldErrors,
} from "@/components/checkout/schema";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { placeOrder } from "@/lib/actions/checkout";
import { formatMobile, formatRut, getRegion, isValidMobile, isValidRut, regions } from "@/lib/chile";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCart } from "@/stores/cart";
import { useCheckout, type CheckoutDraft } from "@/stores/checkout";

const paymentIcons: Record<string, ReactNode> = {
  webpay: <CreditCard strokeWidth={1.2} />,
  mercadopago: <Wallet strokeWidth={1.2} />,
  transferencia: <Landmark strokeWidth={1.2} />,
};

const fieldId = (field: CheckoutField) => `checkout-${field}`;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function focusField(field: CheckoutField | undefined) {
  if (!field) return;
  const element =
    document.getElementById(fieldId(field)) ??
    document.querySelector<HTMLInputElement>(`input[name="${field}"]:checked:not(:disabled)`) ??
    document.querySelector<HTMLInputElement>(`input[name="${field}"]:not(:disabled)`);
  if (!element) return;
  element.focus({ preventScroll: true });
  element.scrollIntoView({ behavior: "smooth", block: "center" });
}

export function CheckoutForm({
  quote,
  serverErrors,
  onServerErrors,
  onRedirect,
}: {
  quote: OrderQuote;
  serverErrors: FieldErrors;
  onServerErrors: (errors: FieldErrors) => void;
  onRedirect: () => void;
}) {
  const router = useRouter();
  const draft = useCheckout((state) => state.draft);
  const updateDraft = useCheckout((state) => state.updateDraft);
  const setLastOrder = useCheckout((state) => state.setLastOrder);
  const items = useCart((state) => state.items);
  const giftMessage = useCart((state) => state.giftMessage);

  const [touched, setTouched] = useState<Partial<Record<CheckoutField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [pending, startTransition] = useTransition();

  // El envío viaja como tarifa firmada por el servidor (verifyRate); el id fijo es solo el respaldo.
  const { shippingRate, ...draftFields } = draft;
  const payload: CheckoutInput = {
    ...draftFields,
    shipping: (shippingRate ?? draftFields.shipping) as CheckoutInput["shipping"],
    giftMessage,
    items: items.map(({ slug, option, quantity }) => ({ slug, option, quantity })),
  };
  const validation = validateCheckout(payload);

  const errorFor = (field: CheckoutField) => {
    if (serverErrors[field]) return serverErrors[field];
    const value = payload[field];
    const filled = typeof value === "string" ? value.trim() !== "" : true;
    return submitted || (touched[field] && filled) ? validation.errors[field] : undefined;
  };

  const set = (patch: Partial<CheckoutDraft>) => {
    updateDraft(patch);
    const keys = Object.keys(patch) as CheckoutField[];
    if (keys.some((key) => serverErrors[key])) {
      const next = { ...serverErrors };
      for (const key of keys) delete next[key];
      onServerErrors(next);
    }
  };

  const touch = (field: CheckoutField) => setTouched((current) => ({ ...current, [field]: true }));

  /** Props comunes para inputs de texto enlazados al borrador. */
  const bind = (field: Exclude<keyof CheckoutDraft, "newsletter" | "shipping" | "shippingRate" | "payment" | "discountInfo">) => {
    const error = errorFor(field);
    return {
      id: fieldId(field),
      name: field,
      value: draft[field],
      onChange: (event: { target: { value: string } }) => set({ [field]: event.target.value }),
      onBlur: () => touch(field),
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? `${fieldId(field)}-error` : undefined,
    };
  };

  const region = getRegion(draft.region);
  const payment = getPaymentMethod(draft.payment);
  const isTransfer = draft.payment === "transferencia";
  const paymentEnabled = isPaymentEnabled(draft.payment);

  // Un borrador antiguo puede traer un medio de pago hoy oculto (Mercado Pago).
  useEffect(() => {
    if (!isPaymentEnabled(useCheckout.getState().draft.payment)) updateDraft({ payment: "webpay" });
  }, [updateDraft]);

  const complete = {
    contact: emailPattern.test(draft.email.trim()) && isValidMobile(draft.phone),
    delivery:
      Boolean(draft.firstName.trim() && draft.lastName.trim() && region && draft.comuna && draft.address.trim()) &&
      (draft.rut.trim() === "" || isValidRut(draft.rut)),
    shipping: Boolean(quote.shipping?.available),
    payment: Boolean(payment) && paymentEnabled,
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    setFormMessage(null);
    if (!validation.data) {
      const count = Object.keys(validation.errors).length;
      setFormMessage(
        validation.errors.items ??
          `Revisa ${count === 1 ? "el campo marcado" : `los ${count} campos marcados`} para continuar.`,
      );
      focusField(fieldOrder.find((field) => validation.errors[field]));
      return;
    }

    startTransition(async () => {
      const result = await placeOrder(payload);
      if (result.ok) {
        // La bolsa NO se vacía aquí: si el pago falla o se anula, la clienta la conserva.
        // Se vacía al llegar a la confirmación de un pedido pagado.
        setRedirecting(true);
        onRedirect();
        setLastOrder(result.orderNumber);
        goToPayment(result.redirect, router.push);
        return;
      }
      onServerErrors(result.errors);
      setFormMessage(result.message);
      focusField(fieldOrder.find((field) => result.errors[field]));
    });
  };

  return (
    <>
      <form onSubmit={handleSubmit} noValidate aria-label="Datos de compra">
        <CheckoutSection id="contacto" step={1} title="Contacto" complete={complete.contact}
          description="Te enviaremos la confirmación y el seguimiento de tu pedido.">
          <AccountStep />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Correo electrónico" htmlFor={fieldId("email")} error={errorFor("email")} className="sm:col-span-2">
              <Input {...bind("email")} type="email" autoComplete="email" inputMode="email" placeholder="tu@correo.cl" />
            </Field>
            <Field label="Celular" htmlFor={fieldId("phone")} error={errorFor("phone")} hint="Para coordinar la entrega." className="sm:col-span-2">
              <div className="relative">
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 left-4 flex items-center gap-3 text-[0.875rem] text-taupe"
                >
                  +56 9<span className="h-4 w-px bg-line" />
                </span>
                <Input
                  {...bind("phone")}
                  onChange={(event) => set({ phone: formatMobile(event.target.value) })}
                  type="tel"
                  autoComplete="tel"
                  inputMode="numeric"
                  placeholder="1234 5678"
                  aria-label="Celular, 8 dígitos después de +56 9"
                  className="pl-[4.6rem] tabular-nums"
                />
              </div>
            </Field>
          </div>
          <label className="mt-5 flex cursor-pointer items-start gap-3 text-[0.8125rem] text-ink/85">
            <input
              type="checkbox"
              name="newsletter"
              checked={draft.newsletter}
              onChange={(event) => set({ newsletter: event.target.checked })}
              className="mt-0.5 size-4 shrink-0 cursor-pointer accent-bronze"
            />
            <span>
              Quiero recibir lanzamientos y novedades de Caro Sáez.
              <span className="block text-[0.6875rem] text-taupe">Sin spam. Puedes darte de baja cuando quieras.</span>
            </span>
          </label>
        </CheckoutSection>

        <CheckoutSection id="entrega" step={2} title="Entrega" complete={complete.delivery}
          description="¿Dónde quieres recibir tus joyas?">
          <SavedAddressPicker />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Nombre" htmlFor={fieldId("firstName")} error={errorFor("firstName")}>
              <Input {...bind("firstName")} autoComplete="given-name" />
            </Field>
            <Field label="Apellido" htmlFor={fieldId("lastName")} error={errorFor("lastName")}>
              <Input {...bind("lastName")} autoComplete="family-name" />
            </Field>
            <Field
              label="RUT (opcional)"
              htmlFor={fieldId("rut")}
              error={errorFor("rut")}
              hint="Para emitir tu boleta a tu nombre."
              className="sm:col-span-2"
            >
              <Input
                {...bind("rut")}
                onBlur={() => {
                  touch("rut");
                  if (draft.rut.trim()) set({ rut: formatRut(draft.rut) });
                }}
                placeholder="12.345.678-5"
                inputMode="text"
                autoComplete="off"
                maxLength={14}
                className="tabular-nums"
              />
            </Field>
            <Field label="Región" htmlFor={fieldId("region")} error={errorFor("region")}>
              <Select
                {...bind("region")}
                onChange={(event) => {
                  const next = event.target.value;
                  set({ region: next, comuna: "", shippingRate: null });
                }}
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
            </Field>
            <Field label="Comuna" htmlFor={fieldId("comuna")} error={errorFor("comuna")}>
              <Select
                {...bind("comuna")}
                onChange={(event) => set({ comuna: event.target.value, shippingRate: null })}
                disabled={!region}
                autoComplete="address-level2"
              >
                <option value="" disabled>
                  {region ? "Elige tu comuna" : "Primero elige la región"}
                </option>
                {region?.comunas.map((comuna) => (
                  <option key={comuna} value={comuna}>
                    {comuna}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Calle y número" htmlFor={fieldId("address")} error={errorFor("address")} className="sm:col-span-2">
              <Input {...bind("address")} autoComplete="address-line1" placeholder="Av. Providencia 1234" />
            </Field>
            <Field label="Depto., casa u oficina (opcional)" htmlFor={fieldId("apartment")} error={errorFor("apartment")} className="sm:col-span-2">
              <Input {...bind("apartment")} autoComplete="address-line2" placeholder="Depto. 52" />
            </Field>
            <Field label="Indicaciones para la entrega (opcional)" htmlFor={fieldId("notes")} error={errorFor("notes")} className="sm:col-span-2">
              <Textarea
                {...bind("notes")}
                rows={2}
                maxLength={240}
                placeholder="Ej.: dejar en conserjería"
                className="min-h-20 resize-none"
              />
            </Field>
          </div>
          <GiftMessage tone="card" className="mt-6" />
        </CheckoutSection>

        <CheckoutSection id="envio" step={3} title="Envío" complete={complete.shipping}
          description={draft.comuna ? `Opciones para ${draft.comuna}` : "Elige tu región y comuna para ver precios y plazos."}>
          <ShippingOptions
            region={draft.region}
            comuna={draft.comuna}
            items={items}
            rate={draft.shippingRate}
            legacySelected={draft.shippingRate === null && draft.shipping === "estandar"}
            onSelectRate={(rate) => set({ shippingRate: rate, shipping: "" })}
            onSelectLegacy={() => set({ shippingRate: null, shipping: "estandar" })}
            error={errorFor("shipping")}
            errorId={`${fieldId("shipping")}-error`}
          />
          {errorFor("shipping") && (
            <p id={`${fieldId("shipping")}-error`} role="alert" className="mt-3 text-[0.75rem] text-[#a2533f]">
              {errorFor("shipping")}
            </p>
          )}
        </CheckoutSection>

        <CheckoutSection id="pago" step={4} title="Pago" complete={complete.payment}
          description="Todas las transacciones son seguras y cifradas.">
          <fieldset>
            <legend className="sr-only">Medio de pago</legend>
            <div className="grid gap-3">
              {enabledPaymentMethods.map((method) => (
                <RadioCard
                  key={method.id}
                  name="payment"
                  value={method.id}
                  checked={draft.payment === method.id}
                  onChange={(value) => set({ payment: value as CheckoutDraft["payment"] })}
                  title={method.name}
                  description={method.description}
                  icon={paymentIcons[method.id]}
                />
              ))}
            </div>
          </fieldset>
          <div className="mt-5 flex gap-3.5 rounded-[3px] bg-sand/70 px-5 py-4 text-[0.75rem] leading-relaxed text-taupe">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-bronze" strokeWidth={1.25} />
            <p>
              {isTransfer
                ? "Al confirmar te enviaremos los datos para transferir. Preparamos tu pedido apenas recibamos el pago."
                : `Al confirmar te redirigiremos a ${payment?.name ?? "la pasarela"} para pagar de forma segura.`}{" "}
              <span className="text-ink">
                {isTransfer
                  ? "Tu pedido queda reservado mientras recibimos el depósito."
                  : "Pagas en el sitio seguro de Transbank; nosotros nunca vemos los datos de tu tarjeta."}
              </span>
            </p>
          </div>
        </CheckoutSection>

        <div className="border-t border-line pt-9">
          {formMessage && (
            <p
              role="alert"
              className="mb-5 rounded-[3px] border border-[#b5654f]/30 bg-[#b5654f]/[0.06] px-4 py-3 text-[0.8125rem] text-[#a2533f]"
            >
              {formMessage}
            </p>
          )}
          <Button type="submit" size="lg" disabled={pending} className={cn("w-full", pending && "opacity-70")}>
            <Lock strokeWidth={1.3} />
            {pending ? "Procesando…" : `${isTransfer ? "Confirmar pedido" : "Pagar"} · ${formatPrice(quote.total)}`}
          </Button>
          <p className="mt-4 text-center text-[0.6875rem] leading-relaxed text-taupe">
            Al confirmar aceptas nuestros{" "}
            <Link href="/terminos" className="underline decoration-beige underline-offset-4 hover:text-ink">
              Términos y condiciones
            </Link>{" "}
            y la{" "}
            <Link href="/privacidad" className="underline decoration-beige underline-offset-4 hover:text-ink">
              Política de privacidad
            </Link>
            .
          </p>
        </div>
      </form>

      <ProcessingOverlay show={pending || redirecting} transfer={isTransfer} gateway={payment?.name ?? "la pasarela"} />
    </>
  );
}
