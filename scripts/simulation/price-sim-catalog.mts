/**
 * Mismo análisis de demanda por segmento (ABC1 / C1 / C2) que el del Collar Latido Libre, aplicado a TODOS los productos con costo cargado.
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/simulation/price-sim-catalog.mts [--all] [--apply]
 *   --all    incluye también los borradores (por defecto solo los activos)
 *   --rank   ordena por ganancia esperada por 1.000 visitas (escenario base, precio robusto): el «cálculo» que decide qué va en la portada
 *   --feature N  (con --all) marca como destacados los N mejores y desmarca el resto
 *   --apply  fija en cada producto simulado el precio ROBUSTO (los activos incluidos: úsalo con cuidado)
 * SUPUESTO CLAVE (no hay datos públicos): el valor percibido SIN experiencia de un producto ≈ múltiplo de su costo de compra
 * (ABC1 1,90× · C1 1,60× · C2 1,20×; calibrado con el collar: 19.000 / 16.000 / 12.000 sobre un costo de 9.990). Con la experiencia de marca
 * (caja, tarjeta, bolsa) sube ×1,45 / ×1,35 / ×1,20; marca nueva sin reseñas ×0,92. Reemplázalo por datos reales cuando existan.
 * Precio «robusto» = el que maximiza el peor caso (maximin) entre 6 casos: 3 escenarios de valor percibido × 2 audiencias.
 */
import { packagingPerUnit } from "@/lib/pricing";
import { listProducts } from "@/server/repos/products";
import { getSettings } from "@/server/repos/settings";

const SEG = {
  ABC1: { k: 1.9, exp: 1.45, interest: 1.0 },
  C1: { k: 1.6, exp: 1.35, interest: 0.9 },
  C2: { k: 1.2, exp: 1.2, interest: 0.75 },
} as const;
const TRUST = 0.92, SIGMA = 0.35, INTEREST = 0.087;
// Decisión de la dueña (1-nov-2026): la plata 925 vale más; su valor percibido sube un 30 % sobre un producto de acero del mismo costo.
const MATERIAL_VALUE: Record<string, number> = { "plata-925": 1.3, "plata-925-bano-oro": 1.3 };
const SCEN = [0.8, 1, 1.25];
const MIXES = [{ ABC1: 0.2, C1: 0.35, C2: 0.45 }, { ABC1: 0.35, C1: 0.4, C2: 0.25 }];

