"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { logAudit } from "@/components/admin/catalog/server/audit";
import type { ActionResult } from "@/components/admin/catalog/product-schema";
import { suggestPrice, pricingParamsSchema, resolvePricing, type PricingParams } from "@/lib/pricing";
import { toComparables } from "@/server/admin/pricing";
import { requireAdmin } from "@/server/auth/admin";
import { getProduct, listProducts, saveProduct } from "@/server/repos/products";
import { getSettings, saveSettings } from "@/server/repos/settings";

function refresh(slug?: string) {
  updateTag("products");
  if (slug) updateTag(`product:${slug}`);
  updateTag("catalog");
}

const slugSchema = z.string().min(1).max(80);
const costSchema = z.number().int("El costo debe ser un número entero").min(0, "El costo no puede ser negativo").max(100_000_000, "El costo es demasiado alto");

/** Fija (o quita, con `null`) el costo unitario sin IVA de un producto. No toca el precio. */
export async function setCostAction(slug: string, cost: number | null): Promise<ActionResult<{ costPrice: number | null }>> {
  const admin = await requireAdmin();
  const s = slugSchema.safeParse(slug);
  const c = cost === null ? { success: true as const, data: null } : costSchema.safeParse(cost);
  if (!s.success || !c.success) return { ok: false, message: (!c.success && c.error.issues[0]?.message) || "Datos inválidos." };
  const product = await getProduct(s.data);
  if (!product) return { ok: false, message: "El producto ya no existe." };
  const next = { ...product };
  const value = c.data && c.data > 0 ? c.data : null;
  if (value === null) delete next.costPrice;
  else next.costPrice = value;
  if ((product.costPrice ?? null) === value) return { ok: true, costPrice: value };
  try {
    await saveProduct(next, admin.email);
  } catch (error) {
    console.error("[admin] setCost", error);
    return { ok: false, message: "No pudimos guardar el costo." };
  }
  await logAudit(admin.email, "cost.set", "product", s.data, { from: product.costPrice ?? null, to: value });
  refresh(s.data);
  return { ok: true, costPrice: value };
}

const importSchema = z.array(z.object({ slug: slugSchema, cost: costSchema.nullable() })).min(1).max(1000);

/** Importación de costos (CSV slug,costo): fija el costo de cada producto indicado. */
export async function importCostsAction(
  rows: z.input<typeof importSchema>,
): Promise<ActionResult<{ applied: number; unchanged: number; failed: { slug: string; message: string }[] }>> {
  const admin = await requireAdmin();
  const parsed = importSchema.safeParse(rows);
  if (!parsed.success) return { ok: false, message: "El archivo no tiene filas válidas." };
  let applied = 0;
  let unchanged = 0;
  const failed: { slug: string; message: string }[] = [];
  for (const row of parsed.data) {
    const product = await getProduct(row.slug);
    if (!product) {
      failed.push({ slug: row.slug, message: "Producto desconocido" });
      continue;
    }
    const value = row.cost && row.cost > 0 ? row.cost : null;
    if ((product.costPrice ?? null) === value) {
      unchanged++;
      continue;
    }
    const next = { ...product };
    if (value === null) delete next.costPrice;
    else next.costPrice = value;
    try {
      await saveProduct(next, admin.email);
      await logAudit(admin.email, "cost.set", "product", row.slug, { from: product.costPrice ?? null, to: value, via: "csv" });
      applied++;
      updateTag(`product:${row.slug}`);
    } catch (error) {
      console.error("[admin] importCosts", row.slug, error);
      failed.push({ slug: row.slug, message: "No se pudo guardar" });
    }
  }
  refresh();
  return { ok: true, applied, unchanged, failed };
}

const applySchema = z
  .array(
    z.object({
      slug: slugSchema,
      price: z.number().int().min(1, "El precio debe ser mayor que cero").max(100_000_000),
      /** Precio que la persona vio en pantalla: si cambió mientras tanto, no se pisa. */
      expectedPrice: z.number().int().min(0).max(100_000_000),
    }),
  )
  .min(1)
  .max(200);

/**
 * Aplica precios YA confirmados por la persona (nunca se llama solo). Cada cambio se guarda con `saveProduct`
 * (que revalida el catálogo) y deja una entrada de auditoría `price.apply` con antes, después y la sugerencia vigente.
 */
export async function applyPricesAction(
  changes: z.input<typeof applySchema>,
): Promise<ActionResult<{ applied: { slug: string; price: number }[]; failed: { slug: string; message: string }[] }>> {
  const admin = await requireAdmin();
  const parsed = applySchema.safeParse(changes);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Datos inválidos." };

  const [settings, all] = await Promise.all([getSettings(), listProducts({ status: "all" })]);
  const params = settings.pricing as PricingParams;
  const comparables = toComparables(all);

  const applied: { slug: string; price: number }[] = [];
  const failed: { slug: string; message: string }[] = [];
  for (const change of parsed.data) {
    const product = await getProduct(change.slug);
    if (!product) {
      failed.push({ slug: change.slug, message: "El producto ya no existe." });
      continue;
    }
    if (product.price !== change.expectedPrice) {
      failed.push({ slug: change.slug, message: "El precio cambió mientras revisabas. Recarga la página." });
      continue;
    }
    if (product.compareAtPrice != null && product.compareAtPrice <= change.price) {
      failed.push({ slug: change.slug, message: "Quedaría igual o sobre el precio comparativo: edítalo en la ficha." });
      continue;
    }
    const suggestion = suggestPrice(
      { slug: product.slug, category: product.category, material: product.material, weightGrams: product.weightGrams, price: product.price, costPrice: product.costPrice },
      params,
      comparables,
    );
    if (suggestion.costWithVat !== undefined && change.price < suggestion.costWithVat) {
      failed.push({ slug: change.slug, message: "Quedaría bajo el costo con IVA." });
      continue;
    }
    try {
      await saveProduct({ ...product, price: change.price }, admin.email);
    } catch (error) {
      console.error("[admin] applyPrices", change.slug, error);
      failed.push({ slug: change.slug, message: "No se pudo guardar." });
      continue;
    }
    await logAudit(admin.email, "price.apply", "product", change.slug, {
      from: product.price,
      to: change.price,
      suggested: suggestion.suggested,
      minimum: suggestion.minimum,
      mode: suggestion.mode,
      confidence: suggestion.confidence,
    });
    applied.push({ slug: change.slug, price: change.price });
    updateTag(`product:${change.slug}`);
  }
  refresh();
  return { ok: true, applied, failed };
}

/** Guarda la política de precios y la marca como revisada (sube la confianza de las sugerencias con costo). */
export async function savePricingPolicyAction(input: PricingParams): Promise<ActionResult<{ pricing: PricingParams }>> {
  const admin = await requireAdmin();
  const parsed = pricingParamsSchema.safeParse({ ...input, reviewed: true });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[issue.path.join(".") || "_"] ??= issue.message;
    return { ok: false, message: "Revisa los campos marcados.", errors };
  }
  const pricing = resolvePricing(parsed.data);
  try {
    const current = await getSettings();
    await saveSettings({ ...current, pricing }, admin.email);
  } catch (error) {
    console.error("[admin] savePricingPolicy", error);
    return { ok: false, message: error instanceof Error ? error.message : "No pudimos guardar la política." };
  }
  await logAudit(admin.email, "pricing.policy", "settings", "store", { targetMargin: pricing.targetMargin, minMargin: pricing.minMargin });
  updateTag("settings");
  updateTag("products");
  return { ok: true, pricing };
}
