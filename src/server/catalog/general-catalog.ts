/**
 * Catálogo general en PDF: estado ("cuántos productos faltan"), generación en segundo plano, lectura y paso del cron.
 *
 * - El PDF se guarda en el bucket de medios (private/catalog/catalogo-general-<huella>.pdf) y el registro en
 *   carosaez-settings (ítem `catalog-pdf`). Primero se sube el PDF y al final se publica el registro: si algo falla a
 *   medio camino sigue vigente el catálogo anterior. Ojo: hoy CloudFront sirve todo el bucket, `private/` incluido; el
 *   PDF solo trae datos públicos de la tienda, pero la descarga del panel pasa igual por una ruta con sesión de admin.
 * - Generar tarda 15 a 30 s y CloudFront corta a los 30 s: por eso la generación corre desacoplada de la petición
 *   (bloqueo `catalog-pdf` en carosaez-counters, con latido) y el panel consulta el estado.
 * - Si los productos vienen de la semilla de respaldo (DynamoDB caído o vacío) no se genera ni se evalúa nada.
 */
import { DeleteObjectCommand, GetObjectCommand, ListObjectsV2Command, PutObjectCommand } from "@aws-sdk/client-s3";
import { s3 } from "@/server/aws";
import { serverEnv } from "@/server/env";
import { getCatalogPdfState, recordCatalogPdfFailure, saveCatalogPdfMeta, type CatalogPdfMeta } from "@/server/repos/catalog-pdf";
import { listProductsWithSource } from "@/server/repos/products";
import { getSettings } from "@/server/repos/settings";
import { describeError, nowIso } from "@/server/repos/util";
import { acquireLock, getItem, releaseLock, renewLock } from "@/server/shipping/store";
import type { StoredProduct } from "@/server/types";
import { buildGeneralCatalogPdf, toCatalogItems } from "./general-pdf";
import {
  GENERAL_LAYOUT_VERSION,
  GENERAL_MAX_PRODUCTS,
  MAX_PHOTO_RETRIES,
  catalogFingerprint,
  diffCatalog,
  diffTotal,
  isEligible,
  shouldAutoRebuild,
  sortForCatalog,
  tooManyMissingPhotos,
  type CatalogDiff,
} from "./rules";

const LOCK = "catalog-pdf";
/** Corto a propósito: un latido lo renueva mientras el proceso vive; si el proceso muere, se libera en minutos. */
const LOCK_TTL_MS = 4 * 60_000;
const HEARTBEAT_MS = 45_000;
const PREFIX = "private/catalog/";
const KEY_RE = /^private\/catalog\/catalogo-general-[a-f0-9]{8,40}\.pdf$/;

export type CatalogStatus =
  | { available: false; reason: string }
  | {
      available: true;
      /** Hay un PDF generado. */
      hasCatalog: boolean;
      /** El PDF ya no refleja la tienda (o nunca se generó). */
      stale: boolean;
      /** Si está desactualizado sin que haya productos distintos: cambió el diseño, el envío gratis o faltaron fotos. */
      staleReason: "none" | "never" | "products" | "design" | "shipping" | "photos";
      running: boolean;
      /** Productos que hoy se venden y NO están en el PDF (nuevos o con stock de vuelta). */
      added: string[];
      changed: string[];
      removed: string[];
      /** Nombre visible de los productos de `added` y `changed`. */
      names: Record<string, string>;
      /** Cuántos productos tendría el catálogo si se generara ahora. */
      currentCount: number;
      /** Productos que superan el tope del catálogo (0 casi siempre). */
      truncated: number;
      meta: CatalogPdfMeta | null;
      lastError: string | null;
      lastAttemptAt: string | null;
    };

async function loadActive(): Promise<{ ok: true; stored: StoredProduct[] } | { ok: false; reason: string }> {
  const { items, source } = await listProductsWithSource({ status: "active" });
  if (source !== "dynamodb") return { ok: false, reason: "No pudimos leer los productos de la tienda en este momento (se está usando la copia de respaldo)." };
  return { ok: true, stored: items };
}

async function isRunning(): Promise<boolean> {
  const lock = await getItem<{ lockUntil?: number; lockOwner?: string }>(`lock:${LOCK}`).catch(() => null);
  return Boolean(lock?.lockOwner && (lock.lockUntil ?? 0) > Date.now());
}

