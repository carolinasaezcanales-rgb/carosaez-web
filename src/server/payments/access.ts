/**
 * Quién puede ver un pedido: el navegador que lo creó/pagó (cookie firmada `cs_last_order`)
 * o la clienta logueada dueña del pedido. Nunca por solo conocer el número.
 */
import { cookies } from "next/headers";
import { getCustomerSession } from "@/server/auth/customer";
import { LAST_ORDER_COOKIE, readLastOrder } from "@/server/payments/session";
import type { Order } from "@/server/types";

export async function canViewOrder(order: Pick<Order, "orderNumber" | "customer">): Promise<boolean> {
  const jar = await cookies();
  if (readLastOrder(jar.get(LAST_ORDER_COOKIE)?.value) === order.orderNumber) return true;
  try {
    const session = await getCustomerSession();
    return Boolean(session && session.email.toLowerCase() === order.customer.email.toLowerCase());
  } catch {
    return false;
  }
}
