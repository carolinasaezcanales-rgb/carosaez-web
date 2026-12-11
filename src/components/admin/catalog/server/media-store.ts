import { DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { s3 } from "@/server/aws";
import { serverEnv } from "@/server/env";
import { media } from "@/server/repos/media";
import type { MediaRecord } from "../media-types";
import { deleteMediaFile, headMediaFile, mediaInDatabase } from "./media-files";

export async function putMedia(record: MediaRecord) {
  return (await media.save(record)) as MediaRecord;
}

export async function getMediaRecord(key: string) {
  return (await media.get(key)) as MediaRecord | null;
}

export async function listMediaRecords(): Promise<MediaRecord[]> {
  const items: MediaRecord[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 40; i++) {
    const page = await media.list({ limit: 200, cursor });
    items.push(...(page.items as MediaRecord[]));
    cursor = page.cursor;
    if (!cursor) break;
  }
  return items.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function setMediaAlt(key: string, alt: string) {
  const current = await media.get(key);
  if (!current) throw new Error("not_found");
  await media.save({ ...current, alt });
}

export async function deleteMediaRecord(key: string) {
  await media.remove(key);
  if (mediaInDatabase()) {
    await deleteMediaFile(key);
    return;
  }
  if (serverEnv.media.bucket) {
    await s3().send(new DeleteObjectCommand({ Bucket: serverEnv.media.bucket, Key: key }));
  }
}

/** Confirma que el archivo existe (en la base o en S3) y devuelve su tamaño y tipo reales. */
export async function headMediaObject(key: string) {
  if (mediaInDatabase()) {
    const file = await headMediaFile(key);
    if (!file) throw new Error("not_found");
    return file;
  }
  const res = await s3().send(new HeadObjectCommand({ Bucket: serverEnv.media.bucket, Key: key }));
  return { size: Number(res.ContentLength ?? 0), contentType: res.ContentType ?? "" };
}
