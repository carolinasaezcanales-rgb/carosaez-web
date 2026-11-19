"use client";

import { Paperclip, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Monogram } from "@/components/brand/logo";
import { LumaMark } from "@/components/help/luma-mark";
import { Button } from "@/components/ui/button";
import { Field, FieldError, Textarea } from "@/components/ui/field";
import { rateTicketAction, replyTicketAction, type ReplyState } from "@/lib/actions/support";
import { RESPONSE_SLA_HOURS, TICKET_MESSAGE_MAX, ticketStatusMeta, ticketTopics } from "@/lib/support";
import { cn } from "@/lib/utils";
import type { TicketThread } from "@/server/support/types";

const when = new Intl.DateTimeFormat("es-CL", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santiago" });

export function TicketView({ thread, token, initialRating }: { thread: TicketThread; token: string; initialRating?: number }) {
  const { ticket, messages } = thread;
  const meta = ticketStatusMeta[ticket.status];
  const visible = messages.filter((m) => !m.internal);
  const resolved = ticket.status === "resuelta";

  return (
    <div className="mx-auto w-full max-w-2xl">
      <header className="rounded-[3px] border border-line bg-ivory px-6 py-6 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="eyebrow text-[0.5625rem] text-taupe">Consulta {ticket.number}</p>
          <span className={cn("eyebrow rounded-full px-3 py-1.5 text-[0.5rem]", resolved ? "bg-sand text-gold-deep" : "bg-ink text-cream")}>{meta.customerLabel}</span>
        </div>
        <h1 className="mt-3 font-serif text-[1.6rem] leading-tight text-ink sm:text-[1.9rem]">{ticketTopics[ticket.topic]}</h1>
        <p className="mt-2 text-[0.8125rem] text-taupe">
          Abierta el {when.format(new Date(ticket.createdAt))}
          {ticket.orderNumber ? ` · Pedido ${ticket.orderNumber}` : ""}
          {!resolved ? ` · Te respondemos dentro de ${RESPONSE_SLA_HOURS} h hábiles` : ""}
        </p>
      </header>

      <ol className="mt-8 flex flex-col gap-5" aria-label="Conversación">
        {visible.map((m) => {
          if (m.author === "luma") {
            return (
              <li key={m.id}>
                <details className="rounded-[3px] border border-dashed border-line bg-ivory/60 px-5 py-3 text-[0.8125rem] text-taupe">
                  <summary className="flex cursor-pointer items-center gap-2.5">
                    <LumaMark className="size-6" /> Conversación previa con Luma
                  </summary>
                  <p className="mt-3 whitespace-pre-wrap leading-relaxed">{m.body}</p>
                </details>
              </li>
            );
          }
          const mine = m.author === "clienta";
          return (
            <li key={m.id} className={cn("flex items-end gap-3", mine ? "justify-end" : "justify-start")}>
              {!mine && (
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-cream">
                  <Monogram className="text-[0.9rem]" />
                </span>
              )}
              <div className={cn("max-w-[85%]", mine && "text-right")}>
                <div className={cn("inline-block rounded-[16px] px-5 py-3.5 text-left text-[0.95rem] leading-relaxed whitespace-pre-wrap", mine ? "rounded-br-[4px] bg-ink text-cream" : "rounded-bl-[4px] border border-line bg-ivory text-ink")}>
                  {m.body}
                  {m.attachments?.length ? (
                    <ul className={cn("mt-3 flex flex-wrap gap-2 border-t pt-3", mine ? "border-cream/20" : "border-line")}>
                      {m.attachments.map((a) => (
                        <li key={a.key}>
                          <a
                            href={`/api/ayuda/adjunto?n=${ticket.number}&k=${encodeURIComponent(token)}&f=${encodeURIComponent(a.key)}`}
                            target="_blank"
                            rel="noreferrer"
                            className={cn("inline-flex items-center gap-1.5 text-[0.75rem] underline underline-offset-4", mine ? "text-cream/90" : "text-bronze")}
                          >
                            <Paperclip className="size-3" strokeWidth={1.4} /> {a.name}
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <p className="mt-1.5 text-[0.6875rem] text-taupe">
                  {mine ? "Tú" : m.authorName ?? "Caro"} · {when.format(new Date(m.createdAt))}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      {resolved && <Rating number={ticket.number} token={token} current={ticket.rating} initial={initialRating} />}

      <ReplyForm number={ticket.number} token={token} resolved={resolved} />
    </div>
  );
}

function ReplyForm({ number, token, resolved }: { number: string; token: string; resolved: boolean }) {
  const router = useRouter();
  const [fileName, setFileName] = useState("");
  // Al terminar con éxito: aviso, el formulario se reinicia solo (React) y se recarga el hilo.
  const [state, action, pending] = useActionState<ReplyState, FormData>(async (previous, form) => {
    const next = await replyTicketAction(previous, form);
    if (next.status === "success") {
      setFileName("");
      toast.success("Mensaje enviado. Caro lo verá en breve.");
      router.refresh();
    }
    return next;
  }, { status: "idle" });

  return (
    <section aria-labelledby="responder" className="mt-10 rounded-[3px] border border-line bg-cream px-6 py-6 sm:px-8">
      <h2 id="responder" className="font-serif text-[1.25rem] text-ink">
        {resolved ? "¿Quedó algo pendiente?" : "Agregar un mensaje"}
      </h2>
      <p className="mt-1.5 text-[0.8125rem] text-taupe">{resolved ? "Responde aquí y la consulta se reabre sola." : "Puedes sumar detalles o una foto; todo queda en este hilo."}</p>
      <form action={action} noValidate className="mt-5 grid gap-4">
        <input type="hidden" name="number" value={number} />
        <input type="hidden" name="k" value={token} />
        <Field label="Tu mensaje" htmlFor="reply-message">
          <Textarea id="reply-message" name="message" rows={4} maxLength={TICKET_MESSAGE_MAX} placeholder="Escribe aquí…" required />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor="reply-photo" className="inline-flex cursor-pointer items-center gap-2 text-[0.8125rem] text-taupe transition-colors hover:text-ink">
            <Paperclip className="size-4" strokeWidth={1.3} /> {fileName || "Adjuntar foto o PDF"}
          </label>
          <input id="reply-photo" type="file" name="photo" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" className="sr-only" onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")} />
          <Button type="submit" disabled={pending}>
            {pending ? "Enviando…" : "Enviar"}
          </Button>
        </div>
        <div aria-live="polite">{state.status === "error" && <FieldError>{state.message}</FieldError>}</div>
      </form>
    </section>
  );
}

function Rating({ number, token, current, initial }: { number: string; token: string; current?: number; initial?: number }) {
  const [value, setValue] = useState<number>(current ?? 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState(Boolean(current));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const sent = useRef(false);

  const submit = (rating: number, text?: string) =>
    startTransition(async () => {
      const result = await rateTicketAction({ number, token, rating, comment: text });
      if (result.ok) {
        setDone(true);
        setValue(rating);
        setError(null);
      } else setError(result.error ?? "No pudimos guardar tu calificación.");
    });

  // Calificación con un clic desde el correo (?calificar=N): se envía una sola vez al abrir la página.
  useEffect(() => {
    if (!current && initial && initial >= 1 && initial <= 5 && !sent.current) {
      sent.current = true;
      submit(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section aria-labelledby="calificar" className="mt-10 rounded-[3px] border border-line bg-sand/50 px-6 py-6 text-center sm:px-8">
      <h2 id="calificar" className="font-serif text-[1.25rem] text-ink">
        {done ? "Gracias por contarnos cómo te atendimos" : "¿Cómo te atendimos?"}
      </h2>
      <div className="mt-4 flex justify-center gap-1.5" role={done ? undefined : "radiogroup"} aria-label="Calificación de 1 a 5">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = n <= (hover || value);
          return (
            <button
              key={n}
              type="button"
              role={done ? undefined : "radio"}
              aria-checked={!done ? value === n : undefined}
              aria-label={`${n} de 5`}
              disabled={done || pending}
              onMouseEnter={() => setHover(n)}
              onMouseLeave={() => setHover(0)}
              onClick={() => setValue(n)}
              className={cn("grid size-10 place-items-center rounded-full transition-colors", active ? "text-gold-deep" : "text-taupe/40", !done && "hover:bg-ivory")}
            >
              <Star className="size-5" strokeWidth={1.3} fill={active ? "currentColor" : "none"} />
            </button>
          );
        })}
      </div>
      {!done && value > 0 && (
        <div className="mx-auto mt-4 grid max-w-md gap-3">
          <Textarea rows={2} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="¿Algo que quieras agregar? (opcional)" aria-label="Comentario opcional" />
          <Button type="button" variant="outline" disabled={pending} onClick={() => submit(value, comment || undefined)}>
            {pending ? "Guardando…" : "Enviar calificación"}
          </Button>
        </div>
      )}
      {error && <FieldError>{error}</FieldError>}
    </section>
  );
}