/** Mensaje para el administrador: sin jerga ni nombres de servicios. El detalle técnico queda en el log del servidor. */
function friendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (/No hay productos/i.test(raw)) return "No hay productos activos con stock para armar el catálogo.";
  if (/fotos/i.test(raw)) return "No se pudieron descargar suficientes fotos de los productos.";
  if (/respaldo|no pudimos leer los productos/i.test(raw)) return "No pudimos leer los productos de la tienda.";
  return "Ocurrió un error al armar o guardar el archivo.";
}

/** Estado barato (1 consulta de productos + 3 lecturas): no renderiza nada. Lanza si DynamoDB no responde. */
export async function getGeneralCatalogStatus(): Promise<CatalogStatus> {
  const [products, state, settings, running] = await Promise.all([loadActive(), getCatalogPdfState(), getSettings(), isRunning()]);
  if (!products.ok) return { available: false, reason: products.reason };
  const { meta, attempt } = state;

  const eligible = sortForCatalog(products.stored.filter(isEligible));
  const kept = eligible.slice(0, GENERAL_MAX_PRODUCTS);
  const { fingerprint, entries } = catalogFingerprint(kept, settings.freeShippingThreshold);
  const diff: CatalogDiff = diffCatalog(meta?.entries, entries);

  let staleReason: Extract<CatalogStatus, { available: true }>["staleReason"] = "none";
  if (!meta) staleReason = "never";
  else if (diffTotal(diff) > 0) staleReason = "products";
  else if (meta.layoutVersion !== GENERAL_LAYOUT_VERSION) staleReason = "design";
  else if (meta.freeShippingThreshold !== settings.freeShippingThreshold) staleReason = "shipping";
  else if ((meta.missingImages?.length ?? 0) > 0 && (meta.missingRetries ?? 0) < MAX_PHOTO_RETRIES) staleReason = "photos";
  else if (meta.fingerprint !== fingerprint) staleReason = "design";

  return {
    available: true,
    hasCatalog: Boolean(meta),
    stale: staleReason !== "none",
    staleReason,
    running,
    ...diff,
    names: Object.fromEntries(kept.filter((p) => diff.added.includes(p.slug) || diff.changed.includes(p.slug)).map((p) => [p.slug, p.name])),
    currentCount: kept.length,
    truncated: eligible.length - kept.length,
    meta,
    lastError: attempt.lastError ?? null,
    lastAttemptAt: attempt.lastAttemptAt ?? null,
  };
}

async function putPdf(key: string, bytes: Uint8Array) {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      // Sin Tagging: el rol de la instancia no tiene s3:PutObjectTagging (el bucket ya viene etiquetado).
      await s3().send(new PutObjectCommand({ Bucket: serverEnv.media.bucket, Key: key, Body: bytes, ContentType: "application/pdf", CacheControl: "private, max-age=0" }));
      return;
    } catch (error) {
      last = error;
      await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
    }
  }
  throw last;
}

/** Borra los PDF de catálogo que ya no están vigentes (también los huérfanos de cortes o ejecuciones solapadas). */
async function sweepOldPdfs(keep: string) {
  try {
    const out = await s3().send(new ListObjectsV2Command({ Bucket: serverEnv.media.bucket, Prefix: PREFIX, MaxKeys: 100 }));
    for (const object of out.Contents ?? []) {
      if (object.Key && object.Key !== keep && KEY_RE.test(object.Key)) {
        await s3().send(new DeleteObjectCommand({ Bucket: serverEnv.media.bucket, Key: object.Key }));
      }
    }
  } catch (error) {
    console.error("[catalogo-general] no se pudieron limpiar PDF anteriores:", describeError(error));
  }
}

