import { serverEnv } from "@/server/env";
import { MEDIA_TYPES } from "../media-rules";

/** Clave S3 de una imagen nueva: products/<yyyy>/<uuid>.<ext>. Solo servidor (usa Date/crypto). */
export function newMediaKey(contentType: string) {
  const ext = MEDIA_TYPES[contentType];
  return `products/${new Date().getUTCFullYear()}/${crypto.randomUUID()}.${ext}`;
}

/** Subidas manuales (`<uuid>.ext`) e imágenes generadas con IA (`<slug>-ia-<hash>.avif`). */
export const MEDIA_KEY_PATTERN = /^products\/\d{4}\/([0-9a-f-]{36}|[a-z0-9][a-z0-9-]{0,80}-ia-[0-9a-f]{8,16})\.(jpg|png|webp|avif)$/;

export function mediaPublicUrl(key: string) {
  const base = serverEnv.media.baseUrl.replace(/\/+$/, "");
  return base ? `${base}/${key}` : `/media/${key}`;
}

/** Se puede subir imágenes: al bucket S3 o, con PostgreSQL, a la base (`store.media_files`). */
export function mediaConfigured() {
  return Boolean(serverEnv.media.bucket || process.env.DATABASE_URL);
}

/** Valida que la petición mutante venga de nuestro propio origen. */
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const o = new URL(origin);
    const host = request.headers.get("host");
    return o.host === host || o.origin === new URL(serverEnv.appUrl).origin;
  } catch {
    return false;
  }
}
