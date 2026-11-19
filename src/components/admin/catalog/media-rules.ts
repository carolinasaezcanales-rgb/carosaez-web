/** Reglas de subida de imágenes (isomórfico: lo usan el navegador y el servidor). */
export const MEDIA_MAX_BYTES = 8 * 1024 * 1024;

export const MEDIA_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export const MEDIA_ACCEPT = Object.keys(MEDIA_TYPES).join(",");

/** Devuelve un mensaje de error en español o `null` si el archivo es válido. */
export function checkMediaFile(file: { type: string; size: number; name?: string }): string | null {
  if (!MEDIA_TYPES[file.type]) return "Formato no admitido. Usa JPG, PNG, WebP o AVIF.";
  if (file.size <= 0) return "El archivo está vacío.";
  if (file.size > MEDIA_MAX_BYTES) return "La imagen pesa más de 8 MB. Comprímela e inténtalo de nuevo.";
  return null;
}

export type MediaUploadResult = { key: string; url: string };

/** Las imágenes generadas con IA llevan `-ia-<hash>` en su clave (products/<año>/<slug>-ia-<hash>.avif). */
export const AI_MEDIA_KEY = /-ia-[0-9a-f]{8,16}\.(avif|jpg|png|webp)$/;
export const isAiMediaKey = (key: string) => AI_MEDIA_KEY.test(key);