async function run(opts: { trigger: "manual" | "cron"; actor: string }): Promise<CatalogPdfMeta> {
  const started = Date.now();
  const generatedAt = nowIso(); // antes de leer: una edición durante la generación cuenta como cambio posterior
  const [products, state, settings] = await Promise.all([loadActive(), getCatalogPdfState(), getSettings()]);
  if (!products.ok) throw new Error(products.reason);

  const { items } = toCatalogItems(products.stored);
  if (!items.length) throw new Error("No hay productos activos con stock para armar el catálogo.");

  const threshold = settings.freeShippingThreshold;
  const { fingerprint, entries } = catalogFingerprint(items.map((i) => i.stored), threshold);
  const { bytes, pages, missingImages } = await buildGeneralCatalogPdf(items, serverEnv.appUrl, threshold);
  if (bytes.length < 1000 || Buffer.from(bytes.subarray(0, 5)).toString("latin1") !== "%PDF-") throw new Error("El PDF generado no es válido.");
  // Caída de red o del CDN: no se publica un catálogo con muchas fotos en blanco; sigue el anterior y se reintenta con espera.
  if (tooManyMissingPhotos(missingImages.length, items.length)) throw new Error(`No se pudieron descargar las fotos de ${missingImages.length} productos.`);

  const s3Key = `${PREFIX}catalogo-general-${fingerprint.slice(0, 16)}.pdf`;
  await putPdf(s3Key, bytes);

  const meta: CatalogPdfMeta = {
    s3Key,
    generatedAt,
    finishedAt: nowIso(),
    bytes: bytes.length,
    pageCount: pages,
    productCount: items.length,
    entries,
    fingerprint,
    layoutVersion: GENERAL_LAYOUT_VERSION,
    trigger: opts.trigger,
    generatedBy: opts.actor,
    durationMs: Date.now() - started,
    freeShippingThreshold: threshold,
    ...(missingImages.length
      ? { missingImages, missingRetries: state.meta?.missingImages?.length && opts.trigger === "cron" ? (state.meta.missingRetries ?? 0) + 1 : 0 }
      : {}),
  };
  await saveCatalogPdfMeta(meta);
  await sweepOldPdfs(s3Key);
  return meta;
}

/**
 * Lanza la generación en segundo plano. Devuelve enseguida: `started:false` si ya hay una en curso.
 * El proceso de la tienda es de larga vida (next start bajo systemd), así que la promesa termina después de responder.
 * El bloqueo dura 4 min y se renueva cada 45 s mientras el proceso vive: si el servidor se reinicia a medio camino,
 * el botón del panel se libera solo en pocos minutos.
 */
export async function startGeneralCatalog(opts: { trigger: "manual" | "cron"; actor: string }): Promise<{ started: true } | { started: false; reason: "running" }> {
  const token = await acquireLock(LOCK, LOCK_TTL_MS);
  if (!token) return { started: false, reason: "running" };
  const beat = setInterval(() => void renewLock(LOCK, token, LOCK_TTL_MS), HEARTBEAT_MS);
  void run(opts)
    .then((meta) => console.info(`[catalogo-general] listo: ${meta.productCount} productos, ${meta.pageCount} páginas, ${(meta.bytes / 1024).toFixed(0)} KB, ${(meta.durationMs / 1000).toFixed(1)} s (${opts.trigger})`))
    .catch(async (error) => {
      console.error("[catalogo-general] falló la generación:", describeError(error));
      await recordCatalogPdfFailure(friendlyError(error));
    })
    .finally(async () => {
      clearInterval(beat);
      await releaseLock(LOCK, token);
    });
  return { started: true };
}

/** Paso del cron: barato cuando no hay cambios; si hay, genera con espera para juntar ediciones y reintento escalonado. */
export async function ensureGeneralCatalogFresh(): Promise<{ ran: boolean; reason: string }> {
  const status = await getGeneralCatalogStatus(); // si DynamoDB falla lanza: el cron lo registra y no regenera a ciegas
  if (!status.available) return { ran: false, reason: "productos no disponibles" };
  if (status.running) return { ran: false, reason: "generación en curso" };
  const failures = (await getCatalogPdfState()).attempt.failures ?? 0;
  const decision = shouldAutoRebuild({
    stale: status.stale,
    hasCatalog: status.hasCatalog,
    lastAttemptMs: status.lastAttemptAt ? Date.parse(status.lastAttemptAt) : null,
    failures,
    nowMs: Date.now(),
  });
  if (!decision.run) return { ran: false, reason: decision.reason };
  const started = await startGeneralCatalog({ trigger: "cron", actor: "system:cron" });
  return started.started ? { ran: true, reason: decision.reason } : { ran: false, reason: "generación en curso" };
}

/** Bytes del último catálogo (null si no hay o el archivo ya no existe). La clave se valida: nada fuera de private/catalog/. */
export async function readGeneralCatalogPdf(): Promise<{ bytes: Uint8Array; meta: CatalogPdfMeta } | null> {
  const { meta } = await getCatalogPdfState();
  if (!meta || !KEY_RE.test(meta.s3Key)) return null;
  try {
    const out = await s3().send(new GetObjectCommand({ Bucket: serverEnv.media.bucket, Key: meta.s3Key }));
    const bytes = await out.Body?.transformToByteArray();
    return bytes ? { bytes, meta } : null;
  } catch (error) {
    if ((error as { name?: string })?.name === "NoSuchKey") return null;
    throw error;
  }
}
