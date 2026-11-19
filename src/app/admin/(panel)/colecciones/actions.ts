"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { categories, collections } from "@/lib/catalog";
import type { ActionResult } from "@/components/admin/catalog/product-schema";
import { flattenIssues } from "@/components/admin/catalog/product-schema";
import { logAudit } from "@/components/admin/catalog/server/audit";
import { getCollectionOverrides, saveCollectionOverrides } from "@/components/admin/catalog/server/collection-store";
import { requireAdmin } from "@/server/auth/admin";

const imageKey = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || /^media:products\/\d{4}\/[0-9a-f-]{36}\.(jpg|png|webp|avif)$/.test(v), "Imagen inválida");

const collectionSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre").max(60, "Máximo 60 caracteres"),
  eyebrow: z.string().trim().max(60, "Máximo 60 caracteres"),
  tagline: z.string().trim().max(140, "Máximo 140 caracteres"),
  description: z.string().trim().max(600, "Máximo 600 caracteres"),
  story: z.string().trim().max(1200, "Máximo 1.200 caracteres"),
  image: imageKey,
});
const categorySchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre").max(60, "Máximo 60 caracteres"),
  description: z.string().trim().max(300, "Máximo 300 caracteres"),
  image: imageKey,
});

export type CollectionFormInput = z.input<typeof collectionSchema>;
export type CategoryFormInput = z.input<typeof categorySchema>;

/** Guarda la edición de una colección o categoría. Valores iguales al original se descartan (el original manda). */
export async function saveCollectionAction(
  kind: "collection" | "category",
  slug: string,
  input: CollectionFormInput | CategoryFormInput,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const base = kind === "collection" ? collections.find((c) => c.slug === slug) : categories.find((c) => c.slug === slug);
  if (!base) return { ok: false, message: "No existe esa colección." };
  const parsed = (kind === "collection" ? collectionSchema : categorySchema).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Revisa los campos marcados.", errors: flattenIssues(parsed.error) };

  const current = await getCollectionOverrides();
  const diff: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed.data)) {
    const original = k === "image" ? "" : String((base as unknown as Record<string, unknown>)[k] ?? "");
    if (v !== original) diff[k] = v as string;
  }
  const next = { ...current, collections: { ...current.collections }, categories: { ...current.categories } };
  if (Object.keys(diff).length === 0) delete next[kind === "collection" ? "collections" : "categories"][slug];
  else next[kind === "collection" ? "collections" : "categories"][slug] = diff;

  try {
    await saveCollectionOverrides(next, admin.email);
  } catch (error) {
    console.error("[admin] saveCollection", error);
    return { ok: false, message: "No pudimos guardar los cambios." };
  }
  updateTag("catalog");
  updateTag(`collection:${slug}`);
  await logAudit(admin.email, "collection.save", kind, slug, { fields: Object.keys(diff) });
  return { ok: true };
}

export async function resetCollectionAction(kind: "collection" | "category", slug: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const current = await getCollectionOverrides();
  const key = kind === "collection" ? "collections" : "categories";
  if (!(slug in current[key])) return { ok: true };
  const next = { ...current, [key]: { ...current[key] } };
  delete (next[key] as Record<string, unknown>)[slug];
  await saveCollectionOverrides(next, admin.email);
  updateTag("catalog");
  updateTag(`collection:${slug}`);
  await logAudit(admin.email, "collection.reset", kind, slug);
  return { ok: true };
}
