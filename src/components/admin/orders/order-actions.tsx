"use client";

import { Ban, CheckCheck, CreditCard, FileText, Mail, PackageCheck, RotateCcw, Tag, Truck, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, FormField, TextArea, TextInput } from "@/components/admin/ui/fields";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import {
  changeOrderStatus,
  confirmTransferPaid,
  createOrderShipment,
  refundOrder,
  resendConfirmation,
  retryWebpayVerification,
  type ActionResult,
} from "@/server/admin/order-actions";
import type { OrderStatus } from "@/server/types";

/** La etiqueta se guarda con la URL absoluta del sitio; el admin la abre siempre desde su propio dominio. */
const relativeLabel = (url: string) => {
  try {
    const u = new URL(url, "http://local");
    return `${u.pathname}${u.search}`;
  } catch {
    return url;
  }
};

const linkAction = "inline-flex items-center gap-2 text-taupe transition-colors hover:text-ink";

type Props = {
  orderNumber: string;
  status: OrderStatus;
  provider: string;
  carrier: string;
  carrierName: string;
  trackingNumber?: string;
  labelUrl?: string;
  /** Pasarela por la que se puede devolver el dinero desde aquí («Webpay», «Mercado Pago»); sin valor, la devolución es a mano. */
  refundGateway?: string;
  total: string;
};

/** Ejecuta una acción de servidor, avisa con toast y refresca la página. */
export function useRunner() {
  const router = useRouter();
  const [, start] = useTransition();
  return async (run: () => Promise<ActionResult>) => {
    const res = await run();
    if (res.ok) {
      toast.success(res.message ?? "Listo.");
      if (res.warning) toast.warning(res.warning, { duration: 9000 });
      start(() => router.refresh());
    } else {
      toast.error(res.error ?? "No pudimos completar la acción.");
    }
    return res.ok;
  };
}

