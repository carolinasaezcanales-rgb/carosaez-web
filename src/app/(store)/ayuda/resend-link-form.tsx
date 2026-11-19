"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, Input } from "@/components/ui/field";
import { resendTicketLinkAction, type ResendState } from "@/lib/actions/support";

/** Reenvía el enlace de seguimiento de una consulta al correo con el que se abrió. */
export function ResendLinkForm({ number = "" }: { number?: string }) {
  const [state, action, pending] = useActionState<ResendState, FormData>(resendTicketLinkAction, { status: "idle" });
  if (state.status === "sent") {
    return (
      <p role="status" className="rounded-[3px] border border-line bg-ivory px-6 py-5 text-[0.9rem] leading-relaxed text-ink">
        Si el número y el correo coinciden, el enlace llega a tu correo en un minuto. Revisa también la carpeta de promociones.
      </p>
    );
  }
  return (
    <form action={action} noValidate className="grid gap-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <Field label="N.º de consulta" htmlFor="resend-number">
        <Input id="resend-number" name="number" placeholder="AY-00012" autoCapitalize="characters" autoComplete="off" defaultValue={number} maxLength={12} required />
      </Field>
      <Field label="Correo con el que la abriste" htmlFor="resend-email">
        <Input id="resend-email" name="email" type="email" autoComplete="email" placeholder="tu@correo.cl" required />
      </Field>
      <Button type="submit" disabled={pending} className="sm:h-[3.25rem]">
        {pending ? "Enviando…" : "Enviarme el enlace"}
      </Button>
      <div aria-live="polite" className="sm:col-span-3">
        {state.status === "error" && <FieldError>{state.message}</FieldError>}
      </div>
    </form>
  );
}
