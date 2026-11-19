/**
 * Fotograma de partida 9:16 para el video de la portada: la foto original queda intacta arriba (mismo encuadre y misma posición del
 * collar) y el resto se extiende hacia abajo con la camisa. El video se recorta luego al 4:5 de la foto, así el punto comprable coincide.
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/branding/hero-frame.mts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { generateImage } from "@/server/imagegen/gemini";

const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const SRC = arg("src", join(process.cwd(), "src/assets/photos/hero-portrait.jpg"));
const OUT = arg("out", join(homedir(), "Desktop/CaroSaez-Entrega/video-portada"));
const W = 1080, H = 1920;
const topH = Math.round((W * 5) / 4); // 1350: la foto 4:5 a todo el ancho
const original = await sharp(readFileSync(SRC)).resize(W, topH, { fit: "cover" }).jpeg({ quality: 95 }).toBuffer();
// Lienzo 9:16: foto arriba, y abajo un relleno neutro para que el modelo sepa dónde extender.
const canvas = await sharp({ create: { width: W, height: H, channels: 3, background: "#d8cbb9" } }).composite([{ input: original, left: 0, top: 0 }]).jpeg({ quality: 92 }).toBuffer();
writeFileSync(join(OUT, "frame-lienzo.jpg"), canvas);
const prompt = [
  "Outpaint this photograph. The image is a 9:16 canvas: the TOP part (exactly the first 70% of the height) is the real photograph and must stay PIXEL-IDENTICAL: same woman, same face, hair, white linen shirt, necklace, window light.",
  "Fill ONLY the grey bottom band by naturally continuing the scene downward: the open-collar white linen shirt, her torso and arms resting calmly, soft warm window light and the same warm beige curtain background. Seamless, photorealistic, same film grain and color. No new jewelry, no text.",
  "Output a 9:16 image.",
].join(" ");
const img = await generateImage({ prompt, aspectRatio: "9:16", imageSize: "2K", references: [{ mimeType: "image/jpeg", data: canvas }] });
const gen = await sharp(img.data).resize(W, H, { fit: "cover" }).toBuffer();
// Garantía: la parte superior es EXACTAMENTE la foto original, con una transición suave de 90 px.
const fade = 90;
const mask = Buffer.alloc(W * topH, 255);
for (let y = topH - fade; y < topH; y++) mask.fill(Math.round(255 * (1 - (y - (topH - fade)) / fade)), y * W, (y + 1) * W);
const topLayer = await sharp(original).ensureAlpha().joinChannel(await sharp(mask, { raw: { width: W, height: topH, channels: 1 } }).png().toBuffer()).png().toBuffer();
await sharp(gen).composite([{ input: topLayer, left: 0, top: 0 }]).jpeg({ quality: 95 }).toFile(join(OUT, "frame-916.jpg"));
console.log("listo: frame-916.jpg");