export function OrderActions(p: Props) {
  const run = useRunner();
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [tracking, setTracking] = useState("");
  const [markShipped, setMarkShipped] = useState(true);
  const [refundToo, setRefundToo] = useState(true);
  const [busy, setBusy] = useState(false);

  const s = p.status;
  const own = p.carrier === "retiro" || p.carrier === "propio";
  const canShip = s === "paid" || s === "preparing";
  const hasLabel = Boolean(p.labelUrl && p.trackingNumber);
  const canCancel = s === "paid" || s === "preparing" || s === "pending_payment" || s === "payment_failed";
  const canRefund = s === "paid" || s === "delivered";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {s === "pending_payment" && p.provider === "transferencia" && (
        <ConfirmDialog
          trigger={<Button variant="gold" size="sm"><CreditCard /> Confirmar pago</Button>}
          title="Confirmar transferencia recibida"
          description={`Se marcará ${p.orderNumber} como pagado (${p.total}) y se enviará la confirmación a la clienta.`}
          confirmLabel="Confirmar pago"
          onConfirm={() => run(() => confirmTransferPaid(p.orderNumber, reference))}
        >
          <FormField label="Referencia o comprobante (opcional)" htmlFor="ref">
            <TextInput id="ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="N.º de operación" />
          </FormField>
        </ConfirmDialog>
      )}

      {s === "pending_payment" && (p.provider === "webpay" || p.provider === "mercadopago") && (
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await run(() => retryWebpayVerification());
            setBusy(false);
          }}
        >
          <RotateCcw /> Verificar pago en {p.provider === "mercadopago" ? "Mercado Pago" : "Webpay"}
        </Button>
      )}

      {s === "paid" && (
        <Button variant="primary" size="sm" disabled={busy} onClick={async () => { setBusy(true); await run(() => changeOrderStatus(p.orderNumber, "preparing")); setBusy(false); }}>
          <PackageCheck /> Iniciar preparación
        </Button>
      )}

      {canShip && p.carrier === "chilexpress" && !hasLabel && (
        <a href="#envio-chilexpress" className="inline-flex h-10 items-center gap-3 rounded-[2px] bg-gold px-5 text-[0.625rem] font-medium tracking-[0.24em] text-ink uppercase transition-colors hover:bg-gold-deep hover:text-ivory">
          <Tag className="size-3.5" /> Generar etiqueta
        </a>
      )}

      {canShip && p.carrier === "chilexpress" && !hasLabel && (
        <ConfirmDialog
          trigger={<Button variant="outline" size="sm"><Truck /> Envío manual</Button>}
          title="Registrar envío manual"
          description="Para cuando despachaste por tu cuenta (sucursal o sitio de Chilexpress) sin generar la etiqueta desde aquí. No se llama a la API de Chilexpress."
          confirmLabel={markShipped ? "Registrar y marcar enviado" : "Registrar seguimiento"}
          onConfirm={() =>
            run(() =>
              tracking.trim()
                ? createOrderShipment(p.orderNumber, { manualTracking: tracking, markShipped })
                : markShipped
                ? changeOrderStatus(p.orderNumber, "shipped")
                : Promise.resolve({ ok: false, error: "Ingresa el número de seguimiento o marca el pedido como enviado." }),
            )
          }
        >
          <div className="space-y-4">
            <FormField label="N.º de seguimiento de Chilexpress (recomendado)" htmlFor="trk-manual" hint="La clienta lo recibe por correo para seguir su paquete. Si lo dejas vacío, el pedido se marca como enviado sin seguimiento.">
              <TextInput id="trk-manual" value={tracking} onChange={(e) => setTracking(e.target.value)} />
            </FormField>
            <Checkbox label="Marcar como enviado y avisar por correo a la clienta" checked={markShipped} onChange={(e) => setMarkShipped(e.target.checked)} />
          </div>
        </ConfirmDialog>
      )}

      {canShip && !(p.carrier === "chilexpress" && !hasLabel) && (
        <ConfirmDialog
          trigger={<Button variant="gold" size="sm"><Truck /> {own ? "Registrar despacho" : hasLabel ? "Marcar como enviado" : "Crear envío"}</Button>}
          title={own ? "Registrar despacho" : hasLabel ? "Marcar como enviado" : `Crear envío con ${p.carrierName}`}
          description={
            own
              ? "Este pedido no usa transportista externo."
              : hasLabel
              ? "La etiqueta ya está generada: no se crea otra orden de transporte. Se marca el pedido como enviado y se avisa a la clienta."
              : "Se genera la orden de transporte con el servicio que eligió la clienta. Sin credenciales del transportista se crea un envío simulado."
          }
          confirmLabel={markShipped ? "Crear y marcar enviado" : "Crear envío"}
          onConfirm={() => run(() => createOrderShipment(p.orderNumber, { manualTracking: tracking, markShipped }))}
        >
          <div className="space-y-4">
            {!own && !hasLabel && (
              <FormField label="N.º de seguimiento manual (opcional)" htmlFor="trk" hint="Si ya generaste la etiqueta en el sitio del transportista, ingrésalo aquí y no se llamará a la API.">
                <TextInput id="trk" value={tracking} onChange={(e) => setTracking(e.target.value)} />
              </FormField>
            )}
            <Checkbox label="Marcar como enviado y avisar por correo a la clienta" checked={markShipped} onChange={(e) => setMarkShipped(e.target.checked)} />
          </div>
        </ConfirmDialog>
      )}

      {s === "shipped" && (
        <ConfirmDialog
          trigger={<Button variant="gold" size="sm"><CheckCheck /> Marcar entregado</Button>}
          title="Marcar como entregado"
          description="Se enviará a la clienta el aviso de entrega."
          confirmLabel="Marcar entregado"
          onConfirm={() => run(() => changeOrderStatus(p.orderNumber, "delivered"))}
        />
      )}

      {canRefund && (
        <ConfirmDialog
          trigger={<Button variant="outline" size="sm"><Undo2 /> Reembolsar</Button>}
          title="Reembolsar pedido"
          destructive
          description={
            p.refundGateway
              ? `Se devolverá el cobro de ${p.total} por ${p.refundGateway} y el pedido quedará como reembolsado.`
              : "Este pago no se puede devolver desde aquí: se marcará como reembolsado y deberás devolver el dinero a mano."
          }
          confirmLabel="Reembolsar"
          onConfirm={() => run(() => refundOrder(p.orderNumber, reason))}
        >
          <FormField label="Motivo (opcional)" htmlFor="why">
            <TextArea id="why" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-20" />
          </FormField>
        </ConfirmDialog>
      )}

      {canCancel && (
        <ConfirmDialog
          trigger={<Button variant="outline" size="sm"><Ban /> Cancelar</Button>}
          title="Cancelar pedido"
          destructive
          description="El stock reservado vuelve al inventario."
          confirmLabel="Cancelar pedido"
          cancelLabel="Volver"
          onConfirm={() => run(() => changeOrderStatus(p.orderNumber, "cancelled", { note: reason, refundPayment: refundToo }))}
        >
          <div className="space-y-4">
            <FormField label="Motivo (opcional)" htmlFor="why2">
              <TextArea id="why2" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-20" />
            </FormField>
            {(s === "paid" || s === "preparing") && (
              <Checkbox
                label={p.refundGateway ? `Reembolsar el pago por ${p.refundGateway}` : "Registrar que debo devolver el dinero a mano"}
                checked={refundToo}
                onChange={(e) => setRefundToo(e.target.checked)}
              />
            )}
          </div>
        </ConfirmDialog>
      )}

      <span aria-hidden className="mx-1 hidden h-6 w-px bg-line sm:block" />

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.8125rem]">
        {["paid", "preparing", "shipped", "delivered"].includes(s) && (
          <button type="button" className={linkAction} onClick={() => run(() => resendConfirmation(p.orderNumber))}>
            <Mail className="size-4" strokeWidth={1.3} /> Reenviar confirmación
          </button>
        )}
        <a href={`/admin/imprimir/${p.orderNumber}`} target="_blank" rel="noreferrer" className={linkAction}>
          <FileText className="size-4" strokeWidth={1.3} /> Hoja de preparación
        </a>
        {p.labelUrl && (
          <a href={relativeLabel(p.labelUrl)} target="_blank" rel="noreferrer" className={linkAction}>
            <Tag className="size-4" strokeWidth={1.3} /> Etiqueta
          </a>
        )}
      </div>
    </div>
  );
}
