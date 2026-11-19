/** Lectura de pedidos para el admin (servidor). Memoizada por petición. */
import { cache } from "react";
import { listOrders } from "@/server/repos/orders";
import type { Order, OrderStatus } from "@/server/types";

/** Los pedidos más recientes (hasta `max`). Volumen de una tienda pequeña: suficiente y simple. */
export const loadRecentOrders = cache(async (max = 1000): Promise<Order[]> => {
  const out: Order[] = [];
  let cursor: string | undefined;
  for (let guard = 0; guard < 10 && out.length < max; guard++) {
    const page = await listOrders({ limit: 200, cursor });
    out.push(...page.items);
    cursor = page.cursor;
    if (!cursor) break;
  }
  return out;
});

export const loadOrdersByStatus = cache(async (status: OrderStatus, limit = 100): Promise<Order[]> => {
  const out: Order[] = [];
  let cursor: string | undefined;
  for (let guard = 0; guard < 5 && out.length < limit; guard++) {
    const page = await listOrders({ status, limit: Math.min(200, limit), cursor });
    out.push(...page.items);
    cursor = page.cursor;
    if (!cursor) break;
  }
  return out;
});

export const customerName = (o: Pick<Order, "customer">) =>
  `${o.customer.firstName} ${o.customer.lastName}`.trim() || o.customer.email;

export const orderItemCount = (o: Pick<Order, "lines">) => o.lines.reduce((n, l) => n + l.quantity, 0);
