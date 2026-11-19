// Reordena las imágenes de un producto sin tocar los objetos de S3. Uso: set-images.mts <slug> <key1> <key2> ...
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
const [slug, ...keys] = process.argv.slice(2);
if (!slug || keys.length === 0) throw new Error("uso: set-images.mts <slug> <clave>...");
await ddb().send(new UpdateCommand({
  TableName: table("products"), Key: { slug },
  UpdateExpression: "SET images = :i, updatedAt = :u",
  ExpressionAttributeValues: { ":i": keys.map((k) => `media:${k}`), ":u": new Date().toISOString() },
}));
console.log("ok", slug, keys.length);
