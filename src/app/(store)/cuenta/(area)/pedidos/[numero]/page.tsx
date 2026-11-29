import { Check } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountPageSkeleton } from "@/components/account/page-skeleton";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BuyAgainButton } from "@/components/account/buy-again-button";
import { LineThumb } from "@/components/account/order-card";
import { formatDate, orderStatusMeta, orderSteps, stepIndex } from "@/components/account/order-meta";
import { ShipmentTimeline } from "@/components/account/shipment-timeline";
import { StatusBadge } from "@/components/account/status-badge";
import { regionLabel } from "@/lib/chile";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requireCustomer } from "@/server/auth/customer";
import { getOrder } from "@/server/repos/orders";
import { trackShipment } from "@/server/shipping";
import { publicShipment } from "@/server/shipping/public-status";
import type { Order } from "@/server/types";
import { shippingAmountLabel } from "@/lib/shipping-collect";

export const metadata: Metadata = { title: "Detalle del pedido" };

/**
 * Los números de pedido son privados: se genera una muestra para que el marco de la página se prerenderice y
 * cualquier otro número se resuelve al momento de la visita (siempre tras verificar la sesión y el dueño).
 */
export function generateStaticParams() {
  return [{ numero: "CS-000000" }];
}

const carrierName: Record<string, string> = { chilexpress: "Chilexpress", bluex: "Blue Express", retiro: "Retiro coordinado", propio: "Envío propio" };

async function liveTracking(order: Order) {
  const { carrier, trackingNumber, reference } = order.shipment;
  if (!trackingNumber || (carrier !== "chilexpress" && carrier !== "bluex")) return null;
  try {
    const result = await trackShipment(carrier, trackingNumber, { reference });
    return result.events.length ? result : null;
  } catch {
    return null;
  }
}

