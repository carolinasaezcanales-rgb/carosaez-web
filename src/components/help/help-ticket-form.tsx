"use client";

import { Check, Paperclip } from "lucide-react";
import { usePathname } from "next/navigation";
import { useActionState, useId, useState } from "react";
import { readTranscript } from "@/components/help/help-chat";
import { WhatsAppIcon } from "@/components/icons/social";
import { Button, ButtonLink, buttonStyles } from "@/components/ui/button";
import { Field, FieldError, Input, Select, Textarea } from "@/components/ui/field";
import { openTicketAction, type TicketFormState } from "@/lib/actions/support";
import { whatsappLink } from "@/lib/site";
import { RESPONSE_SLA_HOURS, TICKET_MESSAGE_MAX, ticketTopics, ticketTopicValues, topicsWithOrder, type TicketTopic } from "@/lib/support";
import { useCustomer } from "@/stores/customer";
import { useUI } from "@/stores/ui";

const initial: TicketFormState = { status: "idle" };

/** "Escríbenos": abre una consulta con seguimiento. La key reinicia el formulario para una nueva consulta. */
export function HelpTicketForm() {
  const [round, setRound] = useState(0);
  return <TicketFormInner key={round} onReset={() => setRound((r) => r + 1)} />;
}

function TicketFormInner({ onReset }: { onReset: () => void }) {
  const [state, dispatch, pending] = useActionState(openTicketAction, initial);
  const prefill = useUI((s) => s.helpPrefill);
  const customerEmail = useCustomer((s) => s.email);
  const customerName = useCustomer((s) => s.firstName);
  const pathname = usePathname();
  const id = useId();

  const errors = state.status === "error" ? state.fieldErrors : {};
  const values = state.status === "error" ? state.values : {};
  // Sin efectos: mientras no escriba, se muestran los datos de su sesión (si la hay).
  const [typedName, setTypedName] = useState<string | null>(values.name ?? null);
  const [typedEmail, setTypedEmail] = useState<string | null>(values.email ?? null);
  const name = typedName ?? customerName ?? "";
  const email = typedEmail ?? customerEmail ?? "";
  const [topic, setTopic] = useState<TicketTopic | "">((values.topic as TicketTopic | undefined) ?? prefill?.topic ?? "");
  const [message, setMessage] = useState(values.message ?? prefill?.message ?? "");
  const [fileName, setFileName] = useState("");
  const [transcript] = useState(() => (prefill?.fromLuma ? JSON.stringify(readTranscript()) : ""));

  const field = (key: string) => `${id}-${key}`;
  const showOrder = (topic !== "" && topicsWithOrder.includes(topic)) || Boolean(prefill?.order);

  if (state.status === "success" && state.number) {
    return (
      <div className="py-4 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-sand text-gold-deep">
          <Check className="size-6" strokeWidth={1.4} />
        </span>
        <p className="eyebrow mt-6 text-[0.5625rem] text-taupe">Consulta {state.number}</p>
        <h3 className="mt-3 font-serif text-[1.6rem] leading-tight text-ink">Listo, {state.firstName}. Ya la tiene Caro.</h3>
        <p className="mt-3 text-[0.9rem] leading-relaxed text-taupe">
          Te enviamos un correo a <span className="text-ink">{state.email}</span> con el enlace para seguir tu consulta y responder sin contraseña. Te
          respondemos dentro de {RESPONSE_SLA_HOURS} horas hábiles.
        </p>
        <div className="mt-8 grid gap-3">
          <ButtonLink href={state.link}>Seguir mi consulta</ButtonLink>
          <a href={whatsappLink(`Hola Caro Sáez, escribo por mi consulta ${state.number}`)} target="_blank" rel="noreferrer" className={buttonStyles({ variant: "outline" })}>
            <WhatsAppIcon /> Seguir por WhatsApp
          </a>
          <button type="button" onClick={onReset} className="mt-2 text-[0.8125rem] text-taupe underline decoration-gold/70 underline-offset-4 transition-colors hover:text-ink">
            Enviar otra consulta
          </button>
        </div>
      </div>
    );
  }

  return (
    <form action={dispatch} noValidate className="grid gap-5">
      <div>
        <p className="font-serif text-[1.25rem] leading-snug text-ink">Escríbele a Caro</p>
        <p className="mt-2 text-[0.875rem] leading-relaxed text-taupe">
          Cuéntanos qué pasa. Tu consulta queda registrada con un número y te respondemos por correo dentro de {RESPONSE_SLA_HOURS} horas hábiles.
        </p>
      </div>

      {/* Campo trampa invisible para personas */}
      <div className="hidden" aria-hidden>
        <label htmlFor={field("company")}>Empresa</label>
        <input id={field("company")} type="text" name="company" tabIndex={-1} autoComplete="off" />
      </div>
      <input type="hidden" name="transcript" value={transcript} />
      <input type="hidden" name="page" value={pathname} />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Tu nombre" htmlFor={field("name")} error={errors.name}>
          <Input id={field("name")} name="name" autoComplete="given-name" value={name} onChange={(e) => setTypedName(e.target.value)} aria-invalid={!!errors.name} aria-describedby={errors.name ? `${field("name")}-error` : undefined} />
        </Field>
        <Field label="Tu correo" htmlFor={field("email")} error={errors.email}>
          <Input id={field("email")} name="email" type="email" autoComplete="email" value={email} onChange={(e) => setTypedEmail(e.target.value)} aria-invalid={!!errors.email} aria-describedby={errors.email ? `${field("email")}-error` : undefined} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Teléfono (opcional)" htmlFor={field("phone")} error={errors.phone}>
          <Input id={field("phone")} name="phone" type="tel" autoComplete="tel" placeholder="+56 9 1234 5678" defaultValue={values.phone ?? ""} aria-invalid={!!errors.phone} />
        </Field>
        <Field label="Tema" htmlFor={field("topic")} error={errors.topic}>
          <Select id={field("topic")} name="topic" value={topic} onChange={(e) => setTopic(e.target.value as TicketTopic | "")} aria-invalid={!!errors.topic}>
            <option value="">Elige un tema</option>
            {ticketTopicValues.map((value) => (
              <option key={value} value={value}>
                {ticketTopics[value]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {showOrder && (
        <Field label="N.º de pedido (opcional)" htmlFor={field("order")} error={errors.order} hint="Empieza con CS-. Nos ayuda a responderte más rápido.">
          <Input id={field("order")} name="order" autoComplete="off" autoCapitalize="characters" placeholder="CS-A1B2C3" maxLength={30} defaultValue={values.order ?? prefill?.order ?? ""} aria-invalid={!!errors.order} />
        </Field>
      )}
      <Field label="Tu mensaje" htmlFor={field("message")} error={errors.message}>
        <Textarea
          id={field("message")}
          name="message"
          rows={5}
          maxLength={TICKET_MESSAGE_MAX}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Cuéntanos con detalle: qué joya, qué pasó y cómo te gustaría resolverlo."
          aria-invalid={!!errors.message}
          aria-describedby={errors.message ? `${field("message")}-error` : undefined}
        />
        <p className="mt-1.5 text-right text-[0.6875rem] text-taupe/70 tabular-nums">
          {message.length}/{TICKET_MESSAGE_MAX}
        </p>
      </Field>

      <div>
        <label
          htmlFor={field("photo")}
          className="flex cursor-pointer items-center gap-3 rounded-[3px] border border-dashed border-line bg-ivory px-4 py-3.5 text-[0.8125rem] text-taupe transition-colors hover:border-ink/40 hover:text-ink"
        >
          <Paperclip className="size-4 shrink-0" strokeWidth={1.3} />
          <span className="min-w-0 flex-1 truncate">{fileName || "Adjuntar una foto o PDF (opcional, hasta 5 MB)"}</span>
          {fileName && <span className="eyebrow text-[0.5rem] text-gold-deep">Listo</span>}
        </label>
        <input id={field("photo")} type="file" name="photo" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" className="sr-only" onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")} />
        {errors.photo && <FieldError id={`${field("photo")}-error`}>{errors.photo}</FieldError>}
      </div>

      <div aria-live="polite">{state.status === "error" && !Object.keys(errors).length && <FieldError>{state.message}</FieldError>}</div>

      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Enviando…" : "Enviar consulta"}
      </Button>
      <p className="text-center text-[0.6875rem] leading-relaxed text-taupe">
        Si prefieres, también puedes escribirnos por{" "}
        <a href={whatsappLink("Hola Caro Sáez, tengo una consulta")} target="_blank" rel="noreferrer" className="text-ink underline decoration-gold/70 underline-offset-4 hover:text-bronze">
          WhatsApp
        </a>
        .
      </p>
    </form>
  );
}
