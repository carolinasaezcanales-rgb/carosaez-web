import type { PoolClient } from "pg";
import type { OrderLine } from "../types";
import { groupStock } from "./domain";
import { NotFoundError, OutOfStockError, type StockShortage } from "./errors";

export async function updateOrderStock(client: PoolClient, lines: OrderLine[], reserve: boolean) {
  const grouped = groupStock(lines);
  const shortages: StockShortage[] = [];
  // All checkouts lock products in the same order, even when carts differ.
  for (const slug of [...grouped.keys()].sort()) {
    const { rows } = await client.query("SELECT document FROM store.products WHERE slug = $1 FOR UPDATE", [slug]);
    const product = rows[0]?.document;
    if (!reserve && !product) throw new NotFoundError(slug);
    for (const [option, requested] of grouped.get(slug)!) {
      const available = product?.status === "active" ? Number(product.stockByOption?.[option] ?? 0) : 0;
      if (reserve && available < requested) {
        shortages.push({ slug, option: option === "_" ? undefined : option, requested, available });
      } else {
        await client.query("SELECT store.adjust_stock($1, $2, $3)", [slug, option, reserve ? -requested : requested]);
      }
    }
  }
  if (shortages.length) throw new OutOfStockError(shortages);
}