// Φ de la normal estándar (Abramowitz-Stegun)
function Phi(x: number) { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989423 * Math.exp((-x * x) / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }
const pBuy = (P: number, median: number) => 1 - Phi(Math.log(P / median) / SIGMA);
const psych = (x: number) => (x >= 12000 ? Math.round(x / 1000) * 1000 - 10 : Math.round(x / 500) * 500 - 10);
const fmt = (n: number) => Math.round(n).toLocaleString("es-CL");

const settings = await getSettings();
const p = settings.pricing!;
const withDrafts = process.argv.includes("--all");
const apply = process.argv.includes("--apply");
const products = (await listProducts({ status: withDrafts ? "all" : "active" })).filter((x) => x.status !== "archived");
const robust: Record<string, number> = {};
const power: Record<string, number> = {};
const rows: string[] = [], missing: string[] = [];
for (const prod of products) {
  const cost = prod.costPrice;
  if (!cost) { missing.push(prod.slug); continue; }
  const unitCost = (p.vatRecoverable ? cost / (1 + p.vatRate) : cost) + packagingPerUnit(p, 1);
  const profitAt = (P: number) => (P / (1 + p.vatRate)) * (1 - p.paymentFeeRate - p.returnsRate - p.freeShippingRate) - unitCost;
  const grid = [...new Set([...Array(31)].map((_, i) => psych(unitCost * (1.2 + i * 0.1))).concat([prod.price]))].sort((a, b) => a - b).filter((P) => P > unitCost / 0.9);
  const cases: number[][] = [];
  for (const mix of MIXES) for (const s of SCEN) {
    cases.push(grid.map((P) => {
      let conv = 0;
      for (const [seg, v] of Object.entries(SEG)) conv += (mix as Record<string, number>)[seg] * Math.min(1, INTEREST * v.interest * pBuy(P, cost * (MATERIAL_VALUE[prod.material] ?? 1) * v.k * v.exp * TRUST * s));
      return conv * 1000 * profitAt(P);
    }));
  }
  const rel = grid.map((_, j) => cases.map((c) => c[j] / Math.max(...c.map((x) => x)) ));
  const score = rel.map((r) => ({ min: Math.min(...r), avg: r.reduce((a, b) => a + b, 0) / r.length }));
  let best = 0; score.forEach((s, j) => { if (s.min > score[best].min + 1e-9 || (Math.abs(s.min - score[best].min) < 1e-9 && s.avg > score[best].avg)) best = j; });
  const cur = grid.indexOf(prod.price);
  const baseCase = cases[1]; const optBase = grid[baseCase.indexOf(Math.max(...baseCase))];
  robust[prod.slug] = grid[best];
  power[prod.slug] = (cases[1][best] + cases[4][best]) / 2; // escenario base de las dos audiencias
  rows.push(`${prod.slug.padEnd(30)} costo ${fmt(cost).padStart(7)} | actual ${fmt(prod.price).padStart(7)} (${(score[cur].min * 100).toFixed(0)}% del máx. en el peor caso) | óptimo base ${fmt(optBase).padStart(7)} | ROBUSTO ${fmt(grid[best]).padStart(7)} (peor caso ${(score[best].min * 100).toFixed(0)}%, prom. ${(score[best].avg * 100).toFixed(0)}%) | ganancia/unidad ${fmt(profitAt(grid[best])).padStart(6)}`);
}
console.log(rows.join("\n") || "(ningún producto tiene costo cargado)");
console.log(`\nSin costo (no se puede simular): ${missing.length} productos`);
if (missing.length) console.log(missing.join(", "));
if (apply) {
  const { UpdateCommand } = await import("@aws-sdk/lib-dynamodb");
  const { ddb, table } = await import("@/server/aws");
  for (const [slug, price] of Object.entries(robust)) {
    if (slug === "collar-latido-libre") continue; // precio fijado por la dueña: $24.990
    await ddb().send(new UpdateCommand({ TableName: table("products"), Key: { slug }, ConditionExpression: "attribute_exists(slug)", UpdateExpression: "SET price = :p, updatedAt = :u", ExpressionAttributeValues: { ":p": price, ":u": new Date().toISOString() } }));
    console.log(`precio fijado ${slug}: ${fmt(price)}`);
  }
}
if (process.argv.includes("--rank")) {
  const ordered = Object.entries(power).sort((a, b) => b[1] - a[1]);
  console.log("\nRANKING · ganancia esperada por 1.000 visitas (CLP, escenario base, precio robusto)");
  ordered.forEach(([slug, v], i) => console.log(`${String(i + 1).padStart(2)}. ${slug.padEnd(30)} ${fmt(v).padStart(8)}  (precio ${fmt(robust[slug])})`));
  const n = Number(process.argv[process.argv.indexOf("--feature") + 1]);
  if (process.argv.includes("--feature") && n > 0) {
    const { UpdateCommand } = await import("@aws-sdk/lib-dynamodb");
    const { ddb, table } = await import("@/server/aws");
    const top = new Set(ordered.slice(0, n).map(([s]) => s));
    for (const [slug] of ordered) {
      await ddb().send(new UpdateCommand({ TableName: table("products"), Key: { slug }, ConditionExpression: "attribute_exists(slug)", UpdateExpression: "SET featured = :f", ExpressionAttributeValues: { ":f": top.has(slug) } }));
    }
    console.log(`\nDestacados (${n}): ${[...top].join(", ")}`);
  }
}
