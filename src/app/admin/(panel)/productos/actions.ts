"use server";

import { updateTag } from "next/cache";
import { categories, collections, materials } from "@/lib/catalog";
import { assignCodes } from "@/lib/identifiers";
import { requireAdmin } from "@/server/auth/admin";
import { adjustStockSafe } from "@/components/admin/catalog/server/stock";
import { deleteProduct, getProduct, listProducts, saveProduct } from "@/server/repos/products";
import { getSettings } from "@/server/repos/settings";
import type { StoredProduct } from "@/server/types";
import {
  flattenIssues,
  productInputSchema,
  SLUG_PATTERN,
  type ActionResult,
  type ProductInput,
} from "@/components/admin/catalog/product-schema";

const choices = {
  categories: categories.map((c) => c.slug as string),
  collections: collections.map((c) => c.slug as string),
  materials: materials.map((m) => m.slug as string),
};

function refresh(slug: string) {
  updateTag("products");
  updateTag(`product:${slug}`);
  updateTag("catalog");
}

async function nextProductId() {
  const all = await listProducts({ status: "all" });
  const max = all.reduce((m, p) => {
    const n = Number(/^cs-(\d+)$/.exec(p.id)?.[1] ?? 0);
    return Math.max(m, n);
  }, 0);
  return `cs-${String(max + 1).padStart(3, "0")}`;
}

/**
 * Stock resultante. En edición se conserva el stock actual de la base (otro pedido pudo reservar
 * unidades mientras editabas) y los cambios del formulario se aplican después como ajustes atómicos.
 */
function stockMap(input: ProductInput, current: Record<string, number> | undefined) {
  const keys = input.option ? input.option.values : ["_"];
  return Object.fromEntries(keys.map((k) => [k, current && k in current ? current[k] : (input.stock[k] ?? 0)]));
}

/** Crea o actualiza un producto. En edición el slug no cambia (es la clave y la URL pública). */
export async function saveProductAction(
  input: ProductInput,
  mode: "create" | "update",
  /** Stock tal como estaba al abrir el editor (para aplicar solo lo que cambió). */
  baseStock?: Record<string, number>,
): Promise<ActionResult<{ slug: string }>> {
  const admin = await requireAdmin();
  const parsed = productInputSchema(choices).safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Revisa los campos marcados.", errors: flattenIssues(parsed.error) };
  }
  const data = parsed.data;
  const existing = await getProduct(data.slug);

  if (mode === "create" && existing) {
    return { ok: false, message: "Ya existe un producto con ese slug.", errors: { slug: "Ese slug ya está en uso" } };
  }
  if (mode === "update" && !existing) {
    return { ok: false, message: "El producto ya no existe. Recarga la página." };
  }

  const imageAlts: Record<string, string> = {};
  for (const img of data.images) if (img.alt) imageAlts[img.key] = img.alt;

  // SKU y EAN-13 propios: se conservan los existentes, se validan los escritos a mano y se asignan los que falten.
  const [all, settings] = await Promise.all([listProducts({ status: "all" }), getSettings()]);
  const others = all.filter((p) => p.slug !== data.slug);
  const taken = (field: "sku" | "ean", value: string) =>
    others.some((p) => p[field] === value || Object.values(p.variantCodes ?? {}).some((v) => v[field] === value));
  if (data.sku && taken("sku", data.sku)) {
    return { ok: false, message: "Ese SKU ya lo usa otro producto.", errors: { sku: "Ya está en uso" } };
  }
  if (data.ean && !data.option && taken("ean", data.ean)) {
    return { ok: false, message: "Ese EAN ya lo usa otro producto.", errors: { ean: "Ya está en uso" } };
  }
  const codes = assignCodes(
    {
      slug: data.slug,
      category: data.category,
      sku: data.sku || existing?.sku,
      ean: data.ean || existing?.ean,
      option: data.option,
      variantCodes: existing?.variantCodes,
    },
    others,
    settings.gs1Prefix,
  );

  const product: StoredProduct = {
    slug: data.slug,
    id: existing?.id ?? (await nextProductId()),
    sku: codes.sku,
    ...(codes.ean ? { ean: codes.ean } : {}),
    ...(codes.variantCodes ? { variantCodes: codes.variantCodes } : {}),
    ...(data.supplierCode ? { supplierCode: data.supplierCode } : {}),
    name: data.name,
    tagline: data.tagline,
    description: data.description,
    price: data.price,
    ...(data.compareAtPrice != null ? { compareAtPrice: data.compareAtPrice } : {}),
    // costPrice 0 equivale a «sin costo»: no se persiste.
    ...(data.costPrice ? { costPrice: data.costPrice } : {}),
    category: data.category,
    collection: data.collection,
    material: data.material,
    tone: data.tone,
    images: data.images.map((i) => i.key),
    imageAlts,
    ...(data.option ? { option: data.option } : {}),
    stockByOption: stockMap(data, existing?.stockByOption),
    weightGrams: data.weightGrams,
    ...(data.dimensions ? { dimensionsCm: data.dimensions } : {}),
    details: data.details,
    badges: data.badges,
    rating: data.rating,
    reviewCount: data.reviewCount,
    featured: data.featured,
    status: data.status,
    releasedAt: data.releasedAt,
    updatedAt: new Date().toISOString(),
  };

  try {
    await saveProduct(product, admin.email);
  } catch (error) {
    console.error("[admin] saveProduct", error);
    return { ok: false, message: "No pudimos guardar el producto. Inténtalo de nuevo en unos segundos." };
  }
  if (mode === "update" && baseStock && existing) {
    for (const key of Object.keys(product.stockByOption)) {
      if (!(key in existing.stockByOption) || !(key in baseStock)) continue;
      const delta = (data.stock[key] ?? 0) - baseStock[key];
      if (delta === 0) continue;
      try {
        await adjustStockSafe(product.slug, key, delta, admin.email, "Edición de ficha");
      } catch (error) {
        refresh(product.slug);
        return {
          ok: false,
          message: `Guardamos la ficha, pero el stock de «${key === "_" ? product.name : key}» no pudo ajustarse: ${error instanceof Error ? error.message : "error"}. Recarga para ver el valor actual.`,
        };
      }
    }
  }
  refresh(product.slug);
  return { ok: true, slug: product.slug };
}

