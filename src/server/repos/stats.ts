/** Estadísticas del dashboard. Ingresos y pedidos cuentan solo ventas cobradas; días en America/Santiago. */
import { table } from "@/server/aws";
import { postgres } from "@/server/postgres";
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

  // Con PostgreSQL (Kilby) los pedidos del rango y las fechas de alta de las clientas salen de `store.*`.
  const usePostgres = Boolean(process.env.DATABASE_URL);
  const ordersInRange: Promise<Order[][]> = usePostgres
    ? postgres()
        .query("SELECT document FROM store.orders WHERE document->>'createdAt' BETWEEN $1 AND $2", [lower.toISOString(), upper.toISOString()])
        .then(({ rows }) => [rows.map((row) => row.document as Order)])
    : Promise.all(
        ORDER_STATUSES.map((status) =>
          queryAll<Order>({
            TableName: table("orders"),
            IndexName: "byStatus",
            KeyConditionExpression: "#s = :s AND createdAt BETWEEN :a AND :b",
            ExpressionAttributeNames: { "#s": "status" },
            ExpressionAttributeValues: { ":s": status, ":a": lower.toISOString(), ":b": upper.toISOString() },
          }),
        ),
      );
  const customerDates: Promise<Pick<Customer, "createdAt">[]> = usePostgres
    ? postgres()
        .query("SELECT document->>'createdAt' AS \"createdAt\" FROM store.customers")
        .then(({ rows }) => rows as Pick<Customer, "createdAt">[])
    : scanAll<Pick<Customer, "createdAt">>({ TableName: table("customers"), ProjectionExpression: "createdAt" });

  const [orderLists, settings, products, subscribers, customers] = await Promise.all([
    ordersInRange,
    getSettings(),
    listProducts({ status: "active" }),
    countSubscribers().catch(() => 0),
    customerDates.catch(() => []),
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
