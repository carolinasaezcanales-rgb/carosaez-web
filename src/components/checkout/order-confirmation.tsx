"use client";

import { Check, Copy, Landmark } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CreateAccountPrompt } from "@/components/account/create-account-prompt";
import { Seal } from "@/components/brand/logo";
import { Sparkle, StarDivider } from "@/components/brand/sparkle";
import { WhatsAppIcon } from "@/components/icons/social";
import { deliveryEstimate } from "@/components/checkout/delivery";
import type { PublicOrder } from "@/components/checkout/public-order";
import { ButtonLink } from "@/components/ui/button";
import { regionLabel } from "@/lib/chile";
import { formatPrice } from "@/lib/format";
import { mercadoPagoDetail, mercadoPagoTypeLabel } from "@/lib/payment-labels";
import { whatsappLink } from "@/lib/site";
import { cn } from "@/lib/utils";
import { TrackOnMount } from "@/components/analytics/track-on-mount";
import { useCatalog } from "@/components/catalog-provider";
import { useCart } from "@/stores/cart";
import { useCheckout } from "@/stores/checkout";
import type { StoreSettings } from "@/server/types";
import { isCollectShipment, shippingAmountLabel } from "@/lib/shipping-collect";

const ease = [0.22, 1, 0.36, 1] as const;

/** Destellos fijos alrededor del sello (posiciones deterministas). */
const sparkles = [
  { x: -96, y: -40, size: "size-3", delay: 0.5 },
  { x: 92, y: -58, size: "size-2", delay: 0.62 },
  { x: -70, y: 64, size: "size-2", delay: 0.74 },
  { x: 104, y: 40, size: "size-3.5", delay: 0.56 },
  { x: -10, y: -104, size: "size-2", delay: 0.8 },
  { x: 24, y: 100, size: "size-2.5", delay: 0.9 },
  { x: -122, y: 8, size: "size-1.5", delay: 1 },
  { x: 128, y: -6, size: "size-1.5", delay: 1.05 },
];

const paymentTypes: Record<string, string> = {
  VD: "Débito (Redcompra)",
  VN: "Crédito",
  VC: "Crédito en cuotas",
  SI: "Crédito · 3 cuotas sin interés",
  S2: "Crédito · 2 cuotas sin interés",
  NC: "Crédito · cuotas sin interés",
  VP: "Prepago",
};

type Bank = NonNullable<StoreSettings["bankTransfer"]>;
const bankPlaceholders: Bank = {
  bank: "[Banco, editable en Ajustes]",
  accountType: "[Tipo de cuenta]",
  accountNumber: "[N.º de cuenta]",
  holderName: "Caro Sáez Joyas",
  holderRut: "[RUT del titular]",
  email: "hola@carosaez.cl",
};

/** Vacía la bolsa de la clienta una vez que el pedido quedó confirmado en el servidor. */
function ClearCartOnConfirm({ orderNumber }: { orderNumber: string }) {
  useEffect(() => {
    let cancelled = false;
    void Promise.all([useCart.persist.rehydrate(), useCheckout.persist.rehydrate()]).then(() => {
      if (cancelled) return;
      useCart.getState().clear();
      useCheckout.getState().clearOrder();
    });
    return () => {
      cancelled = true;
    };
  }, [orderNumber]);
  return null;
}

export function OrderConfirmation({
  order,
  bank,
  offerAccount,
}: {
  order: PublicOrder;
  bank?: StoreSettings["bankTransfer"];
  offerAccount: boolean;
}) {
  return (
    <>
      <ClearCartOnConfirm orderNumber={order.orderNumber} />
      <TrackOnMount
        event="purchase"
        orderNumber={order.orderNumber}
        value={order.total}
        onceKey={`cs-purchase-${order.orderNumber}`}
        items={order.lines.map((line) => ({ slug: line.slug, name: line.name, price: line.unitPrice, quantity: line.quantity, option: line.option }))}
      />
      <Confirmation order={order} bank={{ ...bankPlaceholders, ...bank }} offerAccount={offerAccount} />
    </>
  );
}

