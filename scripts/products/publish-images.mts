/**
 * Sube imágenes (AVIF/JPG/PNG/WebP) al bucket de medios y fija la galería de un producto, en el orden dado.
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/products/publish-images.mts <slug> <archivo>...
 * Los archivos con prefijo "keep:" se añaden tal cual (clave ya existente en S3), p. ej. keep:products/2026/x.avif
 * La clave lleva hash del contenido: nunca se pisa un objeto cacheado por CloudFront.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import sharp from "sharp";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, s3, table } from "@/server/aws";
import { serverEnv } from "@/server/env";

const [slug, ...files] = process.argv.slice(2);
if (!slug || files.length === 0) throw new Error("uso: publish-images.mts <slug> <archivo|keep:clave>...");
const keys: string[] = [];
for (const f of files) {
  if (f.startsWith("keep:")) { keys.push(f.slice(5)); continue; }
  const raw = readFileSync(f);
  const avif = await sharp(raw).resize({ width: 1600, withoutEnlargement: true }).avif({ quality: 55, effort: 6 }).toBuffer();
  const hash = createHash("sha256").update(avif).digest("hex").slice(0, 8);
  const key = `products/2026/${slug}-${basename(f, extname(f)).replace(/[^a-z0-9-]/gi, "-").toLowerCase()}-${hash}.avif`;
  await s3().send(new PutObjectCommand({ Bucket: serverEnv.media.bucket, Key: key, Body: avif, ContentType: "image/avif", CacheControl: "public, max-age=31536000, immutable" }));
  console.log(`subida ${key} (${(avif.length / 1024).toFixed(0)} KB)`);
  keys.push(key);
}
await ddb().send(new UpdateCommand({
  TableName: table("products"), Key: { slug },
  UpdateExpression: "SET images = :i, updatedAt = :u",
  ExpressionAttributeValues: { ":i": keys.map((k) => `media:${k}`), ":u": new Date().toISOString() },
}));
console.log(`galería de ${slug}: ${keys.length} imágenes`);
