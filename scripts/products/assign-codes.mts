/**
 * Asigna SKU y EAN-13 propios a los productos que aún no los tienen (no toca los existentes).
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/products/assign-codes.mts [--dry]
 * Usa el prefijo GS1 de Ajustes; sin prefijo, el rango interno 200 (válido para inventario, no para marketplaces).
 */
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import { assignCodes } from "@/lib/identifiers";
import { listProducts } from "@/server/repos/products";
import { getSettings } from "@/server/repos/settings";

const dry = process.argv.includes("--dry");
const [products, settings] = await Promise.all([listProducts({ status: "all" }), getSettings()]);
console.log(`prefijo GS1: ${settings.gs1Prefix ?? "(vacío → rango interno 200)"}`);

for (const p of products) {
  const hasCodes = p.sku && (p.option ? p.variantCodes : p.ean);
  if (hasCodes) {
    console.log(`= ${p.slug}: ya tiene ${p.sku}`);
    continue;
  }
  const others = products.filter((o) => o.slug !== p.slug);
  const codes = assignCodes({ slug: p.slug, category: p.category, sku: p.sku, ean: p.ean, option: p.option, variantCodes: p.variantCodes }, others, settings.gs1Prefix);
  console.log(`+ ${p.slug}:`, JSON.stringify(codes));
  if (dry) continue;
  const sets = ["sku = :sku"];
  const values: Record<string, unknown> = { ":sku": codes.sku };
  if (codes.ean) { sets.push("ean = :ean"); values[":ean"] = codes.ean; }
  if (codes.variantCodes) { sets.push("variantCodes = :vc"); values[":vc"] = codes.variantCodes; }
  await ddb().send(
    new UpdateCommand({
      TableName: table("products"),
      Key: { slug: p.slug },
      UpdateExpression: `SET ${sets.join(", ")}`,
      ExpressionAttributeValues: values,
      ConditionExpression: "attribute_exists(slug)",
    }),
  );
}
