"use client";

import { Check, Loader2, Lock, Paperclip, RotateCcw, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { replyAction, statusAction, suggestReplyAction } from "@/app/admin/(panel)/soporte/actions";
import { LumaMark } from "@/components/help/luma-mark";
import { Badge, DateTime } from "@/components/admin/ui";
import { TextArea } from "@/components/admin/ui/fields";
import { Button } from "@/components/ui/button";
import { TICKET_MESSAGE_MAX, ticketStatusMeta } from "@/lib/support";
import { cn } from "@/lib/utils";
import type { TicketThread } from "@/server/support/types";

/** Hilo + caja de respuesta del admin: responder, nota interna, resolver, reabrir y borrador con IA. */
export function TicketConsole({ thread }: { thread: TicketThread }) {
  const { ticket, messages } = thread;
  const router = useRouter();
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const [pending, start] = useTransition();
  const [drafting, setDrafting] = useState(false);
  const resolved = ticket.status === "resuelta";

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    start(async () => {
      const result = await fn();
      if (result.ok) {
        toast.success(done);
        setBody("");
        setInternal(false);
        router.refresh();
      } else toast.error(result.error ?? "No se pudo completar la acción.");
    });

  const reply = (resolve: boolean) => {
    if (body.trim().length < 2) return toast.error("Escribe la respuesta primero.");
    run(() => replyAction({ number: ticket.number, body, internal, resolve }), internal ? "Nota guardada." : resolve ? "Respuesta enviada y consulta resuelta." : "Respuesta enviada a la clienta.");
  };

  const suggest = async () => {
    setDrafting(true);
    const result = await suggestReplyAction({ number: ticket.number });
    setDrafting(false);
    if (result.ok) {
      setBody(result.draft);
      setInternal(false);
      toast.success("Borrador listo. Revísalo antes de enviar.");
    } else toast.error(result.error);
  };

  return (
    <div className="space-y-6">
      <ol className="space-y-4" aria-label="Conversación">
        {messages.map((m) => {
          const fromCustomer = m.author === "clienta";
          const luma = m.author === "luma";
          return (
            <li key={m.id} className={cn("flex gap-3", fromCustomer ? "justify-start" : "justify-end")}>
              {fromCustomer && (
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-sand text-[0.75rem] font-medium text-ink">
                  {ticket.customerName.trim().charAt(0).toUpperCase()}
                </span>
              )}
              {luma && <LumaMark className="size-8" />}
              <div className={cn("max-w-[82%]", !fromCustomer && "text-right")}>
                <div
                  className={cn(
                    "inline-block rounded-[14px] px-4 py-3 text-left text-[0.875rem] leading-relaxed whitespace-pre-wrap",
                    fromCustomer && "rounded-bl-[4px] border border-line bg-ivory text-ink",
                    m.author === "tienda" && !m.internal && "rounded-br-[4px] bg-ink text-cream",
                    m.internal && "rounded-br-[4px] border border-dashed border-(--adm-warn) bg-[color-mix(in_oklab,var(--adm-warn)_10%,transparent)] text-ink",
                    luma && "rounded-bl-[4px] border border-dashed border-line bg-cream text-taupe",
                  )}
                >
                  {m.internal && (
                    <p className="mb-1.5 flex items-center gap-1.5 text-[0.625rem] font-medium tracking-[0.18em] text-(--adm-warn) uppercase">
                      <Lock className="size-3" strokeWidth={1.5} /> Nota interna
                    </p>
                  )}
                  {m.body}
                  {m.attachments?.length ? (
                    <ul className={cn("mt-3 flex flex-wrap gap-2 border-t pt-2.5", fromCustomer ? "border-line" : "border-cream/20")}>
                      {m.attachments.map((a) => (
                        <li key={a.key}>
                          <a href={`/api/ayuda/adjunto?n=${ticket.number}&f=${encodeURIComponent(a.key)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[0.75rem] underline underline-offset-4">
                            <Paperclip className="size-3" strokeWidth={1.4} /> {a.name} · {Math.round(a.size / 1024)} KB
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <p className="mt-1 text-[0.6875rem] text-taupe">
                  {fromCustomer ? ticket.customerName : luma ? "Luma (asistente)" : m.authorName ?? "Caro"} · <DateTime value={m.createdAt} />
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="rounded-[3px] border border-line bg-ivory p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Badge tone={ticketStatusMeta[ticket.status].tone} dot>
              {ticketStatusMeta[ticket.status].label}
            </Badge>
            {ticket.rating ? <span className="text-[0.75rem] text-taupe">Calificación: {ticket.rating} / 5</span> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={suggest} disabled={drafting || pending} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-cream px-3 text-[0.75rem] text-ink transition-colors hover:border-ink/40 disabled:opacity-50">
              {drafting ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" strokeWidth={1.4} />}
              {drafting ? "Redactando…" : "Sugerir respuesta con IA"}
            </button>
            {resolved ? (
              <button type="button" disabled={pending} onClick={() => run(() => statusAction({ number: ticket.number, status: "abierta" }), "Consulta reabierta.")} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-cream px-3 text-[0.75rem] text-ink transition-colors hover:border-ink/40 disabled:opacity-50">
                <RotateCcw className="size-3.5" strokeWidth={1.4} /> Reabrir
              </button>
            ) : (
              <button type="button" disabled={pending} onClick={() => run(() => statusAction({ number: ticket.number, status: "resuelta" }), "Consulta resuelta. Avisamos a la clienta.")} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-cream px-3 text-[0.75rem] text-ink transition-colors hover:border-ink/40 disabled:opacity-50">
                <Check className="size-3.5" strokeWidth={1.4} /> Marcar resuelta
              </button>
            )}
          </div>
        </div>

        <TextArea
          value={body}
          onChange={(e) => setBody(e.target.value.slice(0, TICKET_MESSAGE_MAX))}
          rows={6}
          placeholder={internal ? "Nota solo para el equipo (la clienta no la ve)…" : `Hola ${ticket.customerName.split(" ")[0]}, …`}
          aria-label={internal ? "Nota interna" : "Respuesta a la clienta"}
          className={cn("mt-4", internal && "border-(--adm-warn)")}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[0.8125rem] text-taupe">
            <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="size-4 accent-(--adm-warn)" />
            Nota interna (no se envía)
          </label>
          <div className="flex flex-wrap gap-2">
            {!internal && !resolved && (
              <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => reply(true)}>
                Enviar y resolver
              </Button>
            )}
            <Button type="button" size="sm" disabled={pending} onClick={() => reply(false)}>
              {pending && <Loader2 className="animate-spin" />}
              {internal ? "Guardar nota" : resolved ? "Responder y reabrir" : "Enviar respuesta"}
            </Button>
          </div>
        </div>
        <p className="mt-2.5 text-[0.6875rem] text-taupe tabular-nums">
          {body.length}/{TICKET_MESSAGE_MAX} · La respuesta le llega por correo con el enlace a este hilo.
        </p>
      </div>
    </div>
  );
}
