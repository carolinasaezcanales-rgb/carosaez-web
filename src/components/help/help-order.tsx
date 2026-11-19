"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { trackOrderAction, type TrackingState } from "@/app/(store)/seguimiento/actions";
import { formatDate } from "@/components/account/order-meta";
import { ShipmentTimeline } from "@/components/account/shipment-timeline";
import { StatusBadge } from "@/components/account/status-badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, Input } from "@/components/ui/field";
import { myOrdersAction, type MyOrder, type MyOrdersResult } from "@/lib/actions/support";
import { formatPrice, pluralize } from "@/lib/format";
import { useCustomer } from "@/stores/customer";
import { useUI } from "@/stores/ui";

/**
 * "Mi pedido": con sesión muestra directo los últimos pedidos de la clienta; sin sesión (o si compró con
 * otro correo) consulta con número de pedido + correo, igual que /seguimiento.
 */
export function HelpOrder() {
  const status = useCustomer((s) => s.status);
  const [mine, setMine] = useState<MyOrdersResult | null>(null);
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (status !== "auth") return;
    let alive = true;
    myOrdersAction().then((result) => {
      if (alive) setMine(result);
    });
    return () => {
      alive = false;
    };
  }, [status]);

  const loading = status === "unknown" || (status === "auth" && mine === null);
  const own = status === "auth" && mine?.ok ? mine : null;

  if (loading && !manual) return <OrdersSkeleton />;

  if (own && !manual) {
    return (
      <div>
        <p className="font-serif text-[1.25rem] leading-snug text-ink">Tus pedidos</p>
        <p className="mt-2 text-[0.875rem] leading-relaxed text-taupe">
          {own.orders.length ? `Lo que compraste con ${own.email}, con su estado al día.` : `Aún no hay pedidos asociados a ${own.email}.`}
        </p>
        {own.orders.length > 0 ? (
          <ul className="mt-6 space-y-3">
            {own.orders.map((order, index) => (
              <li key={order.orderNumber}>
                <OwnOrder order={order} expanded={index === 0} />
              </li>
            ))}
          </ul>
        ) : (
          <Link href="/joyas" className="mt-6 inline-flex items-center gap-2 text-[0.8125rem] text-ink underline decoration-gold/70 underline-offset-4 hover:text-bronze">
            Descubrir las joyas <ArrowRight className="size-3.5" strokeWidth={1.4} />
          </Link>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[0.8125rem]">
          {own.orders.length > 0 && (
            <Link href="/cuenta/pedidos" className="text-ink underline decoration-gold/70 underline-offset-4 hover:text-bronze">
              Ver todos mis pedidos
            </Link>
          )}
          <button type="button" onClick={() => setManual(true)} className="text-taupe underline decoration-line underline-offset-4 transition-colors hover:text-ink">
            ¿Compraste con otro correo?
          </button>
        </div>
      </div>
    );
  }

  return <ManualLookup signedIn={status === "auth"} onBack={own ? () => setManual(false) : undefined} />;
}

function OwnOrder({ order, expanded }: { order: MyOrder; expanded: boolean }) {
  const openHelp = useUI((s) => s.openHelp);
  const [open, setOpen] = useState(expanded);
  return (
    <article className="rounded-[3px] border border-line bg-ivory">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left">
        <div className="min-w-0">
          <p className="font-serif text-[1.05rem] text-ink">{order.orderNumber}</p>
          <p className="mt-0.5 truncate text-[0.75rem] text-taupe">
            {formatDate(order.createdAt)} · {pluralize(order.count, "joya", "joyas")} · {formatPrice(order.total)}
          </p>
        </div>
        <StatusBadge status={order.status} className="mt-0.5 shrink-0" />
      </button>
      {open && (
        <div className="border-t border-line px-5 pt-4 pb-5">
          <p className="text-[0.8125rem] text-taupe">{order.items}</p>
          {order.shipment ? <ShipmentTimeline shipment={order.shipment} className="mt-4" /> : <p className="mt-3 text-[0.875rem] leading-relaxed text-ink">{order.hint}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.8125rem]">
            <Link href={`/cuenta/pedidos/${order.orderNumber}`} className="text-ink underline decoration-gold/70 underline-offset-4 hover:text-bronze">
              Ver el detalle
            </Link>
            <button
              type="button"
              onClick={() => openHelp("escribir", { topic: "pedido", order: order.orderNumber, message: `Hola, tengo una consulta sobre mi pedido ${order.orderNumber}: ` })}
              className="text-ink underline decoration-gold/70 underline-offset-4 hover:text-bronze"
            >
              Escribirle a Caro sobre este pedido
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

function OrdersSkeleton() {
  return (
    <div role="status" aria-live="polite" className="animate-pulse space-y-3">
      <span className="sr-only">Buscando tus pedidos…</span>
      <div className="h-6 w-40 rounded-full bg-sand" />
      <div className="h-4 w-3/4 rounded-full bg-sand" />
      <div className="mt-6 h-36 rounded-[3px] bg-sand" />
      <div className="h-16 rounded-[3px] bg-sand" />
    </div>
  );
}

function ManualLookup({ signedIn, onBack }: { signedIn: boolean; onBack?: () => void }) {
  const [state, action, pending] = useActionState<TrackingState, FormData>(trackOrderAction, { status: "idle" });
  const openHelp = useUI((s) => s.openHelp);
  return (
    <div>
      <p className="font-serif text-[1.25rem] leading-snug text-ink">¿Dónde va tu pedido?</p>
      <p className="mt-2 text-[0.875rem] leading-relaxed text-taupe">Con tu número de pedido y el correo de compra ves el estado al instante, sin contraseña.</p>
      <form action={action} className="mt-6 grid gap-5" noValidate>
        <Field label="N.º de pedido" htmlFor="help-order" hint="Está en tu correo de confirmación. Empieza con CS-.">
          <Input id="help-order" name="order" autoComplete="off" autoCapitalize="characters" placeholder="CS-A1B2C3" maxLength={12} required />
        </Field>
        <Field label="Correo de compra" htmlFor="help-email">
          <Input id="help-email" name="email" type="email" autoComplete="email" placeholder="tu@correo.cl" required />
        </Field>
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Buscando…" : "Ver el estado"}
        </Button>
        <div aria-live="polite">{state.status === "error" && <FieldError>{state.message}</FieldError>}</div>
      </form>

      {state.status === "found" && (
        <section aria-live="polite" className="mt-8 rounded-[3px] border border-line bg-ivory px-6 py-6">
          <p className="eyebrow text-[0.5625rem] text-taupe">Pedido {state.orderNumber}</p>
          {state.shipment ? <ShipmentTimeline shipment={state.shipment} className="mt-3" /> : <p className="mt-3 text-[0.9rem] leading-relaxed text-ink">{state.note}</p>}
          <button
            type="button"
            onClick={() => openHelp("escribir", { topic: "pedido", order: state.orderNumber, message: `Hola, tengo una consulta sobre mi pedido ${state.orderNumber}: ` })}
            className="mt-5 text-[0.8125rem] text-ink underline decoration-gold/70 underline-offset-4 transition-colors hover:text-bronze"
          >
            ¿Algo no cuadra? Escríbele a Caro sobre este pedido
          </button>
        </section>
      )}

      <p className="mt-6 text-[0.8125rem] text-taupe">
        {onBack ? (
          <button type="button" onClick={onBack} className="underline decoration-line underline-offset-4 transition-colors hover:text-ink">
            Volver a mis pedidos
          </button>
        ) : signedIn ? null : (
          <>
            ¿Tienes cuenta?{" "}
            <Link href="/cuenta/ingresar" className="text-ink underline decoration-gold/70 underline-offset-4 hover:text-bronze">
              Ingresa
            </Link>{" "}
            y verás tus pedidos aquí sin escribir nada.
          </>
        )}
      </p>
    </div>
  );
}
