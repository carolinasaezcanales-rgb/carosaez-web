"use client";

import { ArrowRight, LoaderCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Seal } from "@/components/brand/logo";
import { Sparkle } from "@/components/brand/sparkle";
import {
  contactFieldOrder,
  contactReasons,
  contactReasonValues,
  MESSAGE_MAX_LENGTH,
  reasonsWithOrder,
  type ContactField,
  type ContactReason,
} from "@/components/content/contact-options";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { sendContactMessage, type ContactState } from "@/lib/actions/contact";
import { policy } from "@/lib/faq";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;
const initialState: ContactState = { status: "idle" };

function isReason(value: string): value is ContactReason {
  return (contactReasonValues as string[]).includes(value);
}

/** Formulario de contacto: Server Action con validación zod y estado de éxito. */
export function ContactForm({ className }: { className?: string }) {
  // Cambiar la key reinicia el formulario (y su estado de acción) para un nuevo mensaje.
  const [round, setRound] = useState(0);
  return (
    <div className={cn("relative", className)}>
      <ContactFormInner key={round} onReset={() => setRound((value) => value + 1)} />
    </div>
  );
}

function ContactFormInner({ onReset }: { onReset: () => void }) {
  const [state, dispatch, pending] = useActionState(sendContactMessage, initialState);
  const [reason, setReason] = useState<ContactReason | "">("");
  const [length, setLength] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
  const id = useId();

  const errors: Partial<Record<ContactField, string>> = state.status === "error" ? state.fieldErrors : {};
  const values = state.status === "error" ? state.values : {};
  const fieldId = (field: ContactField) => `${id}-${field}`;
  const describedBy = (field: ContactField) => (errors[field] ? `${fieldId(field)}-error` : undefined);
  const showOrder = reason !== "" && reasonsWithOrder.includes(reason);

  useEffect(() => {
    if (state.status === "error") {
      const first = contactFieldOrder.find((field) => state.fieldErrors[field]);
      if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    }
    if (state.status === "success") {
      successRef.current?.focus();
      toast("Mensaje enviado", { description: `Te responderemos dentro de ${policy.responseTime}.` });
    }
  }, [state]);

  // Envío manual dentro de una transición: evita que React reinicie los campos si hay errores.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => dispatch(data));
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {state.status === "success" ? (
        <motion.div
          key="success"
          initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.9, ease }}
          className="flex min-h-[34rem] flex-col items-center justify-center py-10 text-center"
          role="status"
        >
          <Seal spin className="size-24 md:size-28" />
          <p className="eyebrow mt-10 text-taupe">Mensaje enviado</p>
          <h2
            ref={successRef}
            tabIndex={-1}
            className="mt-5 font-serif text-display-md text-ink focus:outline-none"
          >
            ¡Gracias{state.firstName ? <>, <em className="text-bronze">{state.firstName}</em></> : null}!
          </h2>
          <p className="mt-6 max-w-sm text-[0.9375rem] leading-relaxed text-taupe">
            Recibimos tu mensaje y te responderemos
            {state.email ? (
              <>
                {" "}
                a <span className="text-ink">{state.email}</span>
              </>
            ) : null}{" "}
            dentro de {policy.responseTime}.
          </p>
          {state.ticket && (
            <p className="mt-8 inline-flex items-center gap-3 rounded-full border border-line bg-cream px-5 py-2.5 text-[0.75rem] text-taupe">
              <Sparkle className="size-2 text-gold" />
              Número de solicitud <span className="font-medium tracking-[0.12em] text-ink tabular-nums">{state.ticket}</span>
            </p>
          )}
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/joyas">Seguir explorando</ButtonLink>
            <Button variant="outline" onClick={onReset}>
              Enviar otro mensaje
            </Button>
          </div>
        </motion.div>
      ) : (
        <motion.form
          key="form"
          ref={formRef}
          action={dispatch}
          onSubmit={onSubmit}
          noValidate
          exit={{ opacity: 0, y: -12, filter: "blur(4px)" }}
          transition={{ duration: 0.45, ease }}
          aria-describedby={state.status === "error" ? `${id}-summary` : undefined}
          className="grid gap-x-5 gap-y-7 sm:grid-cols-2"
        >
          <AnimatePresence initial={false}>
            {state.status === "error" && (
              <motion.p
                id={`${id}-summary`}
                role="alert"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden sm:col-span-2"
              >
                <span className="flex items-center gap-3 rounded-[2px] border border-[#b5654f]/30 bg-[#b5654f]/[0.06] px-4 py-3 text-[0.8125rem] text-[#8f4632]">
                  <Sparkle className="size-2 shrink-0" />
                  {state.message}
                </span>
              </motion.p>
            )}
          </AnimatePresence>

          <Field label="Nombre" htmlFor={fieldId("name")} error={errors.name}>
            <Input
              id={fieldId("name")}
              name="name"
              autoComplete="name"
              required
              maxLength={80}
              defaultValue={values.name}
              placeholder="Tu nombre"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={describedBy("name")}
            />
          </Field>

          <Field label="Correo electrónico" htmlFor={fieldId("email")} error={errors.email}>
            <Input
              id={fieldId("email")}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              defaultValue={values.email}
              placeholder="nombre@correo.cl"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={describedBy("email")}
            />
          </Field>

          <Field label="Teléfono (opcional)" htmlFor={fieldId("phone")} error={errors.phone}>
            <Input
              id={fieldId("phone")}
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={20}
              defaultValue={values.phone}
              placeholder="+56 9 1234 5678"
              aria-invalid={Boolean(errors.phone)}
              aria-describedby={describedBy("phone")}
            />
          </Field>

          <Field label="Motivo" htmlFor={fieldId("reason")} error={errors.reason}>
            <Select
              id={fieldId("reason")}
              name="reason"
              required
              value={reason}
              onChange={(event) => setReason(isReason(event.target.value) ? event.target.value : "")}
              aria-invalid={Boolean(errors.reason)}
              aria-describedby={describedBy("reason")}
              className={cn(reason === "" && "text-taupe/70")}
            >
              <option value="" disabled>
                Elige un motivo
              </option>
              {contactReasonValues.map((value) => (
                <option key={value} value={value} className="text-ink">
                  {contactReasons[value]}
                </option>
              ))}
            </Select>
          </Field>

          <AnimatePresence initial={false}>
            {showOrder && (
              <motion.div
                key="order"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.5, ease }}
                className="-my-3.5 overflow-hidden px-1 py-3.5 sm:col-span-2"
              >
                <Field
                  label="Número de pedido (opcional)"
                  htmlFor={fieldId("order")}
                  error={errors.order}
                  hint="Lo encuentras en el correo de confirmación de tu compra."
                >
                  <Input
                    id={fieldId("order")}
                    name="order"
                    maxLength={30}
                    defaultValue={values.order}
                    placeholder="Ej: CS-10245"
                    aria-invalid={Boolean(errors.order)}
                    aria-describedby={describedBy("order")}
                  />
                </Field>
              </motion.div>
            )}
          </AnimatePresence>

          <Field label="Mensaje" htmlFor={fieldId("message")} error={errors.message} className="sm:col-span-2">
            <Textarea
              id={fieldId("message")}
              name="message"
              required
              rows={6}
              maxLength={MESSAGE_MAX_LENGTH}
              defaultValue={values.message}
              onChange={(event) => setLength(event.target.value.length)}
              placeholder="Cuéntanos en qué te podemos ayudar"
              aria-invalid={Boolean(errors.message)}
              aria-describedby={[describedBy("message"), `${id}-count`].filter(Boolean).join(" ")}
            />
            <p id={`${id}-count`} className="mt-2 text-right text-[0.6875rem] text-taupe/70 tabular-nums">
              <span className="sr-only">Caracteres usados: </span>
              {length.toLocaleString("es-CL")} / {MESSAGE_MAX_LENGTH.toLocaleString("es-CL")}
            </p>
          </Field>

          {/* Trampa para bots: invisible e inaccesible para personas. */}
          <div aria-hidden className="sr-only">
            <label htmlFor={`${id}-company`}>Empresa</label>
            <input id={`${id}-company`} name="company" tabIndex={-1} autoComplete="off" />
          </div>

          <div className="flex flex-col-reverse gap-6 border-t border-line pt-7 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-xs text-[0.75rem] leading-relaxed text-taupe">
              Usaremos tus datos solo para responderte. Lee nuestra{" "}
              <Link href="/privacidad" className="text-ink underline decoration-gold/70 underline-offset-4 hover:text-bronze">
                política de privacidad
              </Link>
              .
            </p>
            <Button type="submit" size="lg" disabled={pending} aria-busy={pending} className="w-full sm:w-auto">
              {pending ? (
                <>
                  <LoaderCircle aria-hidden className="animate-spin" />
                  Enviando…
                </>
              ) : (
                <>
                  Enviar mensaje
                  <ArrowRight aria-hidden />
                </>
              )}
            </Button>
          </div>
        </motion.form>
      )}
    </AnimatePresence>
  );
}
