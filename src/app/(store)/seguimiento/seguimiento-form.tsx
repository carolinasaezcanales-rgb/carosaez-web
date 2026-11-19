"use client";

import { useActionState } from "react";
import { ShipmentTimeline } from "@/components/account/shipment-timeline";
import { Button } from "@/components/ui/button";
import { Field, FieldError, Input } from "@/components/ui/field";
import { trackOrderAction, type TrackingState } from "./actions";

export function SeguimientoForm() {
  const [state, action, pending] = useActionState<TrackingState, FormData>(trackOrderAction, { status: "idle" });
  return (
    <div className="mx-auto w-full max-w-xl">
      <form action={action} className="grid gap-6" noValidate>
        <Field label="N.º de pedido" htmlFor="seg-order" hint="Lo encuentras en el correo de confirmación. Empieza con CS-.">
          <Input id="seg-order" name="order" autoComplete="off" autoCapitalize="characters" placeholder="CS-A1B2C3" maxLength={12} required />
        </Field>
        <Field label="Correo de compra" htmlFor="seg-email">
          <Input id="seg-email" name="email" type="email" autoComplete="email" placeholder="tu@correo.cl" required />
        </Field>
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending ? "Buscando…" : "Ver el estado de mi pedido"}
        </Button>
        <div aria-live="polite">{state.status === "error" && <FieldError>{state.message}</FieldError>}</div>
      </form>

      {state.status === "found" && (
        <section aria-labelledby="seg-result" className="mt-12 rounded-[3px] border border-line bg-ivory px-7 py-8">
          <p className="eyebrow text-[0.5625rem] text-taupe">Pedido {state.orderNumber}</p>
          <h2 id="seg-result" className="sr-only">
            Estado de tu pedido
          </h2>
          {state.shipment ? (
            <ShipmentTimeline shipment={state.shipment} className="mt-3" />
          ) : (
            <p className="mt-3 font-serif text-[1.15rem] leading-snug text-ink">{state.note}</p>
          )}
        </section>
      )}
    </div>
  );
}
