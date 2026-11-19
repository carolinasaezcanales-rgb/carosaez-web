/**
 * Publica y ACTIVA productos de un lote ya generado (spec.json + gallery.json en cada carpeta).
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/products/publicar-lote.mts p21 p22 …
 * Usa la misma ruta que crear-producto.mts --publish (sube AVIF, asigna SKU/EAN, precio sugerido por la política) y luego pasa el producto a «active».
 */
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { getProduct, saveProduct } from "@/server/repos/products";

const lots = process.argv.slice(2);
if (!lots.length) throw new Error("uso: publicar-lote.mts <lote>...");
for (const lot of lots) {
  const dir = join(homedir(), "Desktop/CaroSaez-Entrega/nuevos-productos", lot);
  const out = execFileSync("node", ["--no-warnings", "--env-file=.env.local", "--import", "./scripts/alias-register.mjs", "scripts/products/crear-producto.mts", dir, "--publish"], { encoding: "utf8" });
  console.log(out.split("\n").filter((l) => l.startsWith("producto guardado")).join("\n"));
  const slug = JSON.parse(await import("node:fs").then((fs) => fs.readFileSync(join(dir, "spec.json"), "utf8"))).slug as string;
  const p = await getProduct(slug);
  if (!p) throw new Error(`no quedó guardado ${slug}`);
  await saveProduct({ ...p, status: "active" }, "agente-producto (activación del lote)");
  console.log(`activo: ${slug} · $${p.price}`);
}

// CloudFront guarda las páginas hasta 5 min (y sirve copias viejas mientras revalida): se invalida para que los productos se vean al tiro.
const inv = execFileSync("aws", ["--profile", "neuramorphic", "--region", "us-east-1", "cloudfront", "create-invalidation", "--distribution-id", "E1QDAW4L5FRR73", "--paths", "/*", "--query", "Invalidation.Id", "--output", "text"], { encoding: "utf8" }).trim();
console.log(`CloudFront invalidado (${inv}); reiniciar el servicio con deploy/aws/refresh-env.sh si el home aún muestra el catálogo anterior.`);
