/**
 * Primer producto real: Collar Latido Libre (ref. proveedor MIA007CO).
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/products/collar-latido-libre.mts <hero.jpg> <detalle.jpg>
 * Comprime a AVIF, sube a S3 (/media/*) y guarda el producto en DynamoDB. Idempotente (misma clave = mismo objeto).
 */
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, s3, table } from "@/server/aws";
import { serverEnv } from "@/server/env";
import type { StoredProduct } from "@/server/types";

const [heroPath, detailPath] = process.argv.slice(2);
if (!heroPath || !detailPath) throw new Error("uso: collar-latido-libre.mts hero.jpg detalle.jpg");

const slug = "collar-latido-libre";
const keys = [`products/2026/${slug}-v1-1.avif`, `products/2026/${slug}-v1-2.avif`];
const inputs = [heroPath, detailPath];
const widths = [1600, 1200];

for (const [i, key] of keys.entries()) {
  const avif = await sharp(readFileSync(inputs[i]!)).resize({ width: widths[i], withoutEnlargement: true })
    .avif({ quality: 52, effort: 6, chromaSubsampling: "4:4:4" }).toBuffer();
  await s3().send(new PutObjectCommand({
    Bucket: serverEnv.media.bucket, Key: key, Body: avif, ContentType: "image/avif",
    CacheControl: "public, max-age=31536000, immutable",
  }));
  console.log(`subida ${key}: ${(avif.length / 1024).toFixed(0)} KB`);
}

const now = new Date().toISOString();
const product: StoredProduct = {
  slug,
  id: "cs-001",
  // Código del fabricante: PRIVADO (solo admin). SKU y EAN-13 propios se asignan al guardar desde el admin.
  supplierCode: "MIA007CO",
  name: "Collar Latido Libre",
  tagline: "Un corazón que late y una pluma que vuela.",
  description:
    "Dos cadenas, dos símbolos. Una cadena serpiente muy fina lleva una pluma dorada; la otra, un corazón pequeño y pulido. " +
    "Se usan juntas, a distintas alturas, como un collar doble que acompaña cualquier look de todos los días. " +
    "Acero quirúrgico con baño de oro 18k, con cierre mosquetón y cadena extensora para ajustar el largo.",
  price: 9990,
  // Costo de compra real (etiqueta del proveedor), CLP. Solo admin; el precio de venta lo decide la dueña.
  costPrice: 9990,
  category: "collares",
  collection: "esencia",
  material: "acero-quirurgico",
  tone: "dorado",
  images: keys.map((k) => `media:${k}`),
  stockByOption: { _: 10 },
  weightGrams: 12,
  details: [
    { label: "Material", value: "Acero quirúrgico con baño de oro 18k" },
    { label: "Diseño", value: "Collar doble: cadena serpiente con pluma y cadena fina con corazón" },
    { label: "Cierre", value: "Mosquetón con cadena extensora ajustable" },
    { label: "Colección", value: "Esencia · acero quirúrgico para todos los días" },
  ],
  badges: ["nuevo"],
  rating: 0,
  reviewCount: 0,
  featured: true,
  status: "active",
  releasedAt: now,
  updatedAt: now,
};
await ddb().send(new PutCommand({ TableName: table("products"), Item: product }));
console.log(`producto guardado: ${slug}`);
