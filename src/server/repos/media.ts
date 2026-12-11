/**
 * Registro de imágenes subidas (pk `key`). Con PostgreSQL (`DATABASE_URL`): `store.media`, un documento por imagen
 * (los bytes viven aparte, en `store.media_files`); sin él, DynamoDB carosaez-media.
 */
import { DeleteCommand, GetCommand, PutCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import { postgres } from "@/server/postgres";
import { clampLimit, decodeCursor, encodeCursor, nowIso } from "./util";

const isPostgres = () => Boolean(process.env.DATABASE_URL);

export type MediaItem = {
  /** Clave del archivo, p. ej. `products/2026/<uuid>.avif`. */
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
    if (isPostgres()) {
      await postgres().query(
        'INSERT INTO store.media (document) VALUES ($1::jsonb) ON CONFLICT ("key") DO UPDATE SET document = EXCLUDED.document',
        [JSON.stringify(full)],
      );
      return full;
    }
    await ddb().send(new PutCommand({ TableName: table("media"), Item: full }));
    return full;
  },
  async get(key: string): Promise<MediaItem | null> {
    if (isPostgres()) {
      const { rows } = await postgres().query('SELECT document FROM store.media WHERE "key" = $1', [key]);
      return (rows[0]?.document as MediaItem | undefined) ?? null;
    }
    const out = await ddb().send(new GetCommand({ TableName: table("media"), Key: { key } }));
    return (out.Item as MediaItem | undefined) ?? null;
  },
  async remove(key: string): Promise<void> {
    if (isPostgres()) {
      await postgres().query('DELETE FROM store.media WHERE "key" = $1', [key]);
      return;
    }
    await ddb().send(new DeleteCommand({ TableName: table("media"), Key: { key } }));
  },
  async list(opts: { limit?: number; cursor?: string } = {}) {
    const limit = clampLimit(opts.limit, 60);
    if (isPostgres()) {
      // Cursor = posición (offset): la biblioteca es chica y se recorre entera, de la más nueva a la más vieja.
      const offset = Math.max(0, Number(decodeCursor(opts.cursor)?.offset) || 0);
      const { rows } = await postgres().query(
        "SELECT document FROM store.media ORDER BY document ->> 'uploadedAt' DESC, \"key\" LIMIT $1 OFFSET $2",
        [limit + 1, offset],
      );
      const items = rows.slice(0, limit).map((row) => row.document as MediaItem);
      return { items, cursor: rows.length > limit ? encodeCursor({ offset: offset + limit }) : undefined };
    }
    const out = await ddb().send(
      new ScanCommand({ TableName: table("media"), Limit: limit, ExclusiveStartKey: decodeCursor(opts.cursor) }),
    );
    const items = ((out.Items ?? []) as MediaItem[]).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    return { items, cursor: encodeCursor(out.LastEvaluatedKey) };
  },
};
