import { PutObjectCommand } from "@aws-sdk/client-s3";
import { checkMediaFile } from "@/components/admin/catalog/media-rules";
import { mediaConfigured, newMediaKey, mediaPublicUrl, sameOrigin } from "@/components/admin/catalog/server/media-keys";
import { s3 } from "@/server/aws";
import { getAdminSession } from "@/server/auth/admin";
import { serverEnv } from "@/server/env";

/**
 * Subida a través del servidor (respaldo cuando el navegador no puede hacer el PUT directo a S3,
 * por ejemplo si el CORS del bucket aún no incluye este origen). Mismas reglas que /firmar.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Origen no permitido." }, { status: 403 });
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "Tu sesión expiró. Vuelve a ingresar." }, { status: 401 });
  if (!mediaConfigured()) {
    return Response.json({ error: "El almacenamiento de imágenes aún no está configurado (MEDIA_BUCKET)." }, { status: 503 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "No llegó ningún archivo." }, { status: 400 });
  const problem = checkMediaFile(file);
  if (problem) return Response.json({ error: problem }, { status: 400 });

  const key = newMediaKey(file.type);
  await s3().send(
    new PutObjectCommand({
      Bucket: serverEnv.media.bucket,
      Key: key,
      Body: Buffer.from(await file.arrayBuffer()),
      ContentType: file.type,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  return Response.json({ key, url: mediaPublicUrl(key) });
}
