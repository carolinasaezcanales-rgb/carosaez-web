/** Registro de imágenes subidas al bucket (tabla carosaez-media, pk `key`). */
import { DeleteCommand, GetCommand, PutCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import { clampLimit, decodeCursor, encodeCursor, nowIso } from "./util";

export type MediaItem = {
  /** Clave S3, p. ej. `products/2026/<uuid>.jpg`. */
  key: string;
  contentType?: string;
  size?: number;
  width?: number;
  height?: number;
  alt?: string;
  uploadedBy?: string;
  uploadedAt: string;
};

export const media = {
  async save(item: Omit<MediaItem, "uploadedAt"> & { uploadedAt?: string }): Promise<MediaItem> {
    const full: MediaItem = { ...item, uploadedAt: item.uploadedAt ?? nowIso() };
    await ddb().send(new PutCommand({ TableName: table("media"), Item: full }));
    return full;
  },
  async get(key: string): Promise<MediaItem | null> {
    const out = await ddb().send(new GetCommand({ TableName: table("media"), Key: { key } }));
    return (out.Item as MediaItem | undefined) ?? null;
  },
  async remove(key: string): Promise<void> {
    await ddb().send(new DeleteCommand({ TableName: table("media"), Key: { key } }));
  },
  async list(opts: { limit?: number; cursor?: string } = {}) {
    const out = await ddb().send(
      new ScanCommand({ TableName: table("media"), Limit: clampLimit(opts.limit, 60), ExclusiveStartKey: decodeCursor(opts.cursor) }),
    );
    const items = ((out.Items ?? []) as MediaItem[]).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    return { items, cursor: encodeCursor(out.LastEvaluatedKey) };
  },
};