async function OrderDetailContent({ params }: { params: Promise<{ numero: string }> }) {
  const { numero } = await params;
  const session = await requireCustomer(`/cuenta/pedidos/${numero}`);
  const order = await getOrder(numero).catch(() => null);
  // Un pedido solo es visible para el correo con el que se compró.
  if (!order || order.customer.email.toLowerCase() !== session.email) notFound();

  const meta = orderStatusMeta[order.status];
  const current = stepIndex(order.status);
  const showSteps = current >= 0;
  const { shipment, address } = order;
  const pub = publicShipment(order);
  // Solo hay seguimiento que mostrar si el envío es real (la vista pública oculta pruebas y simulaciones).
  if (pub?.trackingNumber && pub.events.length === 0 && (order.status === "shipped" || order.status === "delivered")) {
    const live = await liveTracking(order);
    if (live) pub.events = live.events.filter((e) => e.text).slice(0, 5);
  }

  return (
    <div>
      <Link href="/cuenta/pedidos" className="eyebrow text-[0.625rem] text-taupe transition-colors hover:text-ink">
        ← Mis pedidos
      </Link>

      <div className="mt-6 flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div>
          <h2 className="font-serif text-[2rem] text-ink">Pedido {order.orderNumber}</h2>
          <p className="mt-1 text-[0.8125rem] text-taupe">Realizado el {formatDate(order.createdAt)}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <p className="mt-4 max-w-xl text-[0.9rem] leading-relaxed text-taupe">{meta.hint}</p>

      {showSteps && (
        <ol aria-label="Progreso del pedido" className="mt-10 grid grid-cols-4 gap-2 sm:gap-4">
          {orderSteps.map((step, index) => {
            const done = index <= current;
            return (
              <li key={step.status} aria-current={index === current ? "step" : undefined} className="text-center">
                <div className="relative flex items-center justify-center">
                  <span aria-hidden className={cn("absolute inset-x-0 top-1/2 h-px", done ? "bg-gold" : "bg-line")} />
                  <span
                    className={cn(
                      "relative grid size-8 place-items-center rounded-full border bg-cream text-[0.75rem]",
                      done ? "border-gold bg-gold text-ivory" : "border-beige text-taupe",
                    )}
                  >
                    {done ? <Check className="size-4" strokeWidth={1.6} /> : index + 1}
                  </span>
                </div>
                <p className={cn("eyebrow mt-3 text-[0.5rem] sm:text-[0.5625rem]", done ? "text-ink" : "text-taupe")}>{step.label}</p>
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-14 grid gap-12 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="productos">
          <h3 id="productos" className="font-serif text-[1.4rem] text-ink">
            Productos
          </h3>
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {order.lines.map((line, index) => (
              <li key={`${line.slug}-${line.option ?? ""}-${index}`} className="flex gap-4 py-5">
                <LineThumb line={line} size={64} />
                <div className="min-w-0 flex-1">
                  <Link href={`/joyas/${line.slug}`} className="font-serif text-[1.1rem] leading-snug text-ink hover:text-bronze">
                    {line.name}
                  </Link>
                  {line.option && <p className="mt-0.5 text-[0.75rem] text-taupe">{line.option}</p>}
                  <p className="mt-1 text-[0.75rem] text-taupe">
                    {line.quantity} × {formatPrice(line.unitPrice)}
                  </p>
                </div>
                <p className="text-[0.9rem] text-ink tabular-nums">{formatPrice(line.lineTotal)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-6 ml-auto max-w-xs space-y-2 text-[0.8125rem] text-taupe">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{formatPrice(order.subtotal)}</dd>
            </div>
            {order.discount && order.discount.amount > 0 && (
              <div className="flex justify-between">
                <dt>Descuento {order.discount.code}</dt>
                <dd className="tabular-nums">−{formatPrice(order.discount.amount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt>Envío</dt>
              <dd className="text-right tabular-nums">{shippingAmountLabel(order.shipment, order.shippingPrice, formatPrice)}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-3 text-ink">
              <dt className="eyebrow text-[0.625rem]">Total</dt>
              <dd className="font-serif text-[1.35rem] tabular-nums">{formatPrice(order.total)}</dd>
            </div>
          </dl>
          <div className="mt-8 flex justify-end">
            <BuyAgainButton lines={order.lines.map(({ slug, option, quantity }) => ({ slug, option, quantity }))} />
          </div>
        </section>

        <aside className="space-y-10">
          <section aria-labelledby="envio">
            <h3 id="envio" className="font-serif text-[1.4rem] text-ink">
              Envío
            </h3>
            <div className="mt-4 space-y-1.5 text-[0.8125rem] leading-relaxed text-taupe">
              <p className="text-ink">{shipment.serviceName || carrierName[shipment.carrier] || "Envío"}</p>
              {shipment.carrier !== "retiro" && (
                <p>
                  {address.address}
                  {address.apartment ? `, ${address.apartment}` : ""}
                  <br />
                  {address.comuna}, {regionLabel(address.region) || address.region}
                </p>
              )}
            </div>
            {pub ? (
              <ShipmentTimeline shipment={pub} className="mt-6 border-t border-line pt-6" />
            ) : (
              order.status !== "cancelled" &&
              order.status !== "refunded" && <p className="mt-4 text-[0.8125rem] text-taupe">Te avisaremos por correo apenas despachemos tu pedido.</p>
            )}
          </section>

          <section aria-labelledby="contacto-pedido">
            <h3 id="contacto-pedido" className="font-serif text-[1.4rem] text-ink">
              Contacto
            </h3>
            <p className="mt-4 text-[0.8125rem] leading-relaxed text-taupe">
              {order.customer.firstName} {order.customer.lastName}
              <br />
              {order.customer.email}
            </p>
            {order.giftMessage && (
              <p className="mt-4 border-l border-gold pl-4 font-serif text-[0.95rem] text-ink italic">“{order.giftMessage}”</p>
            )}
            <p className="mt-5 text-[0.75rem] text-taupe">
              ¿Dudas con tu pedido?{" "}
              <Link href="/contacto" className="text-bronze underline decoration-gold underline-offset-4 hover:text-ink">
                Escríbenos
              </Link>
              .
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

export default function OrderDetailPage({ params }: { params: Promise<{ numero: string }> }) {
  return (
    <Suspense fallback={<AccountPageSkeleton />}>
      <OrderDetailContent params={params} />
    </Suspense>
  );
}