/** Edición en línea desde la lista: precio, estado y (si no tiene opciones) stock. */
export async function quickUpdateAction(
  slug: string,
  patch: { price?: number; status?: StoredProduct["status"]; stock?: number },
): Promise<ActionResult<{ product: Pick<StoredProduct, "slug" | "price" | "status" | "stockByOption"> }>> {
  const admin = await requireAdmin();
  const product = await getProduct(slug);
  if (!product) return { ok: false, message: "El producto ya no existe." };

  const next: StoredProduct = { ...product };
  if (patch.price !== undefined) {
    if (!Number.isInteger(patch.price) || patch.price < 0 || patch.price > 100_000_000) {
      return { ok: false, message: "El precio debe ser un monto entero en pesos." };
    }
    if (next.compareAtPrice != null && next.compareAtPrice <= patch.price) {
      return { ok: false, message: "El precio debe ser menor que el precio comparativo. Edítalo en la ficha." };
    }
    next.price = patch.price;
  }
  if (patch.status !== undefined) {
    if (!["active", "draft", "archived"].includes(patch.status)) return { ok: false, message: "Estado inválido." };
    if (patch.status === "active" && (next.images.length === 0 || next.price < 1)) {
      return { ok: false, message: "Para activarlo necesita precio e imagen. Complétalo en la ficha." };
    }
    next.status = patch.status;
  }

  try {
    if (patch.price !== undefined || patch.status !== undefined) {
      next.updatedAt = new Date().toISOString();
      await saveProduct(next, admin.email);
    }
    if (patch.stock !== undefined) {
      if (product.option) return { ok: false, message: "Este producto tiene opciones: ajusta el stock en Inventario." };
      if (!Number.isInteger(patch.stock) || patch.stock < 0 || patch.stock > 100_000) {
        return { ok: false, message: "El stock debe ser un entero entre 0 y 100.000." };
      }
      const current = product.stockByOption._ ?? 0;
      if (patch.stock !== current) {
        const value = await adjustStockSafe(slug, "_", patch.stock - current, admin.email, "Edición rápida");
        next.stockByOption = { _: value };
          }
    }
  } catch (error) {
    console.error("[admin] quickUpdate", error);
    return { ok: false, message: "No pudimos guardar el cambio." };
  }
  refresh(slug);
  return {
    ok: true,
    product: { slug, price: next.price, status: next.status, stockByOption: next.stockByOption },
  };
}

export async function duplicateProductAction(slug: string): Promise<ActionResult<{ slug: string }>> {
  const admin = await requireAdmin();
  const source = await getProduct(slug);
  if (!source) return { ok: false, message: "El producto ya no existe." };

  let candidate = `${slug}-copia`;
  for (let i = 2; await getProduct(candidate); i++) {
    candidate = `${slug}-copia-${i}`;
    if (i > 50) return { ok: false, message: "Demasiadas copias de este producto." };
  }
  if (!SLUG_PATTERN.test(candidate)) return { ok: false, message: "No se pudo generar un slug válido." };

  const { sku: _sku, ean: _ean, variantCodes: _variantCodes, ...sourceBase } = source;
  const [all, settings] = await Promise.all([listProducts({ status: "all" }), getSettings()]);
  const codes = assignCodes({ slug: candidate, category: source.category, option: source.option }, all, settings.gs1Prefix);
  const copy: StoredProduct = {
    ...sourceBase,
    slug: candidate,
    id: await nextProductId(),
    sku: codes.sku,
    ...(codes.ean ? { ean: codes.ean } : {}),
    ...(codes.variantCodes ? { variantCodes: codes.variantCodes } : {}),
    name: `${source.name} (copia)`,
    status: "draft",
    featured: false,
    updatedAt: new Date().toISOString(),
  };
  try {
    await saveProduct(copy, admin.email);
  } catch (error) {
    console.error("[admin] duplicate", error);
    return { ok: false, message: "No pudimos duplicar el producto." };
  }
  refresh(candidate);
  return { ok: true, slug: candidate };
}

/** Archiva (retira de la tienda sin borrar) o restaura como borrador. */
export async function archiveProductAction(slug: string, archive: boolean): Promise<ActionResult> {
  const admin = await requireAdmin();
  const product = await getProduct(slug);
  if (!product) return { ok: false, message: "El producto ya no existe." };
  try {
    if (archive) await deleteProduct(slug, admin.email);
    else await saveProduct({ ...product, status: "draft", updatedAt: new Date().toISOString() }, admin.email);
  } catch (error) {
    console.error("[admin] archive", error);
    return { ok: false, message: "No pudimos actualizar el producto." };
  }
  refresh(slug);
  return { ok: true };
}
