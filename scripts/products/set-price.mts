// Fija el precio de venta (CLP con IVA) de un producto sin tocar el resto de su ficha.
//   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/products/set-price.mts <slug> <precio>
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
const [slug, raw] = process.argv.slice(2);
const price = Number(raw);
if (!slug || !Number.isInteger(price) || price <= 0) throw new Error("uso: set-price.mts <slug> <precio entero>");
await ddb().send(new UpdateCommand({
  TableName: table("products"), Key: { slug },
  UpdateExpression: "SET price = :p, updatedAt = :u", ConditionExpression: "attribute_exists(slug)",
  ExpressionAttributeValues: { ":p": price, ":u": new Date().toISOString() },
}));
console.log("precio fijado", slug, price);
