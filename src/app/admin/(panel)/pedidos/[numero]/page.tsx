import { ArrowLeft, Gift, MapPin, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { OrderActions } from "@/components/admin/orders/order-actions";
import { OrderNotes } from "@/components/admin/orders/order-notes";
import { SellerSaleLine } from "@/components/admin/orders/seller-sale";
import { TrackingPanel } from "@/components/admin/orders/tracking-panel";
import { ChilexpressSection } from "@/components/admin/shipping/chilexpress-section";
import { carrierLabel, orderStatusMeta, paymentLabel, paymentTypeLabel } from "@/components/admin/status";
import { Badge, StatusBadge } from "@/components/admin/ui/badge";
import { DateTime, Money } from "@/components/admin/ui/money";
import { PageHeader, Panel } from "@/components/admin/ui/page-header";
import { Skeleton, SkeletonPage } from "@/components/admin/ui/skeleton";
import { formatPrice } from "@/lib/format";
import { mercadoPagoTypeLabel } from "@/lib/payment-labels";
import { customerName } from "@/server/admin/orders";
import { requireAdmin } from "@/server/auth/admin";
import { getOrder } from "@/server/repos/orders";
import type { Order } from "@/server/types";
import { COLLECT_LABEL, isCollectShipment } from "@/lib/shipping-collect";

export const metadata: Metadata = { title: "Pedido" };

export default function PedidoPage({ params }: { params: Promise<{ numero: string }> }) {
  return (
    <Suspense fallback={<SkeletonPage />}>
      <OrderDetail params={params} />
    </Suspense>
  );
}

const waLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-[0.8125rem]">
      <dt className="text-taupe">{label}</dt>
      <dd className="min-w-0 text-right text-ink">{children}</dd>
    </div>
  );
}

