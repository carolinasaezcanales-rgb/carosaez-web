import { redirect } from "next/navigation";
import { connection } from "next/server";
import { NoOrder } from "@/components/checkout/no-order";
import { OrderConfirmation } from "@/components/checkout/order-confirmation";
import { toPublicOrder } from "@/components/checkout/public-order";
import { getCustomerSession } from "@/server/auth/customer";
import { canViewOrder } from "@/server/payments/access";
import { isOrderNumber } from "@/server/payments/flow";
import { getOrder } from "@/server/repos/orders";
import { getSettings } from "@/server/repos/settings";
import { publicShipment } from "@/server/shipping/public-status";

/**
 * Lee el pedido en el servidor. Solo lo muestra a quien lo creó (cookie firmada) o a su dueña logueada;
 * en cualquier otro caso responde igual que si no existiera (no revela si el número existe).
 */
export async function ConfirmationLoader({ searchParams }: { searchParams: Promise<{ pedido?: string | string[] }> }) {
  // Datos por petición (DynamoDB, cookies): nunca se prerenderiza.
  await connection();
  const raw = (await searchParams).pedido;
  const orderNumber = (Array.isArray(raw) ? raw[0] : raw)?.trim().toUpperCase();
  if (!isOrderNumber(orderNumber)) return <NoOrder />;

  const order = await getOrder(orderNumber);
  if (!order || !(await canViewOrder(order))) return <NoOrder />;

  if (order.payment.provider === "webpay" || order.payment.provider === "mercadopago") {
    if (order.status === "payment_failed") redirect(`/checkout/pago-fallido?pedido=${orderNumber}&motivo=rechazado`);
    if (order.status === "pending_payment") redirect(`/checkout/pago-fallido?pedido=${orderNumber}&motivo=verificando`);
  }

  const [settings, session] = await Promise.all([
    order.payment.provider === "transferencia" ? getSettings() : null,
    getCustomerSession().catch(() => null),
  ]);

  return (
    <OrderConfirmation order={toPublicOrder(order, publicShipment(order))} bank={settings?.bankTransfer} offerAccount={!session} />
  );
}
