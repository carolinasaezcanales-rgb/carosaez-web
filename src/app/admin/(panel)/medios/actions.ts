"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { MEDIA_MAX_BYTES, MEDIA_TYPES } from "@/components/admin/catalog/media-rules";
import type { MediaRecord, MediaView } from "@/components/admin/catalog/media-types";
import type { ActionResult } from "@/components/admin/catalog/product-schema";
import { logAudit } from "@/components/admin/catalog/server/audit";
import { mediaPublicUrl, MEDIA_KEY_PATTERN } from "@/components/admin/catalog/server/media-keys";
import {
  deleteMediaRecord,
  getMediaRecord,
  headMediaObject,
  listMediaRecords,
  putMedia,
  setMediaAlt,
} from "@/components/admin/catalog/server/media-store";
import { getCollectionOverrides } from "@/components/admin/catalog/server/collection-store";
import { requireAdmin } from "@/server/auth/admin";
import { listProducts } from "@/server/repos/products";

const registerSchema = z.object({
  key: z.string().regex(MEDIA_KEY_PATTERN, "Clave de imagen inválida"),
  filename: z.string().trim().max(200).default("imagen"),
  width: z.number().int().positive().max(20000).optional(),
  height: z.number().int().positive().max(20000).optional(),
  alt: z.string().trim().max(160).optional(),
});

/** Registra una imagen ya subida a S3 (comprueba que exista y que cumpla las reglas). */
export async function registerMediaAction(input: z.input<typeof registerSchema>): Promise<ActionResult<{ media: MediaView }>> {
  const admin = await requireAdmin();
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  const d = parsed.data;

  let head: { size: number; contentType: string };
  try {
    head = await headMediaObject(d.key);
  } catch {
    return { ok: false, message: "No encontramos el archivo subido. Inténtalo otra vez." };
  }
  if (!MEDIA_TYPES[head.contentType] || head.size > MEDIA_MAX_BYTES || head.size <= 0) {
    return { ok: false, message: "El archivo subido no cumple las reglas de formato o tamaño." };
  }
  const record: MediaRecord = {
    key: d.key,
    filename: d.filename,
    contentType: head.contentType,
    size: head.size,
    ...(d.width ? { width: d.width } : {}),
    ...(d.height ? { height: d.height } : {}),
    ...(d.alt ? { alt: d.alt } : {}),
    uploadedAt: new Date().toISOString(),
    uploadedBy: admin.email,
  };
  await putMedia(record);
  await logAudit(admin.email, "media.upload", "media", d.key, { filename: d.filename, size: head.size });
  return { ok: true, media: { ...record, url: mediaPublicUrl(record.key), imageKey: `media:${record.key}`, usedBy: [] } };
}

async function usageMap() {
  const [products, overrides] = await Promise.all([listProducts({ status: "all" }), getCollectionOverrides()]);
  const map = new Map<string, MediaView["usedBy"]>();
  const add = (key: string, entry: MediaView["usedBy"][number]) => {
    const list = map.get(key) ?? [];
    list.push(entry);
    map.set(key, list);
  };
  for (const p of products) {
    for (const img of p.images) {
      if (img.startsWith("media:")) add(img.slice(6), { type: "product", id: p.slug, label: p.name });
    }
  }
  for (const [slug, o] of Object.entries(overrides.collections)) {
    if (o.image?.startsWith("media:")) add(o.image.slice(6), { type: "collection", id: slug, label: `Colección ${o.name ?? slug}` });
  }
  for (const [slug, o] of Object.entries(overrides.categories)) {
    if (o.image?.startsWith("media:")) add(o.image.slice(6), { type: "collection", id: slug, label: `Categoría ${o.name ?? slug}` });
  }
  return map;
}

export async function listMediaAction(): Promise<ActionResult<{ items: MediaView[] }>> {
  await requireAdmin();
  const [records, usage] = await Promise.all([listMediaRecords(), usageMap()]);
  return {
    ok: true,
    items: records.map((r) => ({
      ...r,
      url: mediaPublicUrl(r.key),
      imageKey: `media:${r.key}`,
      usedBy: usage.get(r.key) ?? [],
    })),
  };
}

export async function updateMediaAltAction(key: string, alt: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!MEDIA_KEY_PATTERN.test(key)) return { ok: false, message: "Clave inválida." };
  if (alt.length > 160) return { ok: false, message: "Máximo 160 caracteres." };
  try {
    await setMediaAlt(key, alt.trim());
  } catch {
    return { ok: false, message: "No encontramos esa imagen." };
  }
  await logAudit(admin.email, "media.alt", "media", key);
  return { ok: true };
}

/** Borra la imagen de la biblioteca y de S3, solo si ningún producto o colección la usa. */
export async function deleteMediaAction(key: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!MEDIA_KEY_PATTERN.test(key)) return { ok: false, message: "Clave inválida." };
  const used = (await usageMap()).get(key) ?? [];
  if (used.length > 0) {
    return {
      ok: false,
      message: `No se puede borrar: se usa en ${used.map((u) => u.label).slice(0, 3).join(", ")}${used.length > 3 ? "…" : ""}.`,
    };
  }
  if (!(await getMediaRecord(key))) return { ok: false, message: "La imagen ya no existe." };
  try {
    await deleteMediaRecord(key);
  } catch (error) {
    console.error("[admin] deleteMedia", error);
    return { ok: false, message: "No pudimos borrar la imagen." };
  }
  updateTag("products");
  await logAudit(admin.email, "media.delete", "media", key);
  return { ok: true };
}
