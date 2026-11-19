/**
 * Servicio de generación de imágenes de producto con IA (solo servidor).
 * Orquesta: producto → brief/toma → referencias reales → cuota → Gemini → AVIF → S3 → biblioteca → auditoría.
 * NO modifica el producto. La clave de Google nunca sale de aquí (ni en logs ni en respuestas).
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { s3 } from "@/server/aws";
import { serverEnv } from "@/server/env";
import { buildGeneration } from "@/server/imagegen/brief-from-product";
import { generateImage, type AspectRatio, type ImageSize, type ReferenceImage } from "@/server/imagegen/gemini";
import { reserveGeneration } from "@/server/imagegen/usage";
import { audit } from "@/server/repos/audit";
import { media } from "@/server/repos/media";
import { getProduct } from "@/server/repos/products";

export const MAX_REFERENCES = 5;
export const MAX_REFERENCE_BYTES = 6 * 1024 * 1024;
export const GENERATION_TIMEOUT_MS = 180_000;

export class ImageGenError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string,
  ) {
    super(message);
  }
}

export type GenerateInput = {
  actor: string;
  productSlug: string;
  shotId?: string;
  customPrompt?: string;
  aspectRatio?: AspectRatio;
  imageSize: ImageSize;
  referenceKeys: string[];
};

export type GenerateResult = {
  key: string;
  imageKey: string;
  url: string;
  model: string;
  width: number;
  height: number;
  bytes: number;
  alt: string;
};

const MEDIA_REF = /^media:(products\/\d{4}\/[A-Za-z0-9._-]{1,140}\.(?:jpg|png|webp|avif))$/;
const STATIC_REF = /^static:([a-z0-9][a-z0-9._-]{0,80}\.(?:jpg|jpeg|png|webp))$/;

const inFlight = (globalThis as unknown as { __csImagegen?: Set<string> });
const running = (inFlight.__csImagegen ??= new Set<string>());

const bad = (message: string, code = "referencia_invalida") => new ImageGenError(400, message, code);

/** Todo lo que llega al modelo como referencia se entrega como JPEG (≤1600 px): Gemini no lee AVIF. */
async function toReference(raw: Buffer): Promise<ReferenceImage> {
  try {
    const data = await sharp(raw)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 88 })
      .toBuffer();
    return { mimeType: "image/jpeg", data };
  } catch {
    throw bad("Una de las fotos de referencia no es una imagen válida.");
  }
}

async function readMediaObject(key: string): Promise<Buffer> {
  if (!serverEnv.media.bucket) throw new ImageGenError(503, "El almacenamiento de imágenes aún no está configurado (MEDIA_BUCKET).", "sin_bucket");
  try {
    const res = await s3().send(new GetObjectCommand({ Bucket: serverEnv.media.bucket, Key: key }));
    if (Number(res.ContentLength ?? 0) > MAX_REFERENCE_BYTES) throw bad("Una foto de referencia pesa más de 6 MB.", "referencia_grande");
    const bytes = Buffer.from(await res.Body!.transformToByteArray());
    if (bytes.length > MAX_REFERENCE_BYTES) throw bad("Una foto de referencia pesa más de 6 MB.", "referencia_grande");
    return bytes;
  } catch (e) {
    if (e instanceof ImageGenError) throw e;
    throw bad("No encontramos una de las fotos de referencia en el almacenamiento.");
  }
}

