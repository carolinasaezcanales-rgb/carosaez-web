/**
 * Adaptador StoredProduct (DynamoDB) → Product (vista que usan los componentes).
 * Isomórfico y puro: la base pública de los medios llega como parámetro.
 *
 * Claves de imagen soportadas:
 *  - `static:<archivo>`  foto del repo (src/assets/photos), p. ej. `static:anillo-halo-1.jpg`
 *  - `media:<key>`       archivo subido al bucket (se sirve en `<MEDIA_BASE_URL>/<key>`)
 *  - URL http(s) / ruta absoluta
 */
import type { StaticImageData } from "next/image";
import type { StoredProduct } from "@/server/types";
import { priceInCampaign } from "@/lib/campaign";
import type { Badge, CategorySlug, CollectionSlug, MaterialSlug, Product, ProductImage } from "@/lib/catalog";
import { photos, productPhotoByFile } from "@/lib/images";

const BADGES: readonly Badge[] = ["nuevo", "mas-vendido", "edicion-limitada"];

/** Marcador de posición neutro (crema/arena) mientras cargan las fotos subidas desde el admin. */
const MEDIA_BLUR =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCA4IDEwJz48cmVjdCB3aWR0aD0nOCcgaGVpZ2h0PScxMCcgZmlsbD0nI2VmZTZkOCcvPjwvc3ZnPg==";

export function mediaUrl(key: string, mediaBase: string) {
  const base = mediaBase.replace(/\/+$/, "");
  const clean = key.replace(/^\/+/, "");
  return base ? `${base}/${clean}` : `/media/${clean}`;
}

/**
 * Fotos guardadas en la base que salieron mal y se reemplazan por una corregida del repo (`public/productos`).
 * Se reconocen por el final de su clave (el nombre lleva el hash del contenido). Cuando la foto se cambie también
 * en el panel de administración, la entrada sobra y se puede borrar.
 */
const IMAGE_REPLACEMENTS: Readonly<Record<string, string>> = {
  // Kit Aleteo en su caja: mostraba 5 mariposas; el kit son 3 pares (dorado, lila y transparente).
  "kit-aleteo-caja-oficial-v1-db74cdf8.avif": "/productos/kit-aleteo-caja-oficial-v2-c5e2f0df.avif",
};

function replacedImage(key: string): string {
  for (const [suffix, replacement] of Object.entries(IMAGE_REPLACEMENTS)) if (key.endsWith(suffix)) return replacement;
  return key;
}

export function resolveProductImage(rawKey: string, mediaBase: string): ProductImage | null {
  const key = replacedImage(rawKey);
  if (key.startsWith("static:")) return productPhotoByFile[key.slice(7)] ?? null;
  let src: string;
  if (key.startsWith("media:")) src = mediaUrl(key.slice(6), mediaBase);
  else if (/^https?:\/\//.test(key) || key.startsWith("/")) src = key;
  else return null;
  const image: StaticImageData = { src, width: 1200, height: 1500, blurDataURL: MEDIA_BLUR };
  return image;
}

function resolveImages(keys: string[], mediaBase: string): Product["images"] {
  const found = keys.map((key) => resolveProductImage(key, mediaBase)).filter((image): image is ProductImage => image !== null);
  const first = found[0] ?? photos.editorialTexture;
  return [first, found[1] ?? first, ...found.slice(2)];
}

/**
 * `at` (ms): instante con el que se resuelve la campaña de precios vigente. Sin `at` el producto sale con su
 * precio de lista (catálogos PDF, panel). Quien llama decide de dónde sale la hora (ver `@/lib/data`).
 */
export function toProduct(stored: StoredProduct, mediaBase = "", at?: number): Product {
  const promo = at === undefined ? null : priceInCampaign(stored.slug, stored.price, at);
  const stockByOption = stored.stockByOption ?? {};
  const stock = Object.values(stockByOption).reduce((sum, units) => sum + Math.max(0, units), 0);
  return {
    id: stored.id,
    ...(stored.sku ? { sku: stored.sku } : {}),
    ...(stored.ean ? { ean: stored.ean } : {}),
    slug: stored.slug,
    name: stored.name,
    tagline: stored.tagline,
    description: stored.description,
    price: promo ? promo.price : stored.price,
    // En campaña el «antes» es el precio de lista (o el comparativo que ya tuviera, si era mayor).
    compareAtPrice: promo ? Math.max(stored.price, stored.compareAtPrice ?? 0) : stored.compareAtPrice,
    ...(promo
      ? { promo: { campaign: promo.campaign, name: promo.name, percent: promo.percent, startsAt: promo.startsAt, endsAt: promo.endsAt } }
      : {}),
    category: stored.category as CategorySlug,
    collection: stored.collection as CollectionSlug,
    material: stored.material as MaterialSlug,
    tone: stored.tone,
    images: resolveImages(stored.images ?? [], mediaBase),
    option: stored.option,
    details: stored.details ?? [],
    badges: (stored.badges ?? []).filter((badge): badge is Badge => BADGES.includes(badge as Badge)),
    rating: stored.rating,
    reviewCount: stored.reviewCount,
    stock,
    stockByOption,
    weightGrams: stored.weightGrams,
    featured: stored.featured,
    status: stored.status,
    releasedAt: stored.releasedAt,
    ...(stored.updatedAt ? { updatedAt: stored.updatedAt } : {}),
  };
}

export function toProducts(list: StoredProduct[], mediaBase = "", at?: number): Product[] {
  return list.map((stored) => toProduct(stored, mediaBase, at));
}
