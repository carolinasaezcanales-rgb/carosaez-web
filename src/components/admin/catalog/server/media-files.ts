import "server-only";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { postgres } from "@/server/postgres";
import { newMediaKey } from "./media-keys";

/**
 * Imágenes subidas desde el panel cuando la tienda usa PostgreSQL (`DATABASE_URL`): los bytes se guardan en
 * `store.media_files` (de donde los sirve `/media/[...path]`) en vez de en el bucket S3.
 *
 * Toda foto se convierte a AVIF: la ruta pública solo entrega `products/*.avif`, y así pesan lo mismo que las que
 * ya tiene la tienda. Se respeta la orientación de la cámara y se limita el lado mayor a 2400 px.
 */
export const mediaInDatabase = () => Boolean(process.env.DATABASE_URL);

const MAX_SIDE = 2400;

export type StoredMediaFile = { key: string; contentType: "image/avif"; size: number; width?: number; height?: number };

export async function saveMediaFile(input: Buffer): Promise<StoredMediaFile> {
  const { data, info } = await sharp(input, { failOn: "error" })
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .avif({ quality: 60, effort: 4 })
    .toBuffer({ resolveWithObject: true });
  const key = newMediaKey("image/avif");
  const sha256 = createHash("sha256").update(data).digest("hex");
  await postgres().query(
    "INSERT INTO store.media_files (object_key, content_type, sha256, content) VALUES ($1, 'image/avif', $2, $3)",
    [key, sha256, data],
  );
  return { key, contentType: "image/avif", size: data.length, width: info.width, height: info.height };
}

/** Tipo y tamaño reales de un archivo guardado, o `null` si no existe. */
export async function headMediaFile(key: string): Promise<{ size: number; contentType: string } | null> {
  const { rows } = await postgres().query(
    "SELECT content_type, octet_length(content)::int AS size FROM store.media_files WHERE object_key = $1",
    [key],
  );
  return rows[0] ? { size: Number(rows[0].size), contentType: String(rows[0].content_type) } : null;
}

export async function deleteMediaFile(key: string) {
  await postgres().query("DELETE FROM store.media_files WHERE object_key = $1", [key]);
}
