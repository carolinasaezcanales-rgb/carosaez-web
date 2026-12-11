/**
 * Navidad 2026 · arte para redes con Nano Banana 3 (sin texto: el texto se compone después en redes-navidad.mjs).
 *
 *   NODE_EXTRA_CA_CERTS=<ca.pem> node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs \
 *     scripts/branding/redes-navidad-arte.mts [--only kit-aleteo,fondo-story] [--tag v1]
 *
 * Lee   ~/Desktop/CaroSaez-Entrega/redes-navidad/.fuentes/<slug>-caja-oficial-*.jpg (fotos reales de la tienda)
 * Deja  ~/Desktop/CaroSaez-Entrega/redes-navidad/.arte/<id>-<tag>.png
 * Cada llamada es de pago: una por toma, sin reintentos.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { generateImage, type AspectRatio, type ReferenceImage } from "@/server/imagegen/gemini";

const args = process.argv.slice(2);
const opt = (name: string, fallback = "") => { const i = args.indexOf(`--${name}`); return i >= 0 ? (args[i + 1] ?? fallback) : fallback; };
const only = opt("only").split(",").map((s) => s.trim()).filter(Boolean);
const tag = opt("tag", "v1");
const MODEL = "gemini-nano-banana-3";

const BASE = join(homedir(), "Desktop/CaroSaez-Entrega/redes-navidad");
const SRC = join(BASE, ".fuentes");
const OUT = join(BASE, ".arte");
mkdirSync(OUT, { recursive: true });

const boxPhoto = (slug: string): ReferenceImage => {
  const file = readdirSync(SRC).find((f) => f.startsWith(`${slug}-caja-oficial`) && f.endsWith(".jpg"));
  if (!file) throw new Error(`Falta la foto de caja de ${slug}`);
  return { mimeType: "image/jpeg", data: readFileSync(join(SRC, file)) };
};

const KEEP =
  "This is a real product photo of a Caro Sáez jewelry box. Keep the box, its gold-foil 'Caro Sáez JOYAS' logo, the black velvet insert, the suede pouch and ESPECIALLY THE JEWELRY EXACTLY as they are: same pieces, same count, same shapes, colors, stones and positions. Do not add, remove or redesign any jewelry and do not add any text or lettering. Keep the same camera angle and framing.";
const XMAS =
  "Restyle ONLY the surroundings and the light for an elegant Christmas campaign: replace the daylight with warm, intimate evening light; around the box add a few fresh pine sprigs, two or three small matte gold baubles, a sprig of red winter berries and a loose deep-burgundy satin ribbon; the background falls off into a dark forest green with soft golden bokeh fairy lights. Refined, minimal, luxurious, editorial jewelry photography. No snow spray, no Santa, nothing cartoonish.";

type Shot = { id: string; aspectRatio: AspectRatio; prompt: string; references?: ReferenceImage[] };
const productShot = (slug: string): Shot => ({ id: slug, aspectRatio: "4:5", prompt: `${KEEP}\n\n${XMAS}`, references: [boxPhoto(slug)] });

const PLATE =
  "Empty dark forest-green velvet surface, photographed from above at a slight angle, with fresh pine branches entering from the edges, a few matte gold baubles, sprigs of red winter berries and a curling deep-burgundy satin ribbon, warm golden bokeh fairy lights. Luxurious, calm, editorial. Absolutely no text, no products, no jewelry, no boxes, no people.";

const shots: Shot[] = [
  ...["kit-tres-auroras", "aros-hilo-de-estrellas", "collar-latido-libre", "collar-inicial-a-cristales", "kit-aleteo", "kit-jardin-de-cristal", "collar-querencias"].map(productShot),
  { id: "fondo-feed", aspectRatio: "4:5", prompt: `${PLATE} Keep the CENTER of the frame (about 70 % of the width and height) completely empty and calm for typography; decorations only along the edges.` },
  { id: "fondo-story", aspectRatio: "9:16", prompt: `${PLATE} Vertical composition: decorations only along the top and bottom edges; the middle 70 % of the frame is empty, calm velvet for typography.` },
];

for (const shot of shots.filter((s) => only.length === 0 || only.includes(s.id))) {
  const file = join(OUT, `${shot.id}-${tag}.png`);
  if (existsSync(file)) { console.log(`ya existe ${shot.id}-${tag}`); continue; }
  console.log(`generando ${shot.id}-${tag} …`);
  try {
    const img = await generateImage({ prompt: shot.prompt, references: shot.references, aspectRatio: shot.aspectRatio, imageSize: "2K", model: MODEL, fallbackModels: [] });
    writeFileSync(file, img.data);
    console.log(`  ok ${shot.id}-${tag} · ${img.model}`);
  } catch (error) {
    console.error(`  FALLÓ ${shot.id}: ${error instanceof Error ? error.message : error}`);
  }
}
