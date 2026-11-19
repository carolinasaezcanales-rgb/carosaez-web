/**
 * Producto de prueba de pago ($50) para validar Webpay Plus en producción.
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/products/prueba-de-pago.mts
 * Para retirarlo: desde el admin (Productos → Archivar) o poner status "archived" en la tabla.
 */
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import type { StoredProduct } from "@/server/types";

const now = new Date().toISOString();
const product: StoredProduct = {
  slug: "prueba-de-pago",
  id: "TEST-PAGO-50",
  name: "Prueba de pago",
  tagline: "Producto interno para validar el pago con Webpay.",
  description:
    "Producto de prueba para verificar el flujo de compra, el pago con Webpay Plus y los correos de confirmación. " +
    "No es una joya a la venta.",
  price: 50,
  costPrice: 0,
  category: "collares",
  collection: "esencia",
  material: "acero-quirurgico",
  tone: "dorado",
  images: ["media:products/2026/collar-latido-libre-01-hero-travertino-v1-a7767cca.avif"],
  stockByOption: { _: 20 },
  weightGrams: 1,
  details: [{ label: "Uso", value: "Prueba interna de pagos" }],
  badges: [],
  rating: 0,
  reviewCount: 0,
  featured: false,
  status: "active",
  releasedAt: now,
  updatedAt: now,
};
await ddb().send(new PutCommand({ TableName: table("products"), Item: product }));
console.log(`producto guardado en ${table("products")}: ${product.slug} · $${product.price}`);
