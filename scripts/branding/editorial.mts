/**
 * Imágenes editoriales de portada con modelos (Gemini), ancladas a las fotos reales de cada joya.
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/branding/editorial.mts --generate [--shots a,b] [--tag v1] [--size 2K]
 *   ... --install seleccion.json   copia las elegidas a src/assets/photos/ (recorte "cover" al tamaño exacto; respalda las anteriores)
 * Salida: ~/Desktop/CaroSaez-Entrega/branding-home/originales/<toma>-<tag>.png (+ .jpg de revisión).
 * seleccion.json: { "hero-main": "hero-main-v1", ... } (nombre del original sin extensión).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { COLLAR_LATIDO_LIBRE } from "@/server/imagegen/brief";
import { generateImage, type AspectRatio, type ReferenceImage } from "@/server/imagegen/gemini";

const args = process.argv.slice(2);
const opt = (n: string, d = "") => { const i = args.indexOf(`--${n}`); return i >= 0 ? (args[i + 1] ?? d) : d; };
const OUT = join(homedir(), "Desktop/CaroSaez-Entrega/branding-home");
const NUEVOS = join(homedir(), "Desktop/CaroSaez-Entrega/nuevos-productos");
const PHOTOS = join(process.cwd(), "src/assets/photos");

const EDITORIAL = `
ART DIRECTION — "Caro Sáez Joyas", Chilean fine jewelry. Modern editorial campaign where fashion meets jewelry: quiet luxury, luminous, warm, human.
LOOK: a real photograph, not an illustration or CGI. Full-frame camera, 85mm lens, f/2, soft natural window light from the upper left, warm white balance, very subtle film grain. Natural skin with visible pores and fine texture (NO plastic or airbrushed skin), natural hair flyaways, relaxed natural expression.
PALETTE: warm neutrals only — cream, sand, beige, camel, bone white, soft taupe; the jewelry is the only brilliant accent.
WARDROBE: minimal and plain (white linen shirt, cream knit, camel blazer, ivory silk); no logos, no prints, no other jewelry besides the piece in the reference photographs. The jewelry is the FOCUS of the image and of the outfit: razor sharp, correctly scaled to the body (earrings are small), never hidden by hair.
FORBIDDEN: any text, letters, logos, watermarks or numbers; extra jewelry; distorted anatomy, hands or ears; duplicated or merged earrings; plastic skin; heavy retouching; harsh flash; stock-photo smiles.
`.trim();

const CAST = {
  // Rostro de marca: se ve de ~34, natural, ondas suaves (chic orgánico, un toque boho).
  rubia: "a Chilean woman who looks 33 to 34 years old — a fresh young-adult look: smooth glowing skin with only very faint fine lines (NO deep wrinkles, NO deep nasolabial folds, never older than 35), defined features, natural skin texture with freckles, warm honey-blonde hair with sun-kissed highlights in soft shoulder-length waves, fair skin with a few freckles, calm, confident, elegant presence",
  // Ejecutiva moderna (colección Luz): ~30, rubia ceniza, pulida.
  ejecutiva: "a Chilean woman of about 30, modern young executive from Santiago, warm golden-blonde hair (clearly blonde with warmth and shine — NOT gray, NOT silver, NOT platinum, NOT white) worn sleek (low ponytail or straight shoulder-length cut), fair skin with a healthy glow, polished, sharp and confident, effortless contemporary look",
  morena: "a Chilean woman of about 33, long glossy dark-brown hair, light olive skin, very chic 'cuica' Santiago look (Vitacura / Las Condes), effortless and sophisticated, subtle natural make-up",
} as const;

type Piece = { refs: { dir: string; files: string[] }; fidelity: string };
const gal = (dir: string, files: string[]) => ({ dir: join(NUEVOS, dir, "originales"), files });
const PIECES: Record<string, Piece> = {
  collar: {
    refs: { dir: join(homedir(), "Desktop/CaroSaez-Entrega/arte-ia/collar-latido-libre/originales"), files: ["02-macro-corazon-pluma-v1.png", "03-puesto-cuello-v1.png"] },
    fidelity: COLLAR_LATIDO_LIBRE.fidelity,
  },
  corazon: {
    refs: { dir: join(NUEVOS, "p20-5", "originales"), files: ["principal-travertino-v3.png", "macro-detalle-v3.png", join(homedir(), "Desktop/CaroSaez-Entrega/branding-home/refs/corazon-real.jpg")] },
    fidelity: "PIECE (reproduce exactly; the THIRD reference is the REAL pendant, ignore its blue background): a delicate sterling-silver necklace with a very fine silver box chain and ONE small asymmetric faceted CRYSTAL HEART pendant (only about 1.7 cm tall, the size of a thumbnail) in translucent champagne / honey-amber, with large flat facets. CRITICAL: the crystal is NOT set in a frame — NO metal bezel, NO silver rim, NO border or outline around the heart; it is a bare faceted crystal, polished edge to edge. The only metal on the pendant is a small polished silver teardrop bail at the top where the chain passes. All metal is cool bright silver (no gold). Exactly one heart, no other pendants.",
  },
  hilo: {
    refs: gal("p2", ["principal-travertino-v1.png", "macro-detalle-v1.png"]),
    fidelity: "PIECE (reproduce exactly like the reference photographs): an ASYMMETRIC pair of gold earrings with crystals. One ear: a tiny pavé crystal STAR stud. The other ear: a small open ring with a half-moon of crystals, from which a very fine chain falls with a small crystal star at its end. Warm gold finish. Both earrings are small and delicate.",
  },
  doble: {
    refs: gal("p10", ["principal-travertino-v1.png", "macro-detalle-v1.png"]),
    fidelity: "PIECE (reproduce exactly like the reference photographs): chunky polished gold HEART stud earrings, each with a smaller faceted black crystal heart set at the base of the gold heart. About 1.5 cm. Nothing else.",
  },
  flor: {
    refs: gal("p3", ["principal-travertino-v1.png", "macro-detalle-v1.png"]),
    fidelity: "PIECE (reproduce exactly like the reference photographs): small gold HUGGIE hoop earrings (about 1 cm) with a four-petal flower made of four clear crystals and a plain smooth gold bead in the center, fixed inside the hoop. Same on both ears.",
  },
  pradera: {
    refs: { dir: join(NUEVOS, "p11", "originales"), files: [join(homedir(), "Desktop/CaroSaez-Entrega/branding-home/refs/pradera-real.jpg"), "principal-travertino-v1.png"] },
    fidelity: "PIECE (reproduce exactly like the FIRST reference, which is the real piece): small gold HUGGIE hoops; from each hangs a puffy DOMED HEART charm made ENTIRELY of glossy olive-green enamel, with ONE soft white highlight. CRITICAL: the heart has NO metal rim, NO gold bezel, NO metal edge or outline around it — the green enamel goes all the way to the edge of the heart. Gold appears ONLY in the thin hoop and in the tiny ring that attaches the heart (total drop about 2.4 cm). Same on both ears.",
  },
  gota: {
    refs: gal("p12", ["principal-travertino-v1.png", "macro-detalle-v1.png"]),
    fidelity: "PIECE (reproduce exactly like the reference photographs): an ASYMMETRIC pair of small gold hoops: one hoop carries a smooth gold DROP pendant, the other a clear pear-cut crystal. Total length about 2.5 cm.",
  },
};

type EShot = {
  id: string; aspect: AspectRatio; w: number; h: number; target: string; cast: keyof typeof CAST; piece: keyof typeof PIECES;
  scene: string;
};
const SHOTS: EShot[] = [
  {
    id: "hero-main", aspect: "16:9", w: 2400, h: 1500, target: "hero-main.jpg", cast: "rubia", piece: "corazon",
    scene: "SHOT: Wide editorial hero photograph. A woman (cast) in a loose white linen shirt with an open collar, standing slightly turned in three-quarter view near a window, gaze off-camera, chin slightly lifted, hair swept back so her neck, collarbone and upper chest are fully visible. She wears the single-pendant necklace with the small champagne crystal heart exactly as in the references, resting on her sternum, sharp and clearly visible, small and delicate (the heart is only the size of a thumbnail). Her head and shoulders are centered in the frame with calm soft warm background and generous space around. Soft warm light from the left.",
  },
  {
    id: "hero-portrait", aspect: "4:5", w: 1400, h: 1750, target: "hero-portrait.jpg", cast: "rubia", piece: "corazon",
    scene: "SHOT: Vertical editorial portrait of the SAME woman as the reference photograph of her (keep her face, hair and look identical), white linen shirt, three-quarter view, neck, collarbone and upper chest clearly visible, wearing the small champagne crystal heart necklace exactly as in the product references (small, delicate, no frame around the crystal), sharp, centered, warm window light.",
  },
  {
    id: "collection-esencia", aspect: "4:5", w: 1200, h: 1500, target: "collection-esencia.jpg", cast: "morena", piece: "doble",
    scene: "SHOT: Editorial profile portrait. The woman (cast) in a camel blazer over a cream top, long dark hair swept behind her ear on the visible side, her ear and jaw in sharp focus, wearing the heart stud earring exactly as in the references, calm warm neutral background. Cropped from the top of her head to the collarbone. Everyday effortless luxury.",
  },
  {
    id: "collection-luz", aspect: "4:5", w: 1200, h: 1500, target: "collection-luz.jpg", cast: "ejecutiva", piece: "hilo",
    scene: "SHOT: Modern editorial portrait in a bright contemporary workspace (tall window, light oak desk softly blurred behind her, a closed laptop, no visible screen or text). The woman (cast) in a tailored ivory blazer over a silk camisole, hair worn sleek so BOTH ears are visible, a direct confident glance to the camera with a slight smile. She wears the asymmetric earrings exactly as in the references, one on each ear (the small star stud on one ear, the small hoop with the fine chain and crystal star on the other). Both earrings sharp and correctly scaled. Luminous, neutral, modern.",
  },
  {
    id: "collection-momentos", aspect: "4:5", w: 1200, h: 1500, target: "collection-momentos.jpg", cast: "rubia", piece: "pradera",
    scene: "SHOT: Warm lifestyle portrait. The woman (cast) in a cream knit sweater smiling softly while holding an open cream rigid gift box with off-white tissue paper and a thin linen ribbon (the box is empty and has no text). She wears the huggie hoops with the green heart charms exactly as in the references, visible and sharp, hair tucked behind her ear. Warm, tender, minimal.",
  },
  {
    id: "editorial-spotlight", aspect: "3:2", w: 1800, h: 1200, target: "editorial-spotlight.jpg", cast: "morena", piece: "corazon",
    scene: "SHOT: Wide editorial photograph for a product spotlight. The woman (cast) seen from a three-quarter angle in a white linen shirt, face partly turned toward the window light, neck, collarbone and upper chest visible, wearing the small champagne crystal heart necklace exactly as in the references (resting on her skin, sharp, delicate, no frame around the crystal). The right two thirds of the frame show her; the left third is calm soft warm wall with negative space. No text.",
  },
  {
    id: "editorial-story", aspect: "4:5", w: 1200, h: 1500, target: "editorial-story.jpg", cast: "ejecutiva", piece: "flor",
    scene: "SHOT: Candid editorial portrait of a woman (cast) in an ivory blazer, sitting at a sunlit cafe table by a window with a cup of coffee and a closed notebook on a travertine table, looking softly out of the window, hair tucked behind her ear so the small huggie hoop with the crystal flower is clearly visible and sharp (exactly as in the references). Warm, human, quiet luxury.",
  },
  {
    id: "category-aros", aspect: "3:4", w: 1200, h: 1600, target: "category-aros.jpg", cast: "rubia", piece: "gota",
    scene: "SHOT: Close beauty portrait for the Earrings category. The woman (cast) in profile, hair pulled back and tucked behind her ear, her ear and jawline filling the frame, wearing the gold drop earring exactly as in the references, extremely sharp, soft warm light, clean cream background.",
  },
  {
    id: "category-collares", aspect: "3:4", w: 1200, h: 1600, target: "category-collares.jpg", cast: "ejecutiva", piece: "corazon",
    scene: "SHOT: Elegant close portrait for the Necklaces category. The woman (cast) in an ivory blazer over a silk camisole, face cropped at the eyes or lips, chin and neck and upper chest filling the frame, wearing the small champagne crystal heart necklace exactly as in the references (sharp, delicate, no frame around the crystal), soft warm light, clean cream background.",
  },
  {
    id: "lifestyle-a", aspect: "1:1", w: 1200, h: 1200, target: "lifestyle-1.jpg", cast: "morena", piece: "flor",
    scene: "SHOT: Square close crop of the woman (cast) laughing quietly, looking down, one hand lightly touching her hair behind the ear that wears the small huggie hoop with the crystal flower (exactly as in the references), sharp, warm natural light.",
  },
  {
    id: "lifestyle-b", aspect: "1:1", w: 1200, h: 1200, target: "lifestyle-3.jpg", cast: "ejecutiva", piece: "doble",
    scene: "SHOT: Square portrait of the woman (cast) in a camel blazer in a light modern lobby with soft architectural lines, looking toward the camera with a gentle confident expression, wearing the heart stud earrings exactly as in the references (both ears visible if natural), sharp, warm neutral background.",
  },
  {
    id: "lifestyle-c", aspect: "1:1", w: 1200, h: 1200, target: "lifestyle-5.jpg", cast: "rubia", piece: "pradera",
    scene: "SHOT: Square candid photograph of the woman (cast) walking in soft sunlight in a white linen shirt, head slightly turned, hair moving, the huggie hoop with the green enamel heart charm (exactly as in the references) swinging and clearly visible. Warm, spontaneous.",
  },
];

async function toRef(file: string): Promise<ReferenceImage> {
  const data = await sharp(readFileSync(file)).rotate().resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  return { mimeType: "image/jpeg", data };
}

async function generate() {
  const only = opt("shots").split(",").map((s) => s.trim()).filter(Boolean);
  const tag = opt("tag", "v1");
  const size = opt("size", "2K") as "1K" | "2K" | "4K";
  mkdirSync(join(OUT, "originales"), { recursive: true });
  for (const shot of SHOTS.filter((s) => !only.length || only.includes(s.id))) {
    const piece = PIECES[shot.piece];
    const refs: ReferenceImage[] = [];
    for (const f of piece.refs.files) refs.push(await toRef(resolve(piece.refs.dir, f)));
    // Misma modelo en todas sus tomas: faces.json = { rubia: "hero-main-v1", ... } (original aprobado de cada una).
    const facesFile = join(OUT, "faces.json");
    const faces: Record<string, string> = existsSync(facesFile) ? JSON.parse(readFileSync(facesFile, "utf8")) : {};
    const face = faces[shot.cast];
    const useFace = !!face && face !== `${shot.id}-${tag}`;
    if (useFace) refs.push(await toRef(join(OUT, "originales", `${face}.png`)));
    const refText = `REFERENCE IMAGES: the first ${piece.refs.files.length} are real/approved photographs of the jewelry piece (source of truth for its design).${useFace ? " The LAST image shows the woman of this campaign: keep her face, hair color and look IDENTICAL (same person), only change pose, clothing and scene as described." : ""}`;
    const prompt = [`Create ONE photorealistic professional campaign photograph.`, refText, `SUBJECT: ${CAST[shot.cast]}.`, piece.fidelity, EDITORIAL, shot.scene, "Output only the final image."].join("\n\n");
    if (args.includes("--dry")) { console.log(`\n=== ${shot.id} (${shot.aspect}) ===\n${prompt}\n`); continue; }
    const name = `${shot.id}-${tag}`;
    try {
      console.log(`generando ${name} …`);
      const img = await generateImage({ prompt, aspectRatio: shot.aspect, imageSize: size, references: refs });
      writeFileSync(join(OUT, "originales", `${name}.png`), img.data);
      await sharp(img.data).resize({ width: 1000, withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(join(OUT, "originales", `${name}.jpg`));
      console.log(`  ok ${name} (${img.model})`);
    } catch (e) {
      console.error(`  FALLÓ ${name}: ${e instanceof Error ? e.message : e}`);
    }
  }
}

async function install(selFile: string) {
  const sel = JSON.parse(readFileSync(selFile, "utf8")) as Record<string, string>;
  const backup = join(OUT, "previas-stock");
  mkdirSync(backup, { recursive: true });
  for (const [id, original] of Object.entries(sel)) {
    const shot = SHOTS.find((s) => s.id === id);
    if (!shot) { console.error("toma desconocida", id); continue; }
    const dst = join(PHOTOS, shot.target);
    if (existsSync(dst) && !existsSync(join(backup, shot.target))) copyFileSync(dst, join(backup, shot.target));
    await sharp(readFileSync(join(OUT, "originales", `${original}.png`))).resize({ width: shot.w, height: shot.h, fit: "cover", position: "attention" }).jpeg({ quality: 80, mozjpeg: true }).toFile(dst);
    console.log(`instalada ${shot.target} ← ${original}`);
  }
}

if (args.includes("--install")) await install(opt("install"));
else await generate();
