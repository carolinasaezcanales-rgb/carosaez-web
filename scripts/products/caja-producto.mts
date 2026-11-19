/**
 * Imagen "caja-nueva" de un producto: la caja firma abierta (banda kraft con logo, papel de seda, tarjeta con cinta) con la joya adentro.
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/products/caja-producto.mts <carpeta> [--tag v1] [--n 2]
 * <carpeta> = ~/Desktop/CaroSaez-Entrega/nuevos-productos/<lote>/ con spec.json y originales/principal-travertino-*.png (+ macro-detalle-*.png).
 * Salida: originales/caja-nueva-<tag>[k].png  (el elegido se renombra a caja-nueva-v1.png, que es el que usa publicar-lote).
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { generateImage, type ReferenceImage } from "@/server/imagegen/gemini";

const [dirArg, ...rest] = process.argv.slice(2);
if (!dirArg) throw new Error("uso: caja-producto.mts <carpeta> [--tag v1] [--n 2]");
const dir = resolve(dirArg.replace(/^~/, homedir()));
const opt = (n: string, d = "") => { const i = rest.indexOf(`--${n}`); return i >= 0 ? (rest[i + 1] ?? d) : d; };
const tag = opt("tag", "v1");
const n = Math.max(1, Number(opt("n", "2")));
const spec = JSON.parse(readFileSync(join(dir, "spec.json"), "utf8")) as { name: string; category: string; tone: string; direction?: string; refs: string[] };

const BOX = join(homedir(), "Desktop/CaroSaez-Entrega/empaque/caja-abierta-banda-v2.png");
const ref = async (f: string, edge = 1400): Promise<ReferenceImage> => ({
  mimeType: "image/jpeg",
  data: await sharp(readFileSync(f)).rotate().resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer(),
});
const pick = (prefix: string) => {
  const f = readdirSync(join(dir, "originales")).filter((x) => x.startsWith(prefix) && x.endsWith(".png")).sort().pop();
  return f ? join(dir, "originales", f) : null;
};
const principal = pick("principal-travertino");
const macro = pick("macro-detalle");
if (!principal) throw new Error("falta originales/principal-travertino-*.png");

const refs = [await ref(BOX), await ref(principal), ...(macro ? [await ref(macro)] : []), await ref(join(dir, "refs", readdirSync(join(dir, "refs")).sort()[0]))];
const kind = spec.category === "collares" ? "necklace" : spec.category === "aros" ? "pair of earrings" : "jewelry piece";
const placement = spec.category === "collares"
  ? "The necklace rests on the cream linen cushion in a soft relaxed curve, the pendant clearly visible in the center and the chain gently draped around it."
  : "The earrings rest side by side on the cream linen cushion, both clearly visible.";
const prompt = [
  "Create ONE photorealistic professional product photograph.",
  `REFERENCE IMAGES: Image 1 is the EXACT packaging to reproduce (the Caro Sáez gift box). Images 2 onward are the real jewelry product "${spec.name}" (source of truth for the jewelry design).`,
  "TASK: Recreate the scene of Image 1 with the same camera angle, light and styling: the same rigid cream box with a pink base, its lid resting slightly open and propped on the box, the SAME kraft paper band around the lid exactly as in Image 1 (same copper-foil olive branch ornament and the same wordmark — do NOT redraw or duplicate the band design, do NOT add any other text), cream tissue paper, linen cushion, the handmade-paper card envelope tied with a linen ribbon, a sprig of olive and the travertine surface.",
  `The ONLY change: inside the box, on the cushion, place the jewelry from Images 2 onward INSTEAD of the piece shown in Image 1. ${placement} Reproduce the jewelry EXACTLY as in its reference photographs: same shape, proportions, stones, chain and finish; ${spec.tone === "plateado" ? "cool bright silver tone" : "warm yellow gold tone"}. Do not invent any element; exactly one ${kind}.`,
  spec.direction ? `Jewelry note: ${spec.direction}` : "",
  "FORBIDDEN: any extra text, duplicated or misspelled wordmark, extra jewelry, extra pieces, plastic look, harsh flash. Output only the final image.",
].filter(Boolean).join("\n\n");

mkdirSync(join(dir, "originales"), { recursive: true });
for (let k = 1; k <= n; k++) {
  const name = `caja-nueva-${tag}${n > 1 ? `-${k}` : ""}`;
  try {
    console.log(`generando ${name} …`);
    const img = await generateImage({ prompt, aspectRatio: "4:5", imageSize: "2K", references: refs });
    writeFileSync(join(dir, "originales", `${name}.png`), img.data);
    await sharp(img.data).resize({ width: 1000, withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(join(dir, "originales", `${name}.jpg`));
    console.log(`  ok ${name} (${img.model})`);
  } catch (e) {
    console.error(`  FALLÓ ${name}: ${e instanceof Error ? e.message : e}`);
  }
}
