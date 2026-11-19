/**
 * Almacén de etiquetas PDF en el bucket de medios (prefijo privado `private/labels/`, no expuesto por CloudFront).
 * El admin las descarga por `/api/envio/etiqueta?k=…` (requiere sesión de administrador).
 */
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { s3 } from "@/server/aws";
import { serverEnv } from "@/server/env";

export const LABEL_PREFIX = "private/labels/";

export const isLabelKey = (key: string) => key.startsWith(LABEL_PREFIX) && !key.includes("..") && /^[\w./-]+$/.test(key) && key.length < 200;

/** ¿Los bytes son un PDF? (la API entrega PDF con `labelType: 4`; con 2 entrega un JPEG de baja resolución). */
export const isPdf = (bytes: Uint8Array) => bytes.length > 5 && Buffer.from(bytes.subarray(0, 5)).toString("latin1") === "%PDF-";

/** Guarda un objeto privado (con 3 intentos) en el bucket de medios. */
async function putPrivate(key: string, body: Uint8Array, contentType: string) {
  const bucket = serverEnv.media.bucket;
  if (!bucket) return false;
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await s3().send(
        new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType, CacheControl: "private, max-age=0", Tagging: "Project=carosaez" }),
      );
      return true;
    } catch (error) {
      last = error;
      await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
    }
  }
  throw last;
}

const safeRef = (reference: string) => reference.replace(/[^\w-]/g, "_").slice(0, 60);
export const downloadUrl = (key: string) => `${serverEnv.appUrl}/api/envio/etiqueta?k=${encodeURIComponent(key)}`;

/**
 * Guarda la etiqueta (PDF en base64) y devuelve la llave y el enlace de descarga del admin, o undefined si no hay bucket
 * o el contenido no es un PDF (se rechaza para no guardar un JPEG con extensión .pdf).
 */
export async function saveLabelObject(carrier: string, reference: string, base64: string): Promise<{ key: string; url: string } | undefined> {
  if (!serverEnv.media.bucket || !base64) return undefined;
  const bytes = Buffer.from(base64, "base64");
  if (!isPdf(bytes)) throw new Error("La etiqueta recibida no es un PDF (revisa labelType: debe ser 4)");
  const key = `${LABEL_PREFIX}${carrier}/${safeRef(reference)}.pdf`;
  await putPrivate(key, bytes, "application/pdf");
  return { key, url: downloadUrl(key) };
}

/** Compatibilidad: devuelve solo la URL de descarga. */
export async function saveLabel(carrier: string, reference: string, base64: string): Promise<string | undefined> {
  return (await saveLabelObject(carrier, reference, base64))?.url;
}

/** Certificado de retiro cerrado (PDF), en `private/certificates/`. Se descarga por /api/admin/envios/certificado?n=… */
export const CERTIFICATE_PREFIX = "private/certificates/";
export const certificateKey = (certificateNumber: string) => `${CERTIFICATE_PREFIX}chilexpress/${safeRef(certificateNumber)}.pdf`;
export const isCertificateKey = (key: string) => key.startsWith(CERTIFICATE_PREFIX) && !key.includes("..") && /^[\w./-]+$/.test(key) && key.length < 200;

export async function saveCertificate(certificateNumber: string, base64: string): Promise<string | undefined> {
  if (!serverEnv.media.bucket || !base64) return undefined;
  const bytes = Buffer.from(base64, "base64");
  if (!isPdf(bytes)) throw new Error("El certificado recibido no es un PDF");
  const key = certificateKey(certificateNumber);
  await putPrivate(key, bytes, "application/pdf");
  return key;
}

/** Llave S3 de la etiqueta a partir del enlace de descarga guardado (pedidos anteriores a `labelKey`). */
export function labelKeyFromUrl(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const k = new URL(url).searchParams.get("k");
    return k && isLabelKey(k) ? k : undefined;
  } catch {
    return undefined;
  }
}

export async function deleteObject(key: string): Promise<boolean> {
  const bucket = serverEnv.media.bucket;
  if (!bucket || !(isLabelKey(key) || isCertificateKey(key))) return false;
  await s3().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  return true;
}

export async function readLabel(key: string): Promise<{ body: Uint8Array; contentType: string } | null> {
  const bucket = serverEnv.media.bucket;
  if (!bucket || !(isLabelKey(key) || isCertificateKey(key))) return null;
  const out = await s3().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  const bytes = await out.Body?.transformToByteArray();
  return bytes ? { body: bytes, contentType: out.ContentType ?? "application/pdf" } : null;
}
