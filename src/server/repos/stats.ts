/** Estadísticas del dashboard. Ingresos y pedidos cuentan solo ventas cobradas; días en America/Santiago. */
import { table } from "@/server/aws";
import type { Customer, Order } from "../types";
import { ORDER_STATUSES, findLowStock, santiagoDay, summarizeOrders, toDayKey, type DashboardStats } from "./domain";
import { listProducts } from "./products";
import { getSettings } from "./settings";
import { countSubscribers } from "./subscribers";
import { queryAll, scanAll } from "./util";

export type { DashboardStats };

/** Rango como días "YYYY-MM-DD" (zona Santiago) o instantes ISO; ambos extremos inclusivos. */
export async function getDashboardStats(range: { from: string; to: string }): Promise<DashboardStats> {
  const fromDay = toDayKey(range.from);
  const toDay = toDayKey(range.to);
  // Cotas ISO amplias (±2 días) para cubrir cualquier desfase de huso; el filtro fino es por día de Santiago.
  const lower = new Date(`${fromDay}T00:00:00Z`);
  lower.setUTCDate(lower.getUTCDate() - 2);
  const upper = new Date(`${toDay}T23:59:59Z`);
  upper.setUTCDate(upper.getUTCDate() + 2);

  const [orderLists, settings, products, subscribers, customers] = await Promise.all([
    Promise.all(
      ORDER_STATUSES.map((status) =>
        queryAll<Order>({
          TableName: table("orders"),
          IndexName: "byStatus",
          KeyConditionExpression: "#s = :s AND createdAt BETWEEN :a AND :b",
          ExpressionAttributeNames: { "#s": "status" },
          ExpressionAttributeValues: { ":s": status, ":a": lower.toISOString(), ":b": upper.toISOString() },
        }),
      ),
    ),
    getSettings(),
    listProducts({ status: "active" }),
    countSubscribers().catch(() => 0),
    scanAll<Pick<Customer, "createdAt">>({ TableName: table("customers"), ProjectionExpression: "createdAt" }).catch(() => []),
  ]);

  const summary = summarizeOrders(orderLists.flat(), { from: fromDay, to: toDay });
  const newCustomers = customers.filter((c) => c.createdAt && santiagoDay(c.createdAt) >= fromDay && santiagoDay(c.createdAt) <= toDay).length;

  return {
    ...summary,
    newCustomers,
    subscribers,
    lowStock: findLowStock(products, settings.lowStockThreshold),
  };
}
