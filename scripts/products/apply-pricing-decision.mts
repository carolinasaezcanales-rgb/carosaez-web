// Decisión de precio del dueño (1-nov-2026): collar-latido-libre a $24.990 y política con margen objetivo 37 % / mínimo 25 %.
//   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/products/apply-pricing-decision.mts
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { suggestPrice } from "@/lib/pricing";
import { ddb, table } from "@/server/aws";
import { listProducts } from "@/server/repos/products";
import { getSettings, saveSettings } from "@/server/repos/settings";

const settings = await getSettings();
const pricing = { ...settings.pricing!, targetMargin: 0.37, minMargin: 0.25 };
await saveSettings({ ...settings, pricing }, "dueña (decisión de precio)");
await ddb().send(new UpdateCommand({
  TableName: table("products"), Key: { slug: "collar-latido-libre" }, ConditionExpression: "attribute_exists(slug)",
  UpdateExpression: "SET price = :p, updatedAt = :u", ExpressionAttributeValues: { ":p": 24990, ":u": new Date().toISOString() },
}));
const all = await listProducts({ status: "all" });
const p = all.find((x) => x.slug === "collar-latido-libre")!;
const s = suggestPrice(p, pricing, all.filter((x) => x.slug !== p.slug));
console.log(JSON.stringify({ precioActual: p.price, costo: p.costPrice, minimo: s.minimum, sugerido: s.suggested, premium: s.premium, margenActual: s.currentMargin, confianza: s.confidence }));
