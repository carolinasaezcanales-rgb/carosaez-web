/**
 * Genera tomas de producto con Google Gemini guiadas por la dirección de arte de la marca.
 *
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/imagegen/generate.mts \
 *        [--shots 01,03]  [--size 2K]  [--n 1]  [--model gemini-3-pro-image]  [--dry]
 *
 * Salida: ~/Desktop/CaroSaez-Entrega/arte-ia/<producto>/ (originales PNG, AVIF/JPG livianos y index.html para revisar).
 * Cada llamada cuesta (modelo de pago): revisa con --dry y genera pocas tomas por vez.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { buildPrompt, COLLAR_LATIDO_LIBRE, SHOTS_LATIDO_LIBRE } from "@/server/imagegen/brief";
import { generateImage, type ReferenceImage } from "@/server/imagegen/gemini";

const args = process.argv.slice(2);
const opt = (name: string, fallback = "") => { const i = args.indexOf(`--${name}`); return i >= 0 ? (args[i + 1] ?? "") : fallback; };
const only = opt("shots").split(",").map((s) => s.trim()).filter(Boolean);
const size = (opt("size", "2K") as "1K" | "2K" | "4K");
const n = Math.max(1, Number(opt("n", "1")));
const model = opt("model") || undefined;
const dry = args.includes("--dry");

const product = COLLAR_LATIDO_LIBRE;
const shots = SHOTS_LATIDO_LIBRE.filter((s) => only.length === 0 || only.some((o) => s.id.startsWith(o)));
const refDir = join(process.cwd(), "scripts/imagegen/refs", product.key);
const load = (file: string): ReferenceImage => ({ mimeType: "image/jpeg", data: readFileSync(join(refDir, file)) });
const real = product.realRefs.map((r) => load(r.file));
const style = product.styleRef ? load(product.styleRef.file) : undefined;

const out = join(homedir(), "Desktop/CaroSaez-Entrega/arte-ia", product.key);
mkdirSync(join(out, "originales"), { recursive: true });
const cards: string[] = [];

for (const shot of shots) {
  const withStyle = shot.useStyleRef && !!style;
  const prompt = buildPrompt(product, shot, withStyle);
  if (dry) { console.log(`\n=== ${shot.id} (${shot.aspectRatio}) ===\n${prompt}\n`); continue; }
  for (let k = 1; k <= n; k++) {
    const tag = `${shot.id}-v${k}`;
    try {
      console.log(`generando ${tag} …`);
      const img = await generateImage({
        prompt, aspectRatio: shot.aspectRatio, imageSize: size, model,
        references: withStyle && style ? [...real, style] : real,
      });
      const png = join(out, "originales", `${tag}.png`);
      writeFileSync(png, img.data);
      const base = sharp(img.data);
      const meta = await base.metadata();
      const web = meta.width && meta.width > 1600 ? base.resize({ width: 1600 }) : base;
      await web.clone().avif({ quality: 55, effort: 6 }).toFile(join(out, `${tag}.avif`));
      await web.clone().jpeg({ quality: 86, mozjpeg: true }).toFile(join(out, `${tag}.jpg`));
      console.log(`  ok ${tag} · ${meta.width}x${meta.height} · modelo ${img.model}`);
      cards.push(`<figure><img src="${tag}.jpg"><figcaption><b>${shot.title}</b><br>${tag} · ${img.model}</figcaption></figure>`);
    } catch (error) {
      console.error(`  FALLÓ ${tag}: ${error instanceof Error ? error.message : error}`);
    }
  }
}
if (!dry && cards.length) {
  writeFileSync(join(out, "index.html"), `<!doctype html><meta charset=utf-8><title>Arte IA · ${product.name}</title><style>body{margin:0;padding:24px;background:#faf7f2;font:14px Montserrat,sans-serif;color:#3b322a}h1{font:400 28px Georgia,serif;color:#87674a}div{columns:3 360px;gap:16px}figure{margin:0 0 16px;break-inside:avoid}img{width:100%;display:block;border-radius:3px}figcaption{padding:6px 2px;color:#7a6e60}</style><h1>${product.name} · tomas generadas</h1><div>${cards.join("")}</div>`);
  console.log(`\nlisto: ${out}`);
}