function Confirmation({ order, bank, offerAccount }: { order: PublicOrder; bank: Bank; offerAccount: boolean }) {
  const [copied, setCopied] = useState(false);
  const transfer = order.payment.provider === "transferencia";
  const mercadoPago = order.payment.provider === "mercadopago";
  const awaiting = transfer && order.status === "pending_payment";
  const steps = awaiting
    ? [
        { title: "Pedido recibido", text: `Reservamos tus joyas con el N.º ${order.orderNumber}.` },
        { title: "Transfiere", text: `Deposita ${formatPrice(order.total)} con los datos de abajo.` },
        { title: "Confirmamos tu pago", text: "Te avisamos por correo apenas lo veamos reflejado." },
        { title: "Preparamos y enviamos", text: deliveryEstimate(order.shipment) },
      ]
    : [
        { title: "Confirmación", text: `Te enviamos el detalle a ${order.customer.email}.` },
        { title: "Preparación con cariño", text: "Guardamos tu joya en su sobre de gamuza, dentro de nuestra caja firma." },
        { title: "En camino", text: deliveryEstimate(order.shipment) },
        { title: "Entregada", text: "Ábrela con calma y disfrútala." },
      ];

  const stage = awaiting ? "preparing" : (order.fulfillment?.stage ?? "preparing");
  // Paso en curso: 1 = preparación, 2 = en camino, 3 = entregada (el 0 siempre está completado).
  const currentStep = awaiting ? 1 : stage === "delivered" ? 4 : stage === "transit" ? 2 : 1;
  const { bySlug } = useCatalog();
  const count = order.lines.reduce((total, line) => total + line.quantity, 0);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(order.orderNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex-1 pb-24">
      {/* Encabezado celebratorio */}
      <section className="relative overflow-hidden border-b border-line bg-gradient-to-b from-sand/70 to-cream pt-14 pb-16 md:pt-20 md:pb-20">
        <div className="container-luxe flex flex-col items-center text-center">
          <div className="relative grid place-items-center">
            <motion.div
              initial={{ scale: 0.6, opacity: 0, rotate: -30 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              transition={{ duration: 1.3, ease }}
            >
              <Seal spin className="size-32 md:size-36" />
            </motion.div>
            {sparkles.map((sparkle, index) => (
              <motion.span
                key={index}
                aria-hidden
                className="absolute"
                initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
                animate={{ x: sparkle.x, y: sparkle.y, scale: [0, 1.25, 1], opacity: [0, 1, 0.85] }}
                transition={{ duration: 1.2, delay: sparkle.delay, ease }}
              >
                <Sparkle className={cn(sparkle.size, "animate-twinkle text-gold")} />
              </motion.span>
            ))}
          </div>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.5, ease }}
            className="eyebrow mt-10 text-taupe"
          >
            {awaiting ? "Pedido recibido" : "Pedido confirmado"}
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 1.1, delay: 0.6, ease }}
            className="mt-4 font-serif text-display-lg text-ink"
          >
            ¡Gracias, <em className="text-bronze">{order.customer.firstName}</em>!
          </motion.h1>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.85, ease }}
            className="mt-6 flex flex-col items-center"
          >
            <p className="max-w-lg text-[0.98rem] leading-relaxed text-taupe">
              {awaiting
                ? "Reservamos tus joyas. Apenas recibamos tu transferencia, las preparamos con mucho cariño."
                : "Tu pago fue aprobado y ya estamos preparando tus joyas con mucho cariño."}
            </p>
            <StarDivider className="mt-8 w-32" />
            <div className="mt-8 flex items-center gap-3 rounded-full border border-line bg-ivory/80 py-2 pr-2 pl-5">
              <span className="eyebrow text-[0.5625rem] text-taupe">N.º de pedido</span>
              <span className="font-serif text-[1.15rem] tracking-[0.04em] text-ink">{order.orderNumber}</span>
              <button
                type="button"
                onClick={copy}
                aria-label={copied ? "Número copiado" : "Copiar número de pedido"}
                className="grid size-8 place-items-center rounded-full text-taupe transition-colors hover:bg-sand hover:text-ink"
              >
                {copied ? <Check className="size-3.5 text-bronze" strokeWidth={1.6} /> : <Copy className="size-3.5" strokeWidth={1.3} />}
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Próximos pasos */}
      <section aria-labelledby="pasos" className="container-luxe pt-16 md:pt-20">
        <h2 id="pasos" className="text-center font-serif text-display-sm text-ink">
          Lo que viene
        </h2>
        <ol className="relative mx-auto mt-12 grid max-w-5xl gap-8 md:grid-cols-4 md:gap-6">
          <span aria-hidden className="absolute top-5 right-[12.5%] left-[12.5%] hidden h-px bg-line md:block" />
          <motion.span
            aria-hidden
            className="absolute top-5 left-[12.5%] hidden h-px origin-left bg-gold md:block"
            initial={{ width: "0%" }}
            animate={{ width: "12.5%" }}
            transition={{ duration: 1.4, delay: 1.2, ease }}
          />
          {steps.map((step, index) => {
            const done = index < currentStep;
            const current = index === currentStep;
            return (
              <motion.li
                key={step.title}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.9, delay: 1 + index * 0.12, ease }}
                className="relative flex gap-5 md:flex-col md:items-center md:gap-0 md:text-center"
              >
                <span
                  className={cn(
                    "relative z-10 grid size-10 shrink-0 place-items-center rounded-full border font-serif text-[0.95rem]",
                    done && "border-gold bg-gold text-ivory",
                    current && "border-gold bg-cream text-bronze",
                    !done && !current && "border-line bg-cream text-taupe",
                  )}
                >
                  {current && <span aria-hidden className="absolute inset-0 animate-ping rounded-full border border-gold/40" />}
                  {done ? <Check className="size-4" strokeWidth={1.6} /> : index + 1}
                </span>
                <div className="md:mt-5">
                  <p className="font-serif text-[1.1rem] text-ink">
                    {step.title}
                    {done && <span className="sr-only"> (completado)</span>}
                    {current && <span className="sr-only"> (en curso)</span>}
                  </p>
                  <p className="mt-1 text-[0.8125rem] leading-relaxed text-taupe md:mx-auto md:max-w-[13rem]">
                    {step.text}
                  </p>
                </div>
              </motion.li>
            );
          })}
        </ol>
      </section>

      {/* Detalle */}
      <section aria-labelledby="detalle" className="container-luxe mt-20 md:mt-24">
        <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-14">
          <div>
            <h2 id="detalle" className="font-serif text-[1.6rem] text-ink">
              Detalle de tu pedido
            </h2>
            <dl className="mt-7 grid gap-x-10 gap-y-7 border-t border-line pt-7 text-[0.875rem] sm:grid-cols-2">
              <div>
                <dt className="eyebrow text-[0.5625rem] text-taupe">Entrega</dt>
                <dd className="mt-2 leading-relaxed text-ink">
                  {order.customer.firstName} {order.customer.lastName}
                  <br />
                  {order.address.address}
                  {order.address.apartment && `, ${order.address.apartment}`}
                  <br />
                  {order.address.comuna}, {regionLabel(order.address.region)}
                </dd>
              </div>
              <div>
                <dt className="eyebrow text-[0.5625rem] text-taupe">Contacto</dt>
                <dd className="mt-2 leading-relaxed text-ink">
                  {order.customer.email}
                  <br />
                  {order.customer.phone}
                </dd>
              </div>
              <div>
                <dt className="eyebrow text-[0.5625rem] text-taupe">Envío</dt>
                <dd className="mt-2 leading-relaxed text-ink">
                  {order.shipment.serviceName}
                  <span className="block text-taupe">{deliveryEstimate(order.shipment)}</span>
                  {order.fulfillment && !awaiting && (
                    <span className="mt-3 block rounded-[3px] border border-line bg-ivory px-4 py-3">
                      <span className="block font-serif text-[1rem] text-ink">{order.fulfillment.headline}</span>
                      <span className="mt-0.5 block text-[0.8125rem] text-taupe">{order.fulfillment.text}</span>
                      {order.fulfillment.trackingNumber && (
                        <span className="mt-2 block text-[0.8125rem] text-taupe">
                          Seguimiento {order.fulfillment.carrierName}: <span className="text-ink tabular-nums">{order.fulfillment.trackingNumber}</span>
                        </span>
                      )}
                      {order.fulfillment.trackingUrl && (
                        <a
                          href={order.fulfillment.trackingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-block text-[0.8125rem] text-bronze underline decoration-gold underline-offset-4 hover:text-ink"
                        >
                          Seguir mi envío
                        </a>
                      )}
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="eyebrow text-[0.5625rem] text-taupe">Pago</dt>
                <dd className="mt-2 leading-relaxed text-ink">
                  {transfer ? "Transferencia bancaria" : mercadoPago ? "Mercado Pago" : "Webpay Plus"}
                  <span className="block text-taupe">
                    {transfer
                      ? awaiting
                        ? "Pendiente de transferencia."
                        : "Transferencia recibida."
                      : mercadoPago
                        ? (mercadoPagoDetail(order.payment, "····") ?? "Pago aprobado.")
                        : `${paymentTypes[order.payment.paymentTypeCode ?? ""] ?? "Tarjeta"}${
                            order.payment.cardLast4 ? ` · ···· ${order.payment.cardLast4}` : ""
                          }`}
                  </span>
                </dd>
              </div>
            </dl>

            {awaiting && <BankInstructions bank={bank} order={order} />}

            {!transfer && (mercadoPago ? order.payment.paymentId : order.payment.authorizationCode) && <PaymentVoucher order={order} />}

            {offerAccount && (
              <CreateAccountPrompt email={order.customer.email} orderNumber={order.orderNumber} className="mt-10" />
            )}

            {order.giftMessage && (
              <figure className="relative mt-10 overflow-hidden rounded-[3px] border border-line bg-ivory px-8 py-9 text-center shadow-[0_24px_60px_-40px_rgba(59,50,42,0.45)]">
                <Sparkle className="mx-auto size-3 text-gold" />
                <figcaption className="eyebrow mt-4 text-[0.5rem] text-taupe">Tu tarjeta de regalo</figcaption>
                <blockquote className="mx-auto mt-4 max-w-md font-serif text-[1.25rem] leading-relaxed text-ink italic">
                  “{order.giftMessage}”
                </blockquote>
              </figure>
            )}

            <div className="mt-12 flex flex-wrap items-center gap-4">
              <ButtonLink href="/joyas" size="lg">
                Seguir explorando
              </ButtonLink>
              <a
                href={whatsappLink(`Hola Caro Sáez, tengo una consulta sobre mi pedido ${order.orderNumber}`)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2.5 text-[0.8125rem] text-taupe transition-colors hover:text-ink"
              >
                <WhatsAppIcon className="size-4" /> ¿Dudas? Escríbenos
              </a>
            </div>
          </div>

          <aside aria-label="Resumen del pedido" className="self-start rounded-[3px] border border-line bg-sand/55 px-7 py-8">
            <p className="eyebrow text-[0.5625rem] text-taupe">Resumen · {count} {count === 1 ? "joya" : "joyas"}</p>
            <ul className="mt-6 space-y-5">
              {order.lines.map((line) => {
                const product = bySlug.get(line.slug);
                return (
                  <li key={`${line.slug}::${line.option ?? ""}`} className="flex items-center gap-4">
                    <div className="relative w-14 shrink-0">
                      <div className="relative aspect-[4/5] overflow-hidden rounded-[3px] bg-sand ring-1 ring-line">
                        {product && (
                          <Image src={product.images[0]} alt={line.name} fill sizes="56px" placeholder="blur" className="object-cover" />
                        )}
                      </div>
                      <span className="absolute -top-2 -right-2 grid h-5 min-w-5 place-items-center rounded-full bg-bronze px-1 text-[0.625rem] font-semibold text-cream tabular-nums">
                        {line.quantity}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-serif text-[0.95rem] leading-snug text-ink">{line.name}</p>
                      {line.option && (
                        <p className="text-[0.6875rem] text-taupe">
                          {line.option}
                        </p>
                      )}
                    </div>
                    <p className="text-[0.8125rem] text-ink tabular-nums">{formatPrice(line.lineTotal)}</p>
                  </li>
                );
              })}
            </ul>
            <dl className="mt-7 space-y-2.5 border-t border-line pt-6 text-[0.8125rem]">
              <div className="flex justify-between gap-4">
                <dt className="text-taupe">Subtotal</dt>
                <dd className="tabular-nums">{formatPrice(order.subtotal)}</dd>
              </div>
              {order.discount && (
                <div className="flex justify-between gap-4">
                  <dt className="text-taupe">Descuento · {order.discount.code}</dt>
                  <dd className="text-bronze tabular-nums">−{formatPrice(order.discount.amount)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-taupe">Envío</dt>
                <dd className={cn("text-right tabular-nums", order.shippingPrice === 0 && !isCollectShipment(order.shipment) && "text-bronze")}>
                  {shippingAmountLabel(order.shipment, order.shippingPrice, formatPrice)}
                </dd>
              </div>
            </dl>
            <div className="mt-5 flex items-baseline justify-between border-t border-line pt-5">
              <span className="text-[0.9375rem] text-ink">{awaiting ? "Total a transferir" : "Total pagado"}</span>
              <span className="font-serif text-[1.75rem] leading-none text-ink tabular-nums">{formatPrice(order.total)}</span>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-6 border-b border-line/70 py-2.5 last:border-none">
      <dt className="text-taupe">{label}</dt>
      <dd className="text-right text-ink">{value}</dd>
    </div>
  );
}

function BankInstructions({ bank, order }: { bank: Bank; order: PublicOrder }) {
  return (
    <section aria-labelledby="transferencia" className="mt-10 rounded-[3px] border border-gold/40 bg-ivory px-7 py-7">
      <h3 id="transferencia" className="flex items-center gap-3 font-serif text-[1.35rem] text-ink">
        <Landmark className="size-5 text-bronze" strokeWidth={1.2} /> Datos para tu transferencia
      </h3>
      <dl className="mt-5 text-[0.875rem]">
        <Row label="Banco" value={bank.bank} />
        <Row label="Tipo de cuenta" value={bank.accountType} />
        <Row label="N.º de cuenta" value={bank.accountNumber} />
        <Row label="Titular" value={bank.holderName} />
        <Row label="RUT" value={bank.holderRut} />
        <Row label="Correo para el comprobante" value={bank.email} />
        <Row label="Monto exacto" value={formatPrice(order.total)} />
        <Row label="Glosa / comentario" value={order.orderNumber} />
      </dl>
      <p className="mt-5 text-[0.75rem] leading-relaxed text-taupe">
        Envía el comprobante a {bank.email} indicando tu N.º de pedido. Revisamos los depósitos manualmente en horario
        hábil y, apenas confirmemos tu pago, te escribimos con el detalle. Si no ves el correo, revisa tu carpeta de spam.
      </p>
    </section>
  );
}

/** Comprobante de la transacción (datos que exige Transbank mostrar al comprador; los mismos para Mercado Pago). */
function PaymentVoucher({ order }: { order: PublicOrder }) {
  const { payment } = order;
  const mercadoPago = payment.provider === "mercadopago";
  const date = payment.transactionDate ? new Date(payment.transactionDate) : null;
  const installments = payment.installments && payment.installments > 0 ? payment.installments : 0;
  return (
    <section aria-labelledby="comprobante" className="mt-10 rounded-[3px] border border-line bg-ivory px-7 py-7">
      <h3 id="comprobante" className="font-serif text-[1.25rem] text-ink">
        Comprobante de pago
      </h3>
      <dl className="mt-4 text-[0.8125rem]">
        <Row label="Comercio" value="Caro Sáez Joyas · carosaez.cl" />
        <Row label="N.º de orden de compra" value={order.orderNumber} />
        {mercadoPago && payment.paymentId && <Row label="N.º de operación de Mercado Pago" value={payment.paymentId} />}
        {(!mercadoPago || payment.authorizationCode) && <Row label="Código de autorización" value={payment.authorizationCode ?? "—"} />}
        {date && !Number.isNaN(date.getTime()) && (
          <Row
            label="Fecha y hora"
            value={date.toLocaleString("es-CL", { dateStyle: "long", timeStyle: "short", timeZone: "America/Santiago" })}
          />
        )}
        <Row
          label="Tipo de pago"
          value={mercadoPago ? (mercadoPagoTypeLabel(payment.paymentType) ?? "Mercado Pago") : (paymentTypes[payment.paymentTypeCode ?? ""] ?? "Tarjeta")}
        />
        {payment.cardLast4 && <Row label="Tarjeta" value={`···· ${payment.cardLast4}`} />}
        <Row label="Cuotas" value={installments > 1 ? `${installments} cuotas` : "Sin cuotas"} />
        <Row label="Monto pagado" value={formatPrice(order.total)} />
      </dl>
      <p className="mt-4 text-[0.6875rem] leading-relaxed text-taupe">
        Compra de joyas Caro Sáez. Cambios y devoluciones según nuestra{" "}
        <Link href="/envios-y-cambios" className="underline decoration-beige underline-offset-4 hover:text-ink">
          política de cambios
        </Link>
        . Precios con IVA incluido.
      </p>
    </section>
  );
}
