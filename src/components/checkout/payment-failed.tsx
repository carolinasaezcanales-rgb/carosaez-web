import { connection } from "next/server";
import { PaymentFailedView, type FailureReason } from "@/components/checkout/payment-failed-view";
import { canViewOrder } from "@/server/payments/access";
import { isOrderNumber } from "@/server/payments/flow";
import { getOrder } from "@/server/repos/orders";

const reasons: FailureReason[] = ["anulado", "timeout", "rechazado", "expirado", "verificando", "error"];
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Solo muestra el botón de reintento si el pedido es de este navegador / de la clienta logueada. */
export async function PaymentFailedLoader({
  searchParams,
}: {
  searchParams: Promise<{ pedido?: string | string[]; motivo?: string | string[] }>;
}) {
  // Datos por petición (DynamoDB, cookies): nunca se prerenderiza.
  await connection();
  const params = await searchParams;
  const motivo = first(params.motivo) as FailureReason;
  const reason: FailureReason = reasons.includes(motivo) ? motivo : "error";
  const number = first(params.pedido)?.trim().toUpperCase();

  let orderNumber: string | undefined;
  let gateway: string | undefined;
  if (isOrderNumber(number)) {
    const order = await getOrder(number);
    if (order && (order.payment.provider === "webpay" || order.payment.provider === "mercadopago") && (await canViewOrder(order))) {
      gateway = order.payment.provider === "mercadopago" ? "Mercado Pago" : "Webpay";
      // Si el pedido ya se pagó (p. ej. recarga tardía), no corresponde reintentar.
      if (order.status === "paid") orderNumber = undefined;
      else orderNumber = order.orderNumber;
    }
  }
  return <PaymentFailedView reason={reason} orderNumber={orderNumber} gateway={gateway} />;
}
