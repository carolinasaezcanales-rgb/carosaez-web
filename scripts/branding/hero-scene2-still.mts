/**
 * Foto de la escena 2 de la portada: otra modelo (más joven) con otro collar, mismo encuadre y luz que la escena 1.
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/branding/hero-scene2-still.mts [n] [tag]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { generateImage, type ReferenceImage } from "@/server/imagegen/gemini";

const n = Number(process.argv[2] ?? 3), tag = process.argv[3] ?? "v1";
const OUT = join(homedir(), "Desktop/CaroSaez-Entrega/video-portada/escena2");
const P23 = join(homedir(), "Desktop/CaroSaez-Entrega/nuevos-productos/p23/originales");
const ref = async (f: string): Promise<ReferenceImage> => ({ mimeType: "image/jpeg", data: await sharp(readFileSync(f)).rotate().resize({ width: 1500, height: 1500, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer() });
const refs = [await ref(join(P23, "principal-travertino-v1.png")), await ref(join(P23, "macro-detalle-v1.png")), await ref(join(P23, "puesto-v1.png")), await ref(join(process.cwd(), "src/assets/photos/hero-portrait.jpg"))];
const prompt = `Create ONE photorealistic professional editorial portrait photograph, 4:5 vertical.
REFERENCE IMAGES: the first three are real photographs of the jewelry piece (source of truth for its design): a necklace with a very fine silver chain and ONE iridescent aurora-borealis crystal teardrop pendant on a polished silver bail (the drop is about 3 cm long, translucent with pink, violet and blue-green reflections). The LAST image is ONLY a composition and lighting reference: copy its exact framing (head near the top, shoulders and upper chest visible, pendant resting at about 72% of the image height, centered), the soft window light from the upper left, the warm beige background with a tall curtain and window, and the white linen shirt look. The woman must be a COMPLETELY DIFFERENT person from the woman in that last image.
SUBJECT: a Chilean young woman who looks 22 to 24 years old (never older than 25): a youthful, fresh, glowing look, smooth luminous skin with absolutely no lines or wrinkles, soft rounded cheeks, a few very light freckles, chestnut-brown wavy shoulder-length hair with soft curtain bangs, bright natural eyes, relaxed calm expression with a hint of a smile, three-quarter view, gaze off-camera toward the window. She wears a plain ivory ribbed-knit top with a soft V neckline (no other jewelry, no earrings visible) and the aurora crystal teardrop necklace EXACTLY as in the product references, the drop resting centered on her sternum, sharp, clearly visible, true scale.
LOOK: a real photograph, full-frame camera, 85mm lens, f/2, warm white balance, natural skin texture with pores, subtle film grain, quiet luxury, warm neutrals only (cream, sand, beige). FORBIDDEN: any text, letters, logos, watermarks; extra jewelry; distorted anatomy; plastic skin; harsh flash.
Output only the final image.`;
await Promise.all(Array.from({ length: n }, async (_, i) => {
  try {
    const img = await generateImage({ prompt, aspectRatio: "4:5", imageSize: "2K", references: refs });
    const file = join(OUT, `still-${tag}-${i + 1}.png`);
    writeFileSync(file, img.data);
    await sharp(img.data).resize({ width: 900 }).jpeg({ quality: 82 }).toFile(file.replace(".png", ".jpg"));
    console.log("ok", file.split("/").pop());
  } catch (e) { console.error("falló", i + 1, (e as Error).message); }
}));
