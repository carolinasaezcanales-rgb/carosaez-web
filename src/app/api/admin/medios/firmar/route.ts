import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import { MEDIA_MAX_BYTES, MEDIA_TYPES } from "@/components/admin/catalog/media-rules";
import { mediaConfigured, newMediaKey, mediaPublicUrl, sameOrigin } from "@/components/admin/catalog/server/media-keys";
import { s3 } from "@/server/aws";
import { mediaInDatabase } from "@/components/admin/catalog/server/media-files";
import { getAdminSession } from "@/server/auth/admin";
import { serverEnv } from "@/server/env";

const bodySchema = z.object({
  contentType: z.string().refine((v) => v in MEDIA_TYPES, "Formato no admitido (JPG, PNG, WebP o AVIF)."),
  size: z.number().int().positive().max(MEDIA_MAX_BYTES, "La imagen supera los 8 MB."),
});

const CACHE_CONTROL = "public, max-age=31536000, immutable";

/** Entrega una URL prefirmada de subida directa a S3 (PUT). Solo administradores. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Origen no permitido." }, { status: 403 });
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "Tu sesión expiró. Vuelve a ingresar." }, { status: 401 });
  if (!mediaConfigured()) {
    return Response.json({ error: "El almacenamiento de imágenes aún no está configurado (MEDIA_BUCKET)." }, { status: 503 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Solicitud inválida." }, { status: 400 });
  }
  // Con PostgreSQL no hay bucket al que subir directo: el navegador envía el archivo a /subir.
  if (mediaInDatabase()) return Response.json({ mode: "server" });

  const key = newMediaKey(parsed.data.contentType);
  const command = new PutObjectCommand({
    Bucket: serverEnv.media.bucket,
    Key: key,
    ContentType: parsed.data.contentType,
    ContentLength: parsed.data.size,
    CacheControl: CACHE_CONTROL,
  });
  const uploadUrl = await getSignedUrl(s3(), command, { expiresIn: 300 });
  return Response.json({
    key,
    uploadUrl,
    url: mediaPublicUrl(key),
    headers: { "Content-Type": parsed.data.contentType, "Cache-Control": CACHE_CONTROL },
  });
}
