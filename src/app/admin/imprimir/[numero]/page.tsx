import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PrintButton } from "@/components/admin/orders/print-button";
import { carrierLabel, orderStatusMeta, paymentLabel } from "@/components/admin/status";
import { formatDate } from "@/components/admin/ui/format";
import { formatPrice } from "@/lib/format";
import { customerName } from "@/server/admin/orders";
import { requireAdmin } from "@/server/auth/admin";
import { getOrder } from "@/server/repos/orders";

export const metadata: Metadata = { title: "Hoja de preparación" };

export default function PrintPage({ params }: { params: Promise<{ numero: string }> }) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-neutral-500">Cargando…</p>}>
      <Sheet params={params} />
    </Suspense>
  );
}

async function Sheet({ params }: { params: Promise<{ numero: string }> }) {
  await requireAdmin();
  const { numero } = await params;
  const order = await getOrder(decodeURIComponent(numero)).catch(() => null);
  if (!order) notFound();
  const sh = order.shipment;

  return (
    <div className="min-h-dvh bg-white px-6 py-8 text-[13px] leading-snug text-black print:p-0">
      <div className="mx-auto max-w-[210mm]">
        <div className="no-print mb-6 flex items-center justify-between">
          <p className="text-[12px] text-neutral-500">Vista previa de impresión · tamaño carta/A4</p>
          <PrintButton />
        </div>

        <header className="flex items-start justify-between border-b-2 border-black pb-3">
          <div>
            <p className="text-[11px] tracking-[0.25em] uppercase">Caro Sáez Joyas · Hoja de preparación</p>
            <h1 className="mt-1 font-serif text-[28px]">{order.orderNumber}</h1>
          </div>
          <div className="text-right text-[12px]">
            <p>Pedido: {formatDate(order.createdAt)}</p>
            <p>Pago: {paymentLabel[order.payment.provider] ?? order.payment.provider}</p>
            <p className="font-semibold">Estado: {orderStatusMeta[order.status].label}</p>
          </div>
        </header>

        <table className="mt-5 w-full border-collapse">
          <thead>
            <tr className="border-b border-black text-left text-[11px] tracking-wider uppercase">
              <th className="w-8 py-1.5">✓</th>
              <th className="py-1.5">Producto</th>
              <th className="py-1.5">Variante</th>
              <th className="w-14 py-1.5 text-right">Cant.</th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((l, i) => (
              <tr key={i} className="border-b border-neutral-300">
                <td className="py-2"><span className="inline-block size-4 border border-black" /></td>
                <td className="py-2 text-[14px]">{l.name}</td>
                <td className="py-2">{l.option ?? "—"}</td>
                <td className="py-2 text-right text-[16px] font-semibold">{l.quantity}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-right text-[12px]">Total pedido: {formatPrice(order.total)}</p>

        {order.giftMessage && (
          <section className="mt-5 border border-dashed border-black p-4">
            <p className="text-[11px] tracking-wider uppercase">Es para regalo · tarjeta</p>
            <p className="mt-2 font-serif text-[17px] italic">«{order.giftMessage}»</p>
          </section>
        )}
        {order.internalNotes && (
          <section className="mt-4 text-[12px]">
            <p className="font-semibold">Notas internas:</p>
            <p className="whitespace-pre-wrap">{order.internalNotes}</p>
          </section>
        )}

        <section className="mt-8 border-2 border-black p-5">
          <p className="text-[11px] tracking-wider uppercase">Destinatario · {carrierLabel[sh.carrier] ?? sh.carrier} · {sh.serviceName}</p>
          <p className="mt-2 text-[20px] font-semibold">{customerName(order)}</p>
          <p className="text-[16px]">
            {order.address.address}
            {order.address.apartment ? `, ${order.address.apartment}` : ""}
          </p>
          <p className="text-[16px]">{order.address.comuna}, {order.address.region}</p>
          {order.address.notes && <p className="mt-1 text-[12px]">Indicaciones: {order.address.notes}</p>}
          <p className="mt-3 text-[14px]">Tel. {order.customer.phone || "—"} · {order.customer.email}</p>
          {sh.trackingNumber && <p className="mt-3 text-[14px]">Seguimiento: <strong>{sh.trackingNumber}</strong></p>}
        </section>

        <p className="mt-6 text-center text-[11px] text-neutral-500">Gracias por cuidar cada detalle ✦</p>
      </div>
    </div>
  );
}