/** Fotos estáticas del repo: del disco; si no están (despliegue sin `src/`), por URL pública. */
async function readStaticPhoto(key: string, file: string): Promise<Buffer> {
  try {
    const bytes = await readFile(join(process.cwd(), "src/assets/photos", file));
    if (bytes.length <= MAX_REFERENCE_BYTES) return bytes;
    throw bad("Una foto de referencia pesa más de 6 MB.", "referencia_grande");
  } catch (e) {
    if (e instanceof ImageGenError) throw e;
  }
  try {
    const { resolveImageUrl } = await import("@/components/admin/catalog/server/image-urls");
    const src = resolveImageUrl(key);
    if (!src) throw new Error("sin url");
    const res = await fetch(new URL(src, serverEnv.appUrl), { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(String(res.status));
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_REFERENCE_BYTES) throw bad("Una foto de referencia pesa más de 6 MB.", "referencia_grande");
    return bytes;
  } catch (e) {
    if (e instanceof ImageGenError) throw e;
    throw bad("No pudimos leer una de las fotos de referencia del producto.");
  }
}

async function loadReference(refKey: string): Promise<ReferenceImage> {
  const m = MEDIA_REF.exec(refKey);
  if (m) return toReference(await readMediaObject(m[1]));
  const s = STATIC_REF.exec(refKey);
  if (s) return toReference(await readStaticPhoto(refKey, s[1]));
  throw bad("Una de las referencias no es una foto válida del producto.");
}

async function loadManualRefs(shotUsesStyle: boolean, brief: { realRefs: { file: string }[]; styleRef?: { file: string } }) {
  const dir = join(process.cwd(), "scripts/imagegen/refs/collar-latido-libre");
  const files = [...brief.realRefs.map((r) => r.file), ...(shotUsesStyle && brief.styleRef ? [brief.styleRef.file] : [])];
  try {
    return await Promise.all(files.map(async (f) => toReference(await readFile(join(dir, f)))));
  } catch {
    throw new ImageGenError(503, "Las referencias originales de este producto no están disponibles en este servidor.", "sin_referencias");
  }
}

/** Traduce los errores de Gemini a mensajes amables en español (sin exponer detalles ni claves). */
export function friendlyGeminiError(error: unknown): ImageGenError {
  if (error instanceof ImageGenError) return error;
  const text = error instanceof Error ? error.message : String(error);
  if (/Falta GEMINI_API_KEY/i.test(text)) {
    return new ImageGenError(503, "La generación con IA aún no está configurada: falta la clave de Google (GEMINI_API_KEY).", "sin_clave");
  }
  if (/429|RESOURCE_EXHAUSTED|quota|rate.?limit|billing|FAILED_PRECONDITION|free tier|credit/i.test(text)) {
    return new ImageGenError(
      429,
      "Google rechazó la solicitud por cuota o facturación. Revisa el plan y el saldo de tu cuenta de Google AI e inténtalo en unos minutos.",
      "cuota_google",
    );
  }
  if (/API key|API_KEY_INVALID|PERMISSION_DENIED|UNAUTHENTICATED|\b40[13]\b/i.test(text)) {
    return new ImageGenError(502, "Google no aceptó la clave de acceso. Revisa que GEMINI_API_KEY sea válida y tenga la API habilitada.", "clave_rechazada");
  }
  if (/SAFETY|PROHIBITED|BLOCK|RECITATION|IMAGE_OTHER|no devolvió imagen/i.test(text)) {
    return new ImageGenError(
      422,
      "El modelo no pudo generar esta toma (filtros de seguridad o sin resultado). Prueba con otra toma o simplifica la instrucción.",
      "bloqueo_modelo",
    );
  }
  if (/timeout|aborted|TimeoutError|AbortError/i.test(text)) {
    return new ImageGenError(504, "La generación tardó más de 3 minutos y se canceló. Inténtalo de nuevo.", "timeout");
  }
  return new ImageGenError(502, "No pudimos generar la imagen en este momento. Inténtalo de nuevo en unos minutos.", "error_modelo");
}

export async function generateProductImage(input: GenerateInput): Promise<GenerateResult> {
  if (!serverEnv.gemini.apiKey) {
    throw new ImageGenError(503, "La generación con IA aún no está configurada: falta la clave de Google (GEMINI_API_KEY).", "sin_clave");
  }
  if (!serverEnv.media.bucket) {
    throw new ImageGenError(503, "El almacenamiento de imágenes aún no está configurado (MEDIA_BUCKET).", "sin_bucket");
  }

  const product = await getProduct(input.productSlug);
  if (!product) {
    throw new ImageGenError(404, "Guarda el producto antes de generar imágenes con IA.", "producto_inexistente");
  }
  if (!input.shotId && !input.customPrompt) throw new ImageGenError(400, "Elige una toma o escribe una instrucción.", "sin_toma");

  const referenceKeys = [...new Set(input.referenceKeys)].slice(0, MAX_REFERENCES);
  const built = buildGeneration(product, {
    shotId: input.shotId,
    customPrompt: input.customPrompt,
    aspectRatio: input.aspectRatio,
    referenceCount: referenceKeys.length,
  });
  if (!built) throw new ImageGenError(400, "Esa toma no está disponible para este producto.", "toma_invalida");
  if (!built.manualRefs && referenceKeys.length === 0) {
    throw new ImageGenError(400, "Elige al menos una foto del producto como referencia: así la IA reproduce la pieza real.", "sin_referencias");
  }

  if (running.has(input.actor)) {
    throw new ImageGenError(429, "Ya hay una generación en curso. Espera a que termine (demora cerca de 30 segundos).", "en_curso");
  }
  running.add(input.actor);
  let release: (() => Promise<void>) | undefined;
  let spent = false;
  try {
    const references = built.manualRefs
      ? await loadManualRefs(built.shot.useStyleRef, built.brief)
      : await Promise.all(referenceKeys.map(loadReference));

    const reservation = await reserveGeneration();
    if (!reservation.ok) {
      throw new ImageGenError(
        429,
        reservation.scope === "hour"
          ? "Alcanzaste el máximo de 12 generaciones por hora. Inténtalo más tarde."
          : "Alcanzaste el máximo de 40 generaciones por día. Inténtalo mañana.",
        "limite_uso",
      );
    }
    release = reservation.release;

    const generated = await generateImage({
      prompt: built.prompt,
      references,
      aspectRatio: built.shot.aspectRatio,
      imageSize: input.imageSize,
      signal: AbortSignal.timeout(GENERATION_TIMEOUT_MS),
    });

    spent = true; // Google ya cobró: la cuota de uso se mantiene aunque falle el guardado.
    const pipeline = sharp(generated.data).rotate().resize({ width: 1600, withoutEnlargement: true });
    const { data: avif, info } = await pipeline.avif({ quality: 55, effort: 4 }).toBuffer({ resolveWithObject: true });
    const hash = createHash("sha256").update(avif).digest("hex").slice(0, 10);
    const key = `products/${new Date().getUTCFullYear()}/${product.slug}-ia-${hash}.avif`;

    await s3().send(
      new PutObjectCommand({
        Bucket: serverEnv.media.bucket,
        Key: key,
        Body: avif,
        ContentType: "image/avif",
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
    await media.save({
      key,
      contentType: "image/avif",
      size: avif.length,
      width: info.width,
      height: info.height,
      alt: built.alt,
      uploadedBy: input.actor,
      // Atributos auxiliares (no forman parte del esquema del producto).
      ...({ filename: `${product.slug}-ia-${hash}.avif`, ai: true, aiModel: generated.model, aiShot: built.shot.id } as object),
    });
    await audit.log(input.actor, "imagegen.generate", "product", product.slug, {
      shot: built.shot.id,
      model: generated.model,
      size: input.imageSize,
      aspectRatio: built.shot.aspectRatio,
      references: referenceKeys.length,
      key,
    });

    return {
      key,
      imageKey: `media:${key}`,
      url: `${serverEnv.media.baseUrl.replace(/\/+$/, "") || "/media"}/${key}`,
      model: generated.model,
      width: info.width,
      height: info.height,
      bytes: avif.length,
      alt: built.alt,
    };
  } catch (error) {
    const friendly = friendlyGeminiError(error);
    // Cuota devuelta si no se generó nada; los errores propios de validación no consumieron nada.
    if (!spent) await release?.().catch(() => {});
    if (friendly.code !== "limite_uso" && friendly.code !== "en_curso") {
      console.error("[imagegen]", friendly.code, error instanceof Error ? error.message.replaceAll(serverEnv.gemini.apiKey, "***").slice(0, 300) : "");
      await audit.log(input.actor, "imagegen.failed", "product", input.productSlug, { shot: input.shotId ?? "personalizada", code: friendly.code });
    }
    throw friendly;
  } finally {
    running.delete(input.actor);
  }
}
