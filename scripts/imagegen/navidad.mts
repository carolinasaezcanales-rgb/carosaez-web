/**
 * Arte de la campaña de Navidad con Nano Banana 3, a partir de la foto real de la caja Caro Sáez.
 *
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/imagegen/navidad.mts [--only caja] [--n 2]
 *
 * Salida: originales PNG en ~/Desktop/CaroSaez-Entrega/arte-ia/navidad/ y la elegida (v1) en src/assets/photos/navidad-<id>.jpg (solo «caja» se usa en la tienda; «regalo» es para redes).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { generateImage, type AspectRatio } from "@/server/imagegen/gemini";

const args = process.argv.slice(2);
const opt = (name: string, fallback = "") => { const i = args.indexOf(`--${name}`); return i >= 0 ? (args[i + 1] ?? "") : fallback; };
const only = opt("only");
const n = Math.max(1, Number(opt("n", "1")));
const MODEL = "gemini-nano-banana-3";

const reference = { mimeType: "image/jpeg" as const, data: readFileSync(join(process.cwd(), "src/assets/photos/hero-caja.jpg")) };

const FIDELITY =
  "Keep the Caro Sáez box EXACTLY as in the reference photo: ivory linen-texture sliding box with the gold foil 'Caro Sáez JOYAS' logo and its four-point star, black velvet drawer, the faceted golden heart crystal pendant on a fine silver box chain, and the ivory suede pouch with the embossed logo. Do not invent or alter text, do not add any other lettering. Photorealistic luxury jewelry editorial photography, shallow depth of field, warm candle-like light, refined and minimal, never kitsch. No people, no Santa, no cartoon elements.";

const shots: { id: string; aspectRatio: AspectRatio; prompt: string }[] = [
  {
    id: "caja",
    aspectRatio: "4:5",
    prompt: `Christmas version of this product photo. ${FIDELITY} Scene: the same open box and pouch on the travertine stone slab, now dressed for Christmas: a few fresh pine sprigs, a sprig of red winter berries, two small matte gold glass baubles and a loose deep-red silk ribbon curling around the box. Background: very dark warm brown-green, with soft golden bokeh fairy lights and a hint of a blurred Christmas tree. Elegant palette of ivory, gold, deep forest green and a touch of burgundy.`,
  },
  {
    id: "regalo",
    aspectRatio: "16:9",
    prompt: `Wide Christmas still life for a website banner. ${FIDELITY} The closed Caro Sáez ivory box tied with a thin deep-red satin ribbon bow, next to the open box showing the golden heart necklace, resting on dark green velvet with pine branches, gold baubles and warm bokeh lights. Leave generous dark empty space on the LEFT half of the frame for text.`,
  },
];

const out = join(homedir(), "Desktop/CaroSaez-Entrega/arte-ia/navidad");
mkdirSync(out, { recursive: true });

for (const shot of shots.filter((s) => !only || s.id === only)) {
  for (let k = 1; k <= n; k++) {
    const tag = `${shot.id}-v${k}`;
    console.log(`generando ${tag} …`);
    try {
      const img = await generateImage({ prompt: shot.prompt, references: [reference], aspectRatio: shot.aspectRatio, imageSize: "2K", model: MODEL });
      writeFileSync(join(out, `${tag}.png`), img.data);
      const jpg = await sharp(img.data).resize({ width: 2000, withoutEnlargement: true }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
      writeFileSync(join(out, `${tag}.jpg`), jpg);
      if (k === 1) writeFileSync(join(process.cwd(), `src/assets/photos/navidad-${shot.id}.jpg`), jpg);
      console.log(`  ok ${tag} · modelo ${img.model}`);
    } catch (error) {
      console.error(`  FALLÓ ${tag}: ${error instanceof Error ? error.message : error}`);
    }
  }
}
