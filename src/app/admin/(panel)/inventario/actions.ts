"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { STOCK_REASONS } from "@/components/admin/catalog/inventory-rules";
import type { ActionResult } from "@/components/admin/catalog/product-schema";
import { adjustStockSafe } from "@/components/admin/catalog/server/stock";
import { requireAdmin } from "@/server/auth/admin";
import { RepoError } from "@/server/repos/errors";
import { getProduct } from "@/server/repos/products";


const adjustSchema = z.object({
  slug: z.string().min(1).max(80),
  option: z.string().min(1).max(40),
  mode: z.enum(["delta", "set"]),
  value: z.number().int().min(-100_000).max(100_000),
  reason: z.enum(STOCK_REASONS),
  note: z.string().trim().max(160).optional(),
});

function refresh(slug: string) {
  updateTag("products");
  updateTag(`product:${slug}`);
}

const reasonText = (reason: string, note?: string) => (note ? `${reason}: ${note}` : reason);

/** Ajusta el stock de una opción: sumando/restando (`delta`) o fijando el total (`set`). */
export async function adjustStockAction(input: z.input<typeof adjustSchema>): Promise<ActionResult<{ stock: number }>> {
  const admin = await requireAdmin();
  const parsed = adjustSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  const { slug, option, mode, value, reason, note } = parsed.data;

  const product = await getProduct(slug);
  if (!product) return { ok: false, message: "El producto ya no existe." };
  if (option !== "_" && !product.option?.values.includes(option)) return { ok: false, message: "Esa opción no existe en el producto." };
  const current = product.stockByOption[option] ?? 0;
  const delta = mode === "set" ? value - current : value;
  if (current + delta < 0) return { ok: false, message: `El stock no puede quedar bajo cero (hay ${current}).` };
  if (delta === 0) return { ok: true, stock: current };
  try {
    const stock = await adjustStockSafe(slug, option, delta, admin.email, reasonText(reason, note));
    refresh(slug);
    return { ok: true, stock };
  } catch (error) {
    if (error instanceof RepoError) return { ok: false, message: error.message };
    console.error("[admin] adjustStock", error);
    return { ok: false, message: "No pudimos ajustar el stock." };
  }
}

const importSchema = z.array(z.object({ slug: z.string(), option: z.string(), stock: z.number().int().min(0).max(100_000) })).min(1).max(2000);

/** Aplica una importación de stock: fija el stock de cada (producto, opción) al valor indicado. */
export async function importStockAction(
  rows: z.input<typeof importSchema>,
  note?: string,
): Promise<ActionResult<{ applied: number; skipped: number; failed: { slug: string; option: string; message: string }[] }>> {
  const admin = await requireAdmin();
  const parsed = importSchema.safeParse(rows);
  if (!parsed.success) return { ok: false, message: "El archivo no tiene filas válidas." };

  let applied = 0;
  let skipped = 0;
  const failed: { slug: string; option: string; message: string }[] = [];
  const cache = new Map<string, Awaited<ReturnType<typeof getProduct>>>();
  const touched = new Set<string>();

  for (const row of parsed.data) {
    let product = cache.get(row.slug);
    if (product === undefined) {
      product = await getProduct(row.slug);
      cache.set(row.slug, product);
    }
    if (!product) {
      failed.push({ ...row, message: "Producto desconocido" });
      continue;
    }
    if (row.option !== "_" && !product.option?.values.includes(row.option)) {
      failed.push({ ...row, message: "Opción desconocida" });
      continue;
    }
    const current = product.stockByOption[row.option] ?? 0;
    const delta = row.stock - current;
    if (delta === 0) {
      skipped++;
      continue;
    }
    try {
      await adjustStockSafe(row.slug, row.option, delta, admin.email, reasonText("Importación CSV", note));
      applied++;
      touched.add(row.slug);
    } catch (error) {
      failed.push({ ...row, message: error instanceof Error ? error.message : "Error" });
    }
  }
  for (const slug of touched) refresh(slug);
  return { ok: true, applied, skipped, failed };
}
