/**
 * Adjuntos de las consultas (fotos de la joya, boletas): se guardan en el bucket de medios bajo `private/support/…`
 * y solo se sirven con enlace firmado de corta duración a quien tenga el enlace del ticket o sesión de admin.
 */
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { TICKET_ATTACHMENT_MAX_BYTES, TICKET_ATTACHMENT_TYPES } from "@/lib/support";
import { s3 } from "@/server/aws";
import { serverEnv } from "@/server/env";
import type { TicketAttachment } from "./types";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "application/pdf": "pdf" };
export const PREFIX = "private/support/";

export const attachmentsConfigured = () => Boolean(serverEnv.media.bucket);

/** Mensaje de error apto para la clienta, o null si el archivo sirve. */
export function validateAttachment(file: File): string | null {
  if (!(TICKET_ATTACHMENT_TYPES as readonly string[]).includes(file.type)) return "Adjunta una foto (JPG, PNG, WEBP o HEIC) o un PDF.";
  if (file.size > TICKET_ATTACHMENT_MAX_BYTES) return "El archivo supera los 5 MB. Prueba con una foto más liviana.";
  return null;
}

export async function storeAttachment(file: File): Promise<TicketAttachment> {
  const bucket = serverEnv.media.bucket;
  if (!bucket) throw new Error("MEDIA_BUCKET no configurado");
  const key = `${PREFIX}${new Date().getUTCFullYear()}/${crypto.randomUUID()}.${EXT[file.type] ?? "bin"}`;
  await s3().send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: Buffer.from(await file.arrayBuffer()), ContentType: file.type }));
  return { key, name: file.name.replace(/[\r\n"]/g, "").slice(0, 120) || "adjunto", contentType: file.type, size: file.size };
}

/** URL firmada (5 minutos) para ver o descargar un adjunto. */
export async function attachmentUrl(att: TicketAttachment): Promise<string> {
  const bucket = serverEnv.media.bucket;
  if (!bucket || !att.key.startsWith(PREFIX)) throw new Error("adjunto inválido");
  const disposition = att.contentType === "application/pdf" ? "attachment" : "inline";
  return getSignedUrl(
    s3(),
    new GetObjectCommand({ Bucket: bucket, Key: att.key, ResponseContentDisposition: `${disposition}; filename="${att.name.replace(/[^\w.\- ]/g, "_")}"` }),
    { expiresIn: 300 },
  );
}