async function OrderDetail({ params }: { params: Promise<{ numero: string }> }) {
  await requireAdmin();
  const { numero } = await params;
  const order = await getOrder(decodeURIComponent(numero)).catch(() => null);
  if (!order) notFound();
  const p = order.payment;
  const sh = order.shipment;
  const own = sh.carrier === "retiro" || sh.carrier === "propio";
  const simulated = sh.reference === "SIMULADO" || sh.trackingNumber?.startsWith("SIM-");

  return (
    <>
      <Link href="/admin/pedidos" className="mb-5 inline-flex items-center gap-2 text-[0.75rem] text-taupe transition-colors hover:text-ink">
        <ArrowLeft className="size-3.5" strokeWidth={1.4} /> Pedidos
      </Link>
      <PageHeader
        eyebrow="Pedido"
        title={order.orderNumber}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <StatusBadge status={order.status} />
            <span>
              Creado <DateTime value={order.createdAt} />
            </span>
            <span>
              · {customerName(order)}
            </span>
          </span>
        }
      />
      <div className="mb-7 rounded-[3px] border border-line bg-ivory p-4">
        <OrderActions
          orderNumber={order.orderNumber}
          status={order.status}
          provider={p.provider}
          carrier={sh.carrier}
          carrierName={carrierLabel[sh.carrier] ?? sh.carrier}
          trackingNumber={sh.trackingNumber}
          labelUrl={sh.labelUrl}
          refundGateway={p.provider === "webpay" && p.token ? "Webpay" : p.provider === "mercadopago" && p.paymentId ? "Mercado Pago" : undefined}
          total={formatPrice(order.total)}
        />
      </div>

      {order.attribution && (
        <Suspense fallback={null}>
          <SellerSaleLine order={order} />
        </Suspense>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="space-y-6">
          <Panel title="Productos" bodyClassName="p-0">
            <ul className="divide-y divide-line/70">
              {order.lines.map((l, i) => (
                <li key={`${l.slug}-${i}`} className="flex items-center gap-4 px-5 py-3.5">
                  <div className="size-14 shrink-0 overflow-hidden rounded-[2px] border border-line bg-sand">
                    {l.image && (l.image.startsWith("/") || l.image.startsWith("http")) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={l.image} alt="" className="size-full object-cover" loading="lazy" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link href={`/joyas/${l.slug}`} target="_blank" className="block truncate text-[0.875rem] text-ink hover:text-bronze">
                      {l.name}
                    </Link>
                    <p className="text-[0.75rem] text-taupe">
                      {l.option ? `${l.option} · ` : ""}
                      <Money value={l.unitPrice} /> × {l.quantity}
                    </p>
                  </div>
                  <Money value={l.lineTotal} className="font-medium" />
                </li>
              ))}
            </ul>
            <dl className="border-t border-line bg-cream/50 px-5 py-3">
              <Row label="Subtotal"><Money value={order.subtotal} /></Row>
              {order.discount && (
                <Row label={`Descuento ${order.discount.code}${order.discount.percent ? ` (${order.discount.percent}%)` : ""}`}>
                  −<Money value={order.discount.amount} />
                </Row>
              )}
              <Row label={`Envío · ${carrierLabel[sh.carrier] ?? sh.carrier}`}>
                {isCollectShipment(sh) ? COLLECT_LABEL : order.shippingPrice ? <Money value={order.shippingPrice} /> : "Gratis"}
              </Row>
              <div className="mt-1 flex items-baseline justify-between border-t border-line pt-2.5">
                <dt className="font-serif text-[1.0625rem] text-ink">Total</dt>
                <dd className="font-serif text-[1.25rem] text-ink"><Money value={order.total} /></dd>
              </div>
            </dl>
          </Panel>

          {order.giftMessage && (
            <Panel title="Mensaje de regalo" action={<Gift className="size-4 text-bronze" strokeWidth={1.3} />}>
              <blockquote className="font-serif text-[1.0625rem] leading-relaxed text-ink italic">«{order.giftMessage}»</blockquote>
              <p className="mt-2 text-[0.75rem] text-taupe">Imprímelo en la tarjeta del paquete.</p>
            </Panel>
          )}

          <Panel title="Historial">
            <Timeline timeline={order.timeline} />
          </Panel>
        </div>

        <aside className="space-y-6">
          <Panel title="Cliente">
            <p className="text-[0.9375rem] text-ink">{customerName(order)}</p>
            <Link href={`/admin/clientes/${encodeURIComponent(order.customer.email)}`} className="block truncate text-[0.8125rem] text-bronze underline-offset-4 hover:underline">
              {order.customer.email}
            </Link>
            <dl className="mt-3 space-y-0.5">
              <Row label="Teléfono">
                <span className="inline-flex items-center gap-2">
                  <Phone className="size-3.5 text-taupe" strokeWidth={1.3} />
                  {order.customer.phone || "—"}
                  {order.customer.phone && (
                    <a href={waLink(order.customer.phone)} target="_blank" rel="noreferrer" aria-label="Escribir por WhatsApp" className="text-bronze hover:text-ink">
                      <MessageCircle className="size-4" strokeWidth={1.3} />
                    </a>
                  )}
                </span>
              </Row>
              {order.customer.rut && <Row label="RUT">{order.customer.rut}</Row>}
              <Row label="Newsletter">{order.newsletterOptIn ? "Aceptó recibirlo" : "No"}</Row>
            </dl>
          </Panel>

          {sh.carrier === "chilexpress" && (
            <Suspense fallback={<Skeleton className="h-56" />}>
              <ChilexpressSection order={order} />
            </Suspense>
          )}

          <Panel title="Envío" action={simulated ? <Badge tone="warn">Simulado</Badge> : undefined}>
            <address className="flex gap-2.5 text-[0.8125rem] not-italic text-ink">
              <MapPin className="mt-0.5 size-4 shrink-0 text-taupe" strokeWidth={1.3} />
              <span>
                {order.address.address}
                {order.address.apartment ? `, ${order.address.apartment}` : ""}
                <br />
                {order.address.comuna}, {order.address.region}
                {order.address.notes && <><br /><em className="text-taupe">Indicaciones: {order.address.notes}</em></>}
              </span>
            </address>
            <dl className="mt-3 space-y-0.5 border-t border-line pt-3">
              <Row label="Transportista">{carrierLabel[sh.carrier] ?? sh.carrier}</Row>
              <Row label="Servicio">{sh.serviceName}</Row>
              {sh.trackingNumber && (
                <Row label="Seguimiento">
                  {sh.trackingUrl && !simulated ? (
                    <a href={sh.trackingUrl} target="_blank" rel="noreferrer" className="text-bronze underline-offset-4 hover:underline">{sh.trackingNumber}</a>
                  ) : (
                    sh.trackingNumber
                  )}
                </Row>
              )}
              {sh.reference && sh.reference !== sh.trackingNumber && <Row label="Referencia">{sh.reference}</Row>}
              {sh.shippedAt && <Row label="Despachado"><DateTime value={sh.shippedAt} /></Row>}
              {sh.deliveredAt && <Row label="Entregado"><DateTime value={sh.deliveredAt} /></Row>}
            </dl>
            {sh.trackingNumber && !own && sh.carrier !== "chilexpress" && (
              <div className="mt-3 border-t border-line pt-3">
                <TrackingPanel orderNumber={order.orderNumber} />
              </div>
            )}
          </Panel>

          <Panel title="Pago">
            <dl className="space-y-0.5">
              <Row label="Medio">{paymentLabel[p.provider] ?? p.provider}</Row>
              {p.cardLast4 && <Row label="Tarjeta">•••• {p.cardLast4}</Row>}
              {p.paymentTypeCode && <Row label="Tipo">{paymentTypeLabel[p.paymentTypeCode] ?? p.paymentTypeCode}</Row>}
              {p.paymentType && <Row label="Tipo">{mercadoPagoTypeLabel(p.paymentType) ?? p.paymentType}</Row>}
              {p.installments ? <Row label="Cuotas">{p.installments}</Row> : null}
              {p.authorizationCode && <Row label={p.provider === "webpay" ? "Cód. autorización" : "Referencia"}>{p.authorizationCode}</Row>}
              {p.transactionDate && <Row label="Fecha"><DateTime value={p.transactionDate} /></Row>}
              {p.buyOrder && <Row label="Orden de compra">{p.buyOrder}</Row>}
              {p.paymentId && <Row label="N.º de operación">{p.paymentId}</Row>}
              {p.provider === "mercadopago" && order.status === "pending_payment" && p.preferenceExpiresAt && (
                <Row label="Puede pagar hasta"><DateTime value={p.preferenceExpiresAt} /></Row>
              )}
              <Row label="Estado"><span>{orderStatusMeta[order.status].label}</span></Row>
            </dl>
          </Panel>

          <Panel title="Notas">
            <Suspense fallback={<Skeleton className="h-28" />}>
              <OrderNotes orderNumber={order.orderNumber} initial={order.internalNotes ?? ""} />
            </Suspense>
          </Panel>
        </aside>
      </div>
    </>
  );
}

function Timeline({ timeline }: { timeline: Order["timeline"] }) {
  const items = [...timeline].reverse();
  if (!items.length) return <p className="text-[0.8125rem] text-taupe">Sin movimientos.</p>;
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {items.map((t, i) => {
        const meta = t.status === "note" ? null : orderStatusMeta[t.status];
        return (
          <li key={i} className="relative">
            <span aria-hidden className={`absolute top-1.5 -left-[1.5625rem] size-2 rounded-full ring-4 ring-ivory ${t.status === "note" ? "bg-beige" : "bg-gold"}`} />
            <p className="flex flex-wrap items-center gap-x-2.5 text-[0.8125rem]">
              <span className="font-medium text-ink">{meta ? meta.label : "Nota"}</span>
              <DateTime value={t.at} className="text-[0.75rem] text-taupe" />
              {t.by && <span className="text-[0.75rem] text-taupe">· {t.by}</span>}
            </p>
            {t.note && <p className="mt-0.5 text-[0.8125rem] text-taupe">{t.note}</p>}
          </li>
        );
      })}
    </ol>
  );
}
