/**
 * Siembra DynamoDB desde el catálogo estático: productos (stock por opción y pesos en gramos),
 * ajustes de la tienda, descuentos (BIENVENIDA10) y el producto oculto `prueba-webpay-50`
 * (borrador de $50 para la validación de Transbank; se activa desde el admin).
 *
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/seed.mts [--force] [--dry-run]
 *
 * Por defecto NO pisa lo que ya existe (no resetea stock ni precios editados en el admin).
 * --force reemplaza productos/ajustes/descuentos de la semilla; --dry-run solo muestra lo que haría.
 */
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { seedStoredProducts } from "@/lib/catalog-seed";
import { ddb, table } from "@/server/aws";
import { DEFAULT_STORE_SETTINGS } from "@/server/repos/settings";
import type { DiscountCode, StoredProduct } from "@/server/types";

const force = process.argv.includes("--force");
const dryRun = process.argv.includes("--dry-run");

const now = new Date().toISOString();

const webpayTest: StoredProduct = {
  slug: "prueba-webpay-50",
  id: "cs-test-50",
  name: "Producto de prueba Webpay",
  tagline: "Solo para validar el pago con Transbank.",
  description: "Producto temporal de $50 para validar el flujo de pago con Webpay. No se muestra en la tienda mientras esté en borrador.",
  price: 50,
  category: "anillos",
  collection: "luz",
  material: "plata-925",
  tone: "plateado",
  images: ["static:anillo-halo-1.jpg", "static:anillo-halo-2.jpg"],
  stockByOption: { _: 20 },
  weightGrams: 5,
  details: [{ label: "Uso", value: "Validación de pagos (temporal)" }],
  badges: [],
  rating: 5,
  reviewCount: 0,
  status: "draft",
  releasedAt: now,
  updatedAt: now,
};

const discounts: DiscountCode[] = [
  {
    code: "BIENVENIDA10",
    kind: "percent",
    value: 10,
    label: "10% de bienvenida",
    active: true,
    uses: 0,
    createdAt: now,
  },
];

async function put(tableName: string, item: Record<string, unknown>, keyAttr: string, label: string, tally: Record<string, number>) {
  if (dryRun) {
    tally.planned = (tally.planned ?? 0) + 1;
    return;
  }
  try {
    await ddb().send(
      new PutCommand({
        TableName: table(tableName as never),
        Item: item,
        ...(force
          ? {}
          : {
              ConditionExpression: `attribute_not_exists(${keyAttr})`,
              ...(keyAttr.startsWith("#") ? { ExpressionAttributeNames: { [keyAttr]: keyAttr === "#k" ? "key" : keyAttr.slice(1) } } : {}),
            }),
      }),
    );
    tally.written = (tally.written ?? 0) + 1;
  } catch (error) {
    if ((error as { name?: string }).name === "ConditionalCheckFailedException") tally.skipped = (tally.skipped ?? 0) + 1;
    else throw new Error(`${label}: ${(error as Error).message}`);
  }
}

const products: Record<string, number> = {};
for (const product of [...seedStoredProducts, webpayTest]) {
  await put("products", product, "slug", product.slug, products);
}

const settings: Record<string, number> = {};
await put("settings", { key: "store", ...DEFAULT_STORE_SETTINGS, updatedAt: now }, "#k", "settings", settings);

const disc: Record<string, number> = {};
for (const d of discounts) await put("discounts", d, "code", d.code, disc);

console.log(`${dryRun ? "[dry-run] " : ""}${force ? "--force " : ""}productos:`, products, "· ajustes:", settings, "· descuentos:", disc);
console.log(`Catálogo semilla: ${seedStoredProducts.length} productos activos + 1 borrador (${webpayTest.slug}).`);
