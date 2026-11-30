"use client";

import { ArrowRight, BadgeCheck, Landmark, Lock, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { GiftMessage } from "@/components/cart/gift-message";
import { AccountStep, SavedAddressPicker } from "@/components/checkout/account-step";
import { addressKey, verifyAddress, type AddressCheckResponse, type AddressSuggestion } from "@/components/checkout/address-check";
import { AddressNotice, AddressStatus } from "@/components/checkout/address-notice";
import { CheckoutProgress, type StepStatus } from "@/components/checkout/checkout-progress";
import { CheckoutStep } from "@/components/checkout/checkout-step";
import { CollectShipping, ShippingPaymentChoice } from "@/components/checkout/collect-shipping";
import { useOfferedPayments } from "@/components/catalog-provider";
import { hasPaymentLogo, PaymentLogo } from "@/components/checkout/payment-logo";
import type { OrderQuote } from "@/components/checkout/pricing";
import { ProcessingOverlay } from "@/components/checkout/processing-overlay";
import { RadioCard } from "@/components/checkout/radio-card";
import { ShippingOptions } from "@/components/checkout/shipping-options";
import { useShippingQuote } from "@/components/checkout/shipping-api";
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
import { formatMobile, formatRut, getRegion, regions } from "@/lib/chile";
import { formatPrice } from "@/lib/format";
import { chilexpressCollectEstimate, COLLECT_LABEL, collectServiceName, type CollectCourier, type CollectMode } from "@/lib/shipping-collect";
import { cn } from "@/lib/utils";
import { useCart, useSellableItems } from "@/stores/cart";
import { useCheckout, type CheckoutDraft } from "@/stores/checkout";

/** Los pasos del checkout, en orden. Cada campo pertenece a uno: ahí se lleva a la clienta si tiene un error. */
const STEPS = [
  { id: "contacto", label: "Contacto" },
  { id: "entrega", label: "Entrega" },
  { id: "envio", label: "Envío" },
  { id: "pago", label: "Pago" },
] as const;

type StepId = (typeof STEPS)[number]["id"];

const stepFields: Record<StepId, readonly CheckoutField[]> = {
  contacto: ["email", "phone"],
  entrega: ["firstName", "lastName", "region", "comuna", "address", "apartment", "rut", "notes", "giftMessage"],
  envio: ["shipping", "collectMode", "collectCourier", "collectBranch"],
  pago: ["payment", "discountCode", "items"],
};

const stepIndex = (id: StepId) => STEPS.findIndex((step) => step.id === id);
const stepOf = (field: CheckoutField): StepId => STEPS.find((step) => stepFields[step.id].includes(field))?.id ?? "pago";

/** Medios de pago sin logo propio. */
const paymentIcons: Record<string, ReactNode> = {
  transferencia: <Landmark strokeWidth={1.2} />,
};

/** Dónde se ingresa la tarjeta, por medio de pago. */
const gatewaySite: Record<string, string> = { webpay: "Transbank", mercadopago: "Mercado Pago" };

const noPaymentMessage = "Por ahora no podemos recibir pagos en línea. Tu bolsa queda guardada: escríbenos y te avisamos apenas vuelva.";

/** Aviso cuando el servidor no ofrece ningún medio de pago: se dice de entrada, no al final del formulario. */
function NoPaymentNotice({ className }: { className?: string }) {
  return (
    <div
      role="alert"
      className={cn("rounded-[3px] border border-[#b5654f]/30 bg-[#b5654f]/[0.06] px-5 py-4 text-[0.8125rem] leading-relaxed text-[#a2533f]", className)}
    >
      <p>Por ahora no podemos recibir pagos en línea. Tu bolsa queda guardada.</p>
      <Link href="/contacto" className="mt-1 inline-block underline decoration-[#b5654f]/50 underline-offset-4 hover:text-ink">
        Escríbenos y te avisamos apenas vuelva
      </Link>
    </div>
  );
}

const fieldId = (field: CheckoutField) => `checkout-${field}`;
const ADDRESS_NOTICE_ID = "checkout-address-aviso";

function focusElement(element: HTMLElement | null) {
  if (!element) return;
  element.focus({ preventScroll: true });
  element.scrollIntoView({ behavior: "smooth", block: "center" });
}

function focusField(field: CheckoutField | undefined) {
  if (!field) return;
  focusElement(
    document.getElementById(fieldId(field)) ??
      document.querySelector<HTMLInputElement>(`input[name="${field}"]:checked:not(:disabled)`) ??
      document.querySelector<HTMLInputElement>(`input[name="${field}"]:not(:disabled)`),
  );
}

/** Lleva la vista al encabezado del paso que se acaba de abrir (y el foco, para lectores de pantalla). */
function revealStep(id: StepId) {
  document.getElementById(`paso-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  document.getElementById(`paso-${id}-titulo`)?.focus({ preventScroll: true });
}

/** Lo máximo que «Continuar» espera a la revisión de la dirección; pasado eso se sigue y la revisión termina sola. */
const ADDRESS_WAIT_MS = 3000;

type AddressNotFound = Extract<AddressCheckResponse, { status: "not_found" }>;
/** Consulta de dirección en curso o sin éxito, atada a la dirección que se consultó. */
type AddressLookup = { key: string; origin: "blur" | "continue"; result: "checking" | AddressNotFound };

/** «Continuar» en el celular (el paso que sigue se ve justo debajo); en pantallas anchas dice a dónde lleva. */
function ContinueLabel({ to }: { to: string }) {
  return (
    <span>
      Continuar<span className="hidden sm:inline"> {to}</span>
    </span>
  );
}

function StepActions({ children }: { children: ReactNode }) {
  return <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">{children}</div>;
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
  const items = useSellableItems();
  const giftMessage = useCart((state) => state.giftMessage);

  const [touched, setTouched] = useState<Partial<Record<CheckoutField, boolean>>>({});
  const [attempted, setAttempted] = useState<Partial<Record<StepId, boolean>>>({});
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [lookup, setLookup] = useState<AddressLookup | null>(null);
  const [pending, startTransition] = useTransition();

  // Medios de pago que el servidor ofrece hoy (según sus credenciales). Si el borrador trae uno que no se ofrece
  // (o ninguno), vale el primero de la lista; sin lista no se puede pagar y el formulario lo dice.
  const offeredPayments = useOfferedPayments();
  const payment = offeredPayments.find((method) => method.id === draft.payment) ?? offeredPayments[0];
  const paymentId = payment?.id;

  // La revisión de la dirección vale solo para la dirección exacta que se revisó.
  const { shippingRate, addressCheck: savedCheck, ...draftFields } = draft;
  const collect = draft.shippingPayment === "por_pagar";
  const currentAddress = addressKey(draft);
  const addressCheck = currentAddress && savedCheck?.key === currentAddress ? savedCheck : null;
  const activeLookup = lookup && lookup.key === currentAddress ? lookup : null;
  const checkingAddress = activeLookup?.result === "checking";
  const addressNotFound = activeLookup && activeLookup.result !== "checking" ? activeLookup.result : null;

  // El envío viaja como tarifa firmada por el servidor (verifyRate); el id fijo es solo el respaldo.
  const payload: CheckoutInput = {
    ...draftFields,
    payment: paymentId ?? draftFields.payment,
    // Con envío por pagar no viaja ninguna tarifa: el servidor no cobra el despacho.
    shipping: collect ? undefined : ((shippingRate ?? draftFields.shipping) as CheckoutInput["shipping"]),
    addressToken: addressCheck?.status === "verified" ? addressCheck.token : undefined,
    giftMessage,
    items: items.map(({ slug, option, quantity }) => ({ slug, option, quantity })),
  };
  const validation = validateCheckout(payload);

  const firstError = (id: StepId) => stepFields[id].find((field) => validation.errors[field] || serverErrors[field]);
  const valid: Record<StepId, boolean> = {
    contacto: !firstError("contacto"),
    entrega: !firstError("entrega") && Boolean(addressCheck),
    envio: !firstError("envio") && Boolean(quote.shipping?.available),
    pago: Boolean(payment) && !firstError("pago"),
  };

  // Se abre en el primer paso que falta: quien vuelve con sus datos ya escritos llega directo al pago.
  const [step, setStep] = useState<StepId>(() => STEPS.find((entry) => !valid[entry.id])?.id ?? "pago");
  const [reached, setReached] = useState(() => stepIndex(step));
  const pendingFocus = useRef<CheckoutField | undefined>(undefined);
  const shownStep = useRef(step);

  const statusOf = (id: StepId): StepStatus => {
    if (id === step) return "active";
    if (stepIndex(id) > reached) return "upcoming";
    return valid[id] ? "done" : "review";
  };

  /** Abre un paso; `focus` lleva además a un campo de ese paso (un error que corregir). */
  const goTo = (id: StepId, focus?: CheckoutField) => {
    if (id === step) {
      if (focus) focusField(focus);
      return;
    }
    pendingFocus.current = focus;
    setStep(id);
    setReached((current) => Math.max(current, stepIndex(id)));
  };

  // Al cambiar de paso, la vista va al paso abierto (o al campo que hay que corregir).
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    const focus = pendingFocus.current;
    pendingFocus.current = undefined;
    if (focus) focusField(focus);
    else revealStep(step);
  }, [step]);

  const errorFor = (field: CheckoutField) => {
    if (serverErrors[field]) return serverErrors[field];
    const value = payload[field];
    const filled = typeof value === "string" ? value.trim() !== "" : true;
    return attempted[stepOf(field)] || (touched[field] && filled) ? validation.errors[field] : undefined;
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
  const bind = (
    field: Exclude<
      keyof CheckoutDraft,
      | "newsletter"
      | "shipping"
      | "shippingRate"
      | "payment"
      | "discountInfo"
      | "addressCheck"
      | "shippingPayment"
      | "collectMode"
      | "collectCourier"
      | "collectBranchId"
      | "collectBranchLat"
      | "collectBranchLng"
    >,
  ) => {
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

  // Cotización del envío (la misma que usa la lista de envío pagado: queda en caché). Da el «desde» del envío pagado y
  // la tarifa del cotizador de Chilexpress para el monto aproximado por pagar.
  const { state: shippingQuote } = useShippingQuote(draft.region, draft.comuna, items);
  const quotedRates = shippingQuote.status === "ready" ? shippingQuote.data.rates : null;
  const paidFrom = quotedRates?.length ? Math.min(...quotedRates.map((rate) => rate.price)) : null;
  const chilexpressStandard = quotedRates?.find((rate) => rate.carrier === "chilexpress" && rate.tier === "standard");
  const chilexpressQuote =
    shippingQuote.status === "loading" ? undefined : chilexpressStandard ? Math.max(chilexpressStandard.basePrice ?? 0, chilexpressStandard.price) || null : null;
  const collectEstimate =
    draft.collectCourier === "chilexpress" && draft.collectMode && chilexpressQuote ? chilexpressCollectEstimate(chilexpressQuote, draft.collectMode) : null;
  const clearBranch = { collectBranch: "", collectBranchId: "", collectBranchLat: null, collectBranchLng: null } as const;
  const isTransfer = paymentId === "transferencia";

  // Deja en el borrador el medio que realmente quedó elegido (un borrador antiguo puede traer uno que ya no se ofrece).
  useEffect(() => {
    if (paymentId && useCheckout.getState().draft.payment !== paymentId) updateDraft({ payment: paymentId });
  }, [paymentId, updateDraft]);

  // Si la clienta vuelve con «atrás» desde la pasarela, el navegador puede restaurar esta página con la pantalla
  // «Llevándote a tu pago» puesta: se quita para que pueda seguir.
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) setRedirecting(false);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  /**
   * Busca la dirección en el mapa del transportista. `continue` = la clienta pidió seguir: si la dirección existe (o no
   * se pudo revisar) pasa al envío; `blur` = revisión silenciosa al salir del campo, solo deja el resultado a la vista.
   */
  const checkAddress = async (origin: AddressLookup["origin"]) => {
    const key = currentAddress;
    if (!key) return;
    setLookup({ key, origin, result: "checking" });
    const request = verifyAddress({ region: draft.region, comuna: draft.comuna, address: draft.address });
    const sameAddress = () => addressKey(useCheckout.getState().draft) === key;
    // Al continuar no se hace esperar: si el mapa tarda, se sigue con la dirección sin revisar y, si después
    // responde que existe, queda anotada como verificada.
    const result =
      origin === "continue"
        ? await Promise.race([request, new Promise<null>((resolve) => window.setTimeout(() => resolve(null), ADDRESS_WAIT_MS))])
        : await request;
    if (result === null) {
      if (!sameAddress()) return;
      updateDraft({ addressCheck: { key, status: "unchecked" } });
      setLookup(null);
      goTo("envio");
      void request.then((late) => {
        if (late.status === "verified" && sameAddress()) updateDraft({ addressCheck: { key, status: "verified", token: late.token } });
      });
      return;
    }
    // ¿Sigue siendo la misma dirección? Pudo cambiarla mientras se consultaba.
    if (!sameAddress()) {
      setLookup((current) => (current?.key === key ? null : current));
      return;
    }
    if (result.status === "not_found") {
      setLookup({ key, origin, result });
      if (origin === "continue") window.setTimeout(() => focusElement(document.getElementById(ADDRESS_NOTICE_ID)), 50);
      return;
    }
    updateDraft({ addressCheck: result.status === "verified" ? { key, status: "verified", token: result.token } : { key, status: "unchecked" } });
    setLookup(null);
    if (origin === "continue") goTo("envio");
  };

  const pickSuggestion = (suggestion: AddressSuggestion) => {
    const key = addressKey({ region: draft.region, comuna: draft.comuna, address: suggestion.address });
    set({ address: suggestion.address, addressCheck: { key, status: "verified", token: suggestion.token } });
    setLookup(null);
  };

  const confirmAddress = () => {
    const advance = activeLookup?.origin === "continue" && !firstError("entrega");
    updateDraft({ addressCheck: { key: currentAddress, status: "confirmed" } });
    setLookup(null);
    if (advance) goTo("envio");
  };

  /** Paso que sigue: el siguiente la primera vez; al corregir un paso anterior, el primero que falte (o el pago). */
  const nextAfter = (id: StepId): StepId => {
    const from = stepIndex(id) + 1;
    return STEPS.slice(from).find((entry, offset) => from + offset > reached || !valid[entry.id])?.id ?? "pago";
  };

  const continueFrom = (id: StepId) => {
    setFormMessage(null);
    setAttempted((current) => ({ ...current, [id]: true }));
    const invalid = firstError(id);
    if (invalid) {
      focusField(invalid);
      return;
    }
    if (id === "entrega" && !addressCheck) {
      // Ya se le avisó que no la encontramos: que elija una sugerencia o confirme la suya.
      if (addressNotFound) {
        setLookup((current) => (current ? { ...current, origin: "continue" } : current));
        focusElement(document.getElementById(ADDRESS_NOTICE_ID));
      } else void checkAddress("continue");
      return;
    }
    if (id === "envio" && !quote.shipping?.available) {
      focusField("shipping");
      return;
    }
    goTo(nextAfter(id));
  };

  const pay = () => {
    setAttempted({ contacto: true, entrega: true, envio: true, pago: true });
    setFormMessage(null);
    if (!payment) {
      setFormMessage(noPaymentMessage);
      return;
    }
    if (!validation.data) {
      const count = Object.keys(validation.errors).length;
      setFormMessage(
        validation.errors.items ??
          `Revisa ${count === 1 ? "el campo marcado" : `los ${count} campos marcados`} para continuar.`,
      );
      const field = fieldOrder.find((candidate) => validation.errors[candidate]);
      if (field) goTo(stepOf(field), field);
      return;
    }
    if (!addressCheck) {
      goTo("entrega", "address");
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
      const field = fieldOrder.find((candidate) => result.errors[candidate]);
      if (field) goTo(stepOf(field), field);
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === "pago") pay();
    else continueFrom(step);
  };

  // Solo el botón del paso abierto envía el formulario: así «Enter» en un campo equivale a «Continuar».
  const submitIn = (id: StepId) => (step === id ? "submit" : "button");
  const dot = <span className="px-1.5 text-taupe/45">·</span>;

  const summaries: Record<StepId, ReactNode> = {
    contacto: (
      <>
        <span className="break-all">{draft.email.trim()}</span>
        {dot}
        <span className="whitespace-nowrap tabular-nums">+56 9 {draft.phone}</span>
      </>
    ),
    entrega: (
      <>
        {draft.firstName.trim()} {draft.lastName.trim()}
        {dot}
        {draft.address.trim()}
        {draft.apartment.trim() ? `, ${draft.apartment.trim()}` : ""}, {draft.comuna}
        {addressCheck?.status === "verified" && (
          <span className="mt-0.5 flex items-center gap-1 text-[0.75rem] text-[#4f7a56]">
            <BadgeCheck className="size-3.5" strokeWidth={1.5} />
            Dirección verificada
          </span>
        )}
      </>
    ),
    envio: collect ? (
      draft.collectMode ? (
        <>
          {collectServiceName({ mode: draft.collectMode, courier: draft.collectCourier || undefined, branch: draft.collectBranch })}
          {collectEstimate && <span className="block text-[0.75rem] tabular-nums">Aprox. {formatPrice(collectEstimate)} al recibir</span>}
        </>
      ) : (
        COLLECT_LABEL
      )
    ) : quote.shipping && (
      <>
        {quote.shipping.name}
        {dot}
        <span className={cn("tabular-nums", quote.shipping.price === 0 && "text-bronze")}>
          {quote.shipping.price === 0 ? "Gratis" : formatPrice(quote.shipping.price)}
        </span>
      </>
    ),
    pago: payment?.name,
  };

  return (
    <>
      <form onSubmit={handleSubmit} noValidate aria-label="Datos de compra">
        <CheckoutProgress steps={STEPS.map((entry) => ({ ...entry, status: statusOf(entry.id) }))} onSelect={(id) => goTo(id)} />
        {!payment && <NoPaymentNotice className="mt-7" />}

        {/* Columna con mínimo 0: un texto que no se parte (el botón) no ensancha los pasos más allá de la pantalla. */}
        <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-3.5">
          <CheckoutStep
            id="contacto"
            index={0}
            title="Contacto"
            description="Te enviaremos la confirmación y el seguimiento de tu pedido."
            status={statusOf("contacto")}
            summary={summaries.contacto}
            onEdit={() => goTo("contacto")}
          >
            <AccountStep />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Correo electrónico" htmlFor={fieldId("email")} error={errorFor("email")}>
                <Input {...bind("email")} type="email" autoComplete="email" inputMode="email" placeholder="tu@correo.cl" />
              </Field>
              <Field label="Celular" htmlFor={fieldId("phone")} error={errorFor("phone")} hint="Para coordinar la entrega.">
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
            <StepActions>
              <Button type={submitIn("contacto")} size="lg" className="w-full px-6 sm:w-auto sm:px-10">
                <ContinueLabel to="con la entrega" />
                <ArrowRight strokeWidth={1.4} />
              </Button>
            </StepActions>
          </CheckoutStep>

          <CheckoutStep
            id="entrega"
            index={1}
            title="Entrega"
            description="¿Dónde quieres recibir tus joyas?"
            status={statusOf("entrega")}
            summary={summaries.entrega}
            onEdit={() => goTo("entrega")}
          >
            <SavedAddressPicker />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Nombre" htmlFor={fieldId("firstName")} error={errorFor("firstName")}>
                <Input {...bind("firstName")} autoComplete="given-name" />
              </Field>
              <Field label="Apellido" htmlFor={fieldId("lastName")} error={errorFor("lastName")}>
                <Input {...bind("lastName")} autoComplete="family-name" />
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
              <div className="sm:col-span-2">
                <Field
                  label="Calle y número"
                  htmlFor={fieldId("address")}
                  error={errorFor("address")}
                  hint={addressCheck || checkingAddress || addressNotFound ? undefined : "La buscamos en el mapa del transportista para que llegue sin demoras."}
                >
                  <Input
                    {...bind("address")}
                    onBlur={() => {
                      touch("address");
                      if (currentAddress && !validation.errors.address && !addressCheck && !activeLookup) void checkAddress("blur");
                    }}
                    autoComplete="address-line1"
                    placeholder="Av. Providencia 1234"
                  />
                </Field>
                {!errorFor("address") && checkingAddress && <AddressStatus status="checking" />}
                {!errorFor("address") && !activeLookup && addressCheck && addressCheck.status !== "unchecked" && (
                  <AddressStatus status={addressCheck.status} />
                )}
                {addressNotFound && (
                  <div className="mt-3">
                    <AddressNotice
                      id={ADDRESS_NOTICE_ID}
                      result={addressNotFound}
                      address={draft.address}
                      comuna={draft.comuna}
                      confirmLabel={activeLookup?.origin === "continue" ? "Mi dirección está bien escrita, continuar" : "Mi dirección está bien escrita"}
                      onPick={pickSuggestion}
                      onConfirm={confirmAddress}
                    />
                  </div>
                )}
              </div>
              <Field label="Depto., casa u oficina (opcional)" htmlFor={fieldId("apartment")} error={errorFor("apartment")}>
                <Input {...bind("apartment")} autoComplete="address-line2" placeholder="Depto. 52" />
              </Field>
              <Field
                label="RUT (opcional)"
                htmlFor={fieldId("rut")}
                error={errorFor("rut")}
                hint="Para emitir tu boleta a tu nombre."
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
            <StepActions>
              <Button
                type={submitIn("entrega")}
                size="lg"
                aria-busy={checkingAddress || undefined}
                className="w-full px-6 sm:w-auto sm:px-10"
              >
                {checkingAddress && activeLookup?.origin === "continue" ? "Verificando dirección…" : <ContinueLabel to="con el envío" />}
                {!(checkingAddress && activeLookup?.origin === "continue") && <ArrowRight strokeWidth={1.4} />}
              </Button>
            </StepActions>
          </CheckoutStep>

          <CheckoutStep
            id="envio"
            index={2}
            title="Envío"
            description={
              collect
                ? "Lo pagas al recibir, directamente al courier."
                : draft.comuna
                  ? `Opciones para ${draft.comuna}`
                  : "Elige tu región y comuna para ver precios y plazos."
            }
            status={statusOf("envio")}
            summary={summaries.envio}
            onEdit={() => goTo("envio")}
          >
            <ShippingPaymentChoice value={draft.shippingPayment} paidFrom={paidFrom} onChange={(value) => set({ shippingPayment: value })} />
            {collect ? (
              <CollectShipping
                region={draft.region}
                comuna={draft.comuna}
                homeAddress={draft.address}
                mode={draft.collectMode}
                courier={draft.collectCourier}
                branchId={draft.collectBranchId}
                branchLat={draft.collectBranchLat}
                branchLng={draft.collectBranchLng}
                chilexpressQuote={chilexpressQuote}
                address={{
                  name: `${draft.firstName.trim()} ${draft.lastName.trim()}`.trim(),
                  lines: [
                    [draft.address.trim(), draft.apartment.trim()].filter(Boolean).join(", "),
                    [draft.comuna, region?.name].filter(Boolean).join(", "),
                  ].filter(Boolean),
                }}
                branchInput={bind("collectBranch")}
                errors={{ mode: errorFor("collectMode"), courier: errorFor("collectCourier"), branch: errorFor("collectBranch") }}
                onCourier={(courier: CollectCourier) => {
                  // Otro courier, otras sucursales: la elegida antes ya no sirve.
                  if (courier !== draft.collectCourier) set({ collectCourier: courier, ...clearBranch });
                }}
                onMode={(mode: CollectMode) => {
                  if (mode !== draft.collectMode) set({ collectMode: mode, ...clearBranch });
                }}
                onPickBranch={(branch) =>
                  set({ collectBranch: branch.text, collectBranchId: branch.id, collectBranchLat: branch.lat, collectBranchLng: branch.lng })
                }
                onBranchText={(text) => set({ collectBranch: text, collectBranchId: "manual", collectBranchLat: null, collectBranchLng: null })}
                onEditAddress={() => goTo("entrega", "address")}
              />
            ) : (
              <>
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
                <p className="mt-4 text-[0.75rem] leading-relaxed text-taupe">
                  ¿Prefieres Starken o Blue Express?{" "}
                  <button
                    type="button"
                    onClick={() => set({ shippingPayment: "por_pagar" })}
                    className="text-ink underline decoration-gold underline-offset-4 transition-colors hover:text-bronze"
                  >
                    Elige envío por pagar
                  </button>{" "}
                  y lo pagas al recibir.
                </p>
              </>
            )}
            <StepActions>
              <Button type={submitIn("envio")} size="lg" className="w-full px-6 sm:w-auto sm:px-10">
                <ContinueLabel to="al pago" />
                <ArrowRight strokeWidth={1.4} />
              </Button>
            </StepActions>
          </CheckoutStep>

          <CheckoutStep
            id="pago"
            index={3}
            title="Pago"
            description={payment ? "Elige cómo quieres pagar. Todas las transacciones son seguras y cifradas." : "Por ahora no hay medios de pago en línea disponibles."}
            status={statusOf("pago")}
            summary={summaries.pago}
            onEdit={() => goTo("pago")}
          >
            {payment ? (
              <>
                <fieldset>
                  <legend className="sr-only">Medio de pago</legend>
                  <div className="grid gap-3">
                    {offeredPayments.map((method) => (
                      <RadioCard
                        key={method.id}
                        name="payment"
                        value={method.id}
                        checked={paymentId === method.id}
                        onChange={(value) => set({ payment: value as CheckoutDraft["payment"] })}
                        title={method.name}
                        description={method.description}
                        icon={hasPaymentLogo(method.id) ? undefined : paymentIcons[method.id]}
                        aside={hasPaymentLogo(method.id) ? <PaymentLogo id={method.id} /> : undefined}
                      />
                    ))}
                  </div>
                </fieldset>
                <div className="mt-5 flex gap-3.5 rounded-[3px] bg-sand/70 px-5 py-4 text-[0.75rem] leading-relaxed text-taupe">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-bronze" strokeWidth={1.25} />
                  <p>
                    {isTransfer
                      ? "Al confirmar te enviaremos los datos para transferir. Preparamos tu pedido apenas recibamos el pago."
                      : `Al confirmar te redirigiremos a ${payment.name} para pagar de forma segura.`}{" "}
                    <span className="text-ink">
                      {isTransfer
                        ? "Tu pedido queda reservado mientras recibimos el depósito."
                        : `Pagas en el sitio seguro de ${gatewaySite[payment.id] ?? payment.name}; nosotros nunca vemos los datos de tu tarjeta.`}
                    </span>
                  </p>
                </div>
                {collect && (
                  <p className="mt-3 text-[0.75rem] leading-relaxed text-taupe">
                    El envío es <span className="text-ink">por pagar</span>: no está incluido en este pago, lo pagas al recibir.
                  </p>
                )}
              </>
            ) : (
              <NoPaymentNotice />
            )}

            <div className="mt-7">
              {formMessage && (
                <p
                  role="alert"
                  className="mb-5 rounded-[3px] border border-[#b5654f]/30 bg-[#b5654f]/[0.06] px-4 py-3 text-[0.8125rem] text-[#a2533f]"
                >
                  {formMessage}
                </p>
              )}
              <Button type={submitIn("pago")} size="lg" disabled={pending || !payment} className={cn("w-full", (pending || !payment) && "opacity-70")}>
                <Lock strokeWidth={1.3} />
                {!payment ? "Pago no disponible por ahora" : pending ? "Procesando…" : `${isTransfer ? "Confirmar pedido" : "Pagar"} · ${formatPrice(quote.total)}`}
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
          </CheckoutStep>
        </div>
      </form>

      <ProcessingOverlay show={pending || redirecting} transfer={isTransfer} gateway={payment?.name ?? "la pasarela"} gatewayId={paymentId} />
    </>
  );
}
