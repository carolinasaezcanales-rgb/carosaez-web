/**
 * Reglas puras del catálogo general en PDF: qué productos entran, huella de lo que se dibuja, diferencia contra el
 * último PDF generado y cuándo conviene regenerarlo. Sin acceso a red ni a AWS (se prueban con node --test).
 */
import { createHash } from "node:crypto";
import type { StoredProduct } from "@/server/types";

/** Sube al cambiar el diseño del PDF: todo catálogo anterior pasa a estar desactualizado. */
export const GENERAL_LAYOUT_VERSION = 1;
/** Tope de seguridad (memoria/tiempo). Si se supera, el panel lo avisa en vez de cortar en silencio. */
export const GENERAL_MAX_PRODUCTS = 400;

const sha1 = (value: unknown) => createHash("sha1").update(JSON.stringify(value)).digest("hex");

/** Mismo criterio que la tienda: activo y con al menos una unidad en alguna variante. */
export const inStock = (p: StoredProduct) => Object.values(p.stockByOption ?? {}).some((units) => units > 0);
export const isEligible = (p: StoredProduct) => p.status === "active" && inStock(p);

const CATEGORY_ORDER = ["aros", "collares", "pulseras", "anillos", "sets"];
const rank = (category: string) => {
  const i = CATEGORY_ORDER.indexOf(category);
  return i === -1 ? CATEGORY_ORDER.length : i;
};

/** Por categoría, destacados primero, luego los más nuevos y por nombre. */
export function sortForCatalog<T extends StoredProduct>(list: T[]): T[] {
  return [...list].sort(
    (a, b) =>
      rank(a.category) - rank(b.category) ||
      Number(Boolean(b.featured)) - Number(Boolean(a.featured)) ||
      (b.releasedAt ?? "").localeCompare(a.releasedAt ?? "") ||
      a.name.localeCompare(b.name, "es") ||
      (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0),
  );
}

/** Fotos que el PDF intenta usar, en orden (sin repetidas): la primera, y la segunda si la primera no baja. */
export const photoCandidates = (p: Pick<StoredProduct, "images">) => [...new Set(p.images ?? [])].slice(0, 2);

/** Solo lo que el PDF muestra u ordena: una edición que no se ve (stock que no cambia el estado, costos) no lo deja viejo. */
export const productHash = (p: StoredProduct) =>
  sha1([p.slug, p.name, p.tagline, p.price, p.category, p.material, p.collection, photoCandidates(p), Boolean(p.featured), p.releasedAt ?? ""]).slice(0, 12);

/** `freeShippingThreshold` (Ajustes) sale impreso en la página final: si cambia, el PDF queda viejo. */
export function catalogFingerprint(list: StoredProduct[], freeShippingThreshold = 0): { fingerprint: string; entries: Record<string, string> } {
  const entries = Object.fromEntries(
    list.map((p) => [p.slug, productHash(p)] as const).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  return { fingerprint: sha1([GENERAL_LAYOUT_VERSION, freeShippingThreshold, entries]), entries };
}

export type CatalogDiff = {
  /** En la tienda (activos con stock) pero no en el PDF: productos nuevos o que volvieron a tener stock. */
  added: string[];
  /** Están en el PDF pero se editó algo que se ve (nombre, precio, foto…). */
  changed: string[];
  /** Están en el PDF pero ya no se venden (agotados, borradores, archivados). */
  removed: string[];
};

export function diffCatalog(built: Record<string, string> | undefined, current: Record<string, string>): CatalogDiff {
  const before = built ?? {};
  const added = Object.keys(current).filter((slug) => !(slug in before));
  const changed = Object.keys(current).filter((slug) => slug in before && before[slug] !== current[slug]);
  const removed = Object.keys(before).filter((slug) => !(slug in current));
  return { added, changed, removed };
}

export const diffTotal = (d: CatalogDiff) => d.added.length + d.changed.length + d.removed.length;

/** Espera mínima entre intentos: junta varias ediciones seguidas y, si falla, reintenta cada vez más tarde. */
export const MIN_GAP_MS = 30 * 60_000;
export const MAX_BACKOFF_MS = 6 * 60 * 60_000;
export const backoffMs = (failures: number) => Math.min(MAX_BACKOFF_MS, MIN_GAP_MS * 2 ** Math.max(0, failures));

/**
 * ¿Debe el cron regenerar ahora? Solo si el PDF quedó desactualizado y pasó la espera desde el último intento.
 * `lastAttemptMs` es la marca del último intento (bueno o fallido); null si nunca se intentó.
 */
export function shouldAutoRebuild(opts: { stale: boolean; hasCatalog: boolean; lastAttemptMs: number | null; failures: number; nowMs: number }): { run: boolean; reason: string } {
  if (!opts.stale) return { run: false, reason: "al día" };
  if (!opts.hasCatalog && opts.lastAttemptMs === null) return { run: true, reason: "primer catálogo" };
  const wait = backoffMs(opts.failures);
  if (opts.lastAttemptMs !== null && opts.nowMs - opts.lastAttemptMs < wait) {
    return { run: false, reason: opts.failures > 0 ? "reintento escalonado" : "esperando a juntar cambios" };
  }
  return { run: true, reason: opts.hasCatalog ? "productos cambiaron" : "reintento" };
}

/** Si fallan demasiadas fotos (caída de red/CDN) no se publica: se conserva el catálogo anterior y se reintenta con espera. */
export const tooManyMissingPhotos = (missing: number, total: number) => missing > Math.max(2, Math.ceil(total * 0.2));
/** Veces que el cron reintenta un catálogo publicado con alguna foto faltante. */
export const MAX_PHOTO_RETRIES = 2;
