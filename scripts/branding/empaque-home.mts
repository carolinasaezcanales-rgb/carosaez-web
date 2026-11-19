/**
 * Imágenes del home con el empaque de marca nuevo (Gemini): momentos, categorías y mosaico de Instagram.
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/branding/empaque-home.mts --shots a,b [--tag v1]
 *   ... --install category-aros=category-aros-emp-v1,social-1=social-1-v1   (recorte "cover"; respalda lo anterior en previas-stock/)
 * Salida: ~/Desktop/CaroSaez-Entrega/branding-home/originales/<toma>-<tag>.png (+ .jpg de revisión).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { generateImage, type AspectRatio, type ReferenceImage } from "@/server/imagegen/gemini";

const args = process.argv.slice(2);
const opt = (n: string, d = "") => { const i = args.indexOf(`--${n}`); return i >= 0 ? (args[i + 1] ?? d) : d; };
const DESK = join(homedir(), "Desktop/CaroSaez-Entrega");
const OUT = join(DESK, "branding-home");
const PHOTOS = join(process.cwd(), "src/assets/photos");
const NUEVOS = join(DESK, "nuevos-productos");
const EMP = join(DESK, "empaque");

const BOX_REFS = [
  join(EMP, "caja-cerrada-banda-v2.png"),
  join(EMP, "caja-abierta-banda-v2.png"),
  join(EMP, "home-regalo-banda-v2.png"),
  join(DESK, "refs-caja/banda-nueva-referencia.png"),
  join(DESK, "refs-caja/caja-real-banda-kraft.jpg"),
];
const BOX_LEGEND = `REFERENCE IMAGES 1-5 (the brand packaging, source of truth): 1 = closed box, 2 = open box with necklace, 3 = wide shot open box + closed tied card + olive sprig, 4 = the EXACT flat artwork of the kraft band, 5 = the REAL box photographed (ignore its blue cutting mat, measuring tape, phone, papers and all clutter: none of that may appear).`;

const PACK = `
THE BRAND PACKAGING (copy faithfully from references 1-5): a square RIGID two-piece gift box. The LID is cream with a visible woven linen texture, deeper than the base and overhanging it; the BASE is dusty powder-pink. A VERTICAL kraft-paper BAND wraps across the center of the lid and down its front, stamped in copper-gold foil: a leafy olive sprig, the wordmark "Caro Sáez" in an elegant serif with a thin rule and a small four-point star, "JOYAS" in small spaced capitals, "CAROSAEZ.CL" tiny, and a second olive sprig. The band wording must be spelled exactly "Caro Sáez" and "JOYAS" and be legible when the band faces the camera. Inside the open box: ivory tissue paper and an ivory linen pad. The DEDICATION CARD (when present): thick ivory cotton paper with a deckled frayed edge, tied with a thin natural linen ribbon.
`.trim();

const LOOK = `
LOOK: a real photograph, not CGI. Full-frame camera, 85mm lens, f/2.8, soft natural window light from the upper left, warm white balance, very subtle film grain, natural textures. Palette: cream, ivory, sand, soft blush, kraft and copper-gold foil; jewelry is the brilliant accent. Quiet luxury, luminous, lots of air.
FORBIDDEN: any text other than the band wording (and the card text when requested), extra or invented logos, watermarks, blue mat, measuring tape, phone, scissors, clutter, distorted box proportions, plastic skin, extra jewelry, harsh flash.
`.trim();

const CAST = {
  rubia: "a Chilean woman who looks 33 to 34 years old: smooth glowing skin with only very faint fine lines (never older than 35), natural skin texture with freckles, warm honey-blonde hair with sun-kissed highlights in soft shoulder-length waves, calm confident elegant presence",
};

const CORAZON = `PIECE: a delicate sterling-silver necklace with a very fine silver box chain and ONE small asymmetric faceted CRYSTAL HEART pendant in translucent champagne / honey-amber with large flat facets (about 1.7 cm). CRITICAL: the crystal is NOT set in a frame: NO metal bezel, NO silver rim or outline; the only metal on the pendant is a small polished silver teardrop bail at the top. Cool bright silver, no gold. Exactly one heart.`;
const GOTA = `PIECE: an ASYMMETRIC pair of small polished gold huggie hoops (about 1 cm): one hoop carries a smooth gold DROP (teardrop) pendant, the other a clear pear-cut crystal bezel-set in gold. Total length about 2.5 cm. Exactly as in the product reference.`;
const KIT = `PIECE: a kit of THREE pairs of round faceted-crystal stud earrings with a thin silver setting and clear silicone backs: one pair soft lilac, one pair champagne, one pair clear/transparent. Exactly three pairs (six studs).`;

const CORAZON_REFS = [join(NUEVOS, "p20-5/originales/principal-travertino-v3.png"), join(NUEVOS, "p20-5/originales/macro-detalle-v3.png"), join(OUT, "refs/corazon-real.jpg")];
const GOTA_REFS = [join(NUEVOS, "p12/originales/principal-travertino-v1.png"), join(NUEVOS, "p12/originales/macro-detalle-v1.png")];
const KIT_REFS = [join(NUEVOS, "p17/originales/principal-travertino-v2.png"), join(NUEVOS, "p17/refs/pares-frente.jpg")];
const FACE_REFS = [join(OUT, "refs/momentos-actual.jpg"), join(OUT, "originales/hero-main-v2.png")];

type Shot = { id: string; aspect: AspectRatio; extra: string[]; extraLegend: string; body: string; target?: string; w?: number; h?: number };
const MARTINA = `CARD TEXT (exact, correct Spanish accents): handwritten in fine dark-blue ink, natural slightly slanted cursive: first line "Para Martina," and below it "por cada momento que brillamos juntas." Nothing else handwritten.`;

const SHOTS: Shot[] = [
  {
    id: "collection-momentos", aspect: "4:5", w: 1200, h: 1500, target: "collection-momentos.jpg",
    extra: [...FACE_REFS, join(OUT, "refs/pradera-real.jpg")], extraLegend: "REFERENCE IMAGES 6-7 show THE WOMAN of this photograph (same person: keep her face, hair, freckles, cream wool sweater, warm golden window light, and the framing and proportions of reference 6 exactly). Reference 6 is also the FRAMING and the LIGHT of the shot to reproduce. Reference 8 is the real earring (huggie hoop with a puffy domed OLIVE-green enamel heart charm with no metal rim).",
    body: `SHOT: warm lifestyle portrait, vertical 4:5, SAME framing, camera distance, window light and proportions as reference 6: ${CAST.rubia}, in a cream wool sweater, three-quarter view, smiling softly and looking toward the window at left, wearing small gold huggie hoops with a green enamel heart charm. She holds in both hands, at the lower left of the frame, THE BRAND GIFT BOX exactly as references 1-5 (cream linen lid with the vertical kraft band printed in copper foil "Caro Sáez · JOYAS", pink base). The box is OPEN like in reference 6: the base is held in her hands with ivory tissue inside, and the LID is raised and tilted toward camera so that the OUTER face of the lid with the kraft band, the olive sprigs and the wordmark "Caro Sáez" / "JOYAS" is clearly visible and legible; a thin ivory linen ribbon hangs from the box as in reference 6. The box is the brand box, not plain. The band is perfectly legible.`,
  },
  {
    id: "category-aros", aspect: "3:4", w: 1200, h: 1600, target: "category-aros.jpg",
    extra: GOTA_REFS, extraLegend: "REFERENCE IMAGES 6-7 are the real product photographs of the earrings (source of truth for the jewelry).",
    body: `${GOTA}\nSHOT: vertical 3:4 product still life for the Earrings category, centered composition (it will be cropped into an arch). The brand gift box seen OPEN from a high three-quarter angle: the lid with its kraft band printed "Caro Sáez · JOYAS" leans behind/upright at the back so the band is visible and legible; in the base, on the ivory linen pad over ivory tissue, lie the pair of asymmetric gold earrings. Warm raw-linen surface, a small olive sprig. Warm golden light, calm and luminous.`,
  },
  {
    id: "category-collares", aspect: "3:4", w: 1200, h: 1600, target: "category-collares.jpg",
    extra: CORAZON_REFS, extraLegend: "REFERENCE IMAGES 6-8 are the real product photographs of the necklace (source of truth for the jewelry).",
    body: `${CORAZON}\nSHOT: vertical 3:4 product still life for the Necklaces category, centered composition (cropped into an arch). Pale travertino surface. The brand gift box OPEN, lid leaning upright behind it with the kraft band "Caro Sáez · JOYAS" visible and legible; on the ivory linen pad inside the base the necklace lies in a soft curve with the crystal heart in the middle, sharp and large enough to read. Ivory tissue, a sprig of olive, warm golden light.`,
  },
  {
    id: "category-sets", aspect: "3:4", w: 1200, h: 1600, target: "category-sets.jpg",
    extra: KIT_REFS, extraLegend: "REFERENCE IMAGES 6-7 are the real product photographs of the three-pair earring kit (source of truth).",
    body: `${KIT}\nSHOT: vertical 3:4 product still life for the Sets category, centered composition (cropped into an arch). The brand gift box OPEN from a high three-quarter angle on ivory linen: lid leaning behind with the kraft band "Caro Sáez · JOYAS" visible and legible; in the base, over ivory tissue, the three pairs of studs are laid in a neat row, and a closed ivory dedication card with deckled edge tied with a thin linen ribbon is tucked at the side. A small olive sprig. Warm golden light.`,
  },
  {
    id: "social-1", aspect: "1:1", w: 1200, h: 1200, target: "social-1.jpg",
    extra: CORAZON_REFS, extraLegend: "REFERENCE IMAGES 6-8 are the real product photographs of the necklace.",
    body: `${CORAZON}\nSHOT: square lifestyle photo, from above at a high angle. Two elegant feminine hands with natural neat nails (cream knit sleeves) lifting the raised lid of THE BRAND GIFT BOX, whose outer face with the kraft band "Caro Sáez · JOYAS" is clearly visible and legible to the camera; inside, the necklace with the crystal heart on the ivory linen pad over tissue. Soft warm window light, raw linen surface. Natural correct hands, five fingers each.`,
  },
  {
    id: "social-2", aspect: "1:1", w: 1200, h: 1200, target: "social-2.jpg",
    extra: [join(EMP, "tarjeta-abierta-martina.png"), ...CORAZON_REFS], extraLegend: "REFERENCE IMAGE 6 is the approved dedication card photo (copy its card, handwriting style and layout); 7-9 are the necklace photographs.",
    body: `${CORAZON}\n${MARTINA}\nSHOT: square top-down flat lay on ivory linen. The deckled-edge ivory dedication card lies open showing the handwritten text, and the necklace with the crystal heart lies across the left page; a corner of the brand gift box with its kraft band (partial "Caro Sáez" visible) peeks in at the top-left edge. Soft warm light. All handwriting perfectly spelled, with the accents.`,
  },
  {
    id: "social-3", aspect: "1:1", w: 1200, h: 1200, target: "social-3.jpg",
    extra: [], extraLegend: "",
    body: `SHOT: square product photo. The CLOSED brand gift box centered on a rumpled raw ivory linen cloth, seen from a slight high three-quarter angle, the kraft band printed "Caro Sáez · JOYAS" facing the camera and perfectly legible; one dried olive sprig resting beside it. Soft window light from the left, gentle shadow, plenty of linen around the box.`,
  },
  {
    id: "social-4", aspect: "1:1", w: 1200, h: 1200, target: "social-4.jpg",
    extra: [...FACE_REFS, ...GOTA_REFS], extraLegend: "REFERENCE IMAGES 6-7 show THE WOMAN (keep her face, hair and look identical); 8-9 are the real product photographs of the earrings.",
    body: `${GOTA}\nSHOT: square lifestyle portrait of ${CAST.rubia}, white linen shirt, turned slightly so her ear with the gold earring is sharp and visible (hair tucked behind that ear), smiling softly toward the camera. In her hand, at the lower part of the frame, she holds THE BRAND GIFT BOX closed (cream linen lid with the kraft band printed "Caro Sáez · JOYAS" facing the camera, legible, pink base). Warm window light, calm warm background.`,
  },
  {
    id: "social-5", aspect: "1:1", w: 1200, h: 1200, target: "social-5.jpg",
    extra: [join(EMP, "envio-kraft-v1.png")], extraLegend: "REFERENCE IMAGE 6 is the approved shipping scene (a plain kraft corrugated mailer with a small round cream sticker with a bronze four-point star and a blank white label, next to the brand gift box on ivory linen).",
    body: `SHOT: square flat-ish product photo from a high three-quarter angle on pale linen: the plain kraft corrugated mailer box (closed, taped, one small round cream sticker with a bronze four-point star, one blank white label with NO text) and beside it THE BRAND GIFT BOX closed with its kraft band printed "Caro Sáez · JOYAS" legible and facing the camera; sheets of ivory tissue and one olive sprig. Soft window light.`,
  },
  {
    id: "social-6", aspect: "1:1", w: 1200, h: 1200, target: "social-6.jpg",
    extra: KIT_REFS, extraLegend: "REFERENCE IMAGES 6-7 are the real product photographs of the earring kit.",
    body: `${KIT}\nSHOT: square photo from a high three-quarter angle on pale travertino: THE BRAND GIFT BOX OPEN, its lid leaning behind with the kraft band "Caro Sáez · JOYAS" visible and legible; in the base over ivory tissue the three pairs of studs in a row; in front a closed ivory dedication card with deckled edge tied with a thin linen ribbon. Soft warm window light.`,
  },
];

async function toRef(file: string, max = 1400): Promise<ReferenceImage> {
  const data = await sharp(readFileSync(file)).rotate().resize({ width: max, height: max, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  return { mimeType: "image/jpeg", data };
}

async function generate() {
  const only = opt("shots").split(",").map((s) => s.trim()).filter(Boolean);
  const tag = opt("tag", "v1");
  mkdirSync(join(OUT, "originales"), { recursive: true });
  await Promise.all(SHOTS.filter((s) => only.includes(s.id)).map(async (shot) => {
    const refs = await Promise.all([...BOX_REFS, ...shot.extra].map((f) => toRef(f)));
    const prompt = ["Create ONE photorealistic professional campaign photograph.", BOX_LEGEND, shot.extraLegend, PACK, LOOK, shot.body, opt("note"), "Output only the final image."].filter(Boolean).join("\n\n");
    if (args.includes("--dry")) { console.log(`\n=== ${shot.id} ===\n${prompt}\n`); return; }
    const name = `${shot.id}-emp-${tag}`;
    try {
      const img = await generateImage({ prompt, aspectRatio: shot.aspect, imageSize: "2K", references: refs });
      writeFileSync(join(OUT, "originales", `${name}.png`), img.data);
      await sharp(img.data).resize({ width: 1000, withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(join(OUT, "originales", `${name}.jpg`));
      console.log(`ok ${name} (${img.model})`);
    } catch (e) {
      console.error(`FALLÓ ${name}: ${e instanceof Error ? e.message : e}`);
    }
  }));
}

async function install(spec: string) {
  const backup = join(OUT, "previas-stock");
  mkdirSync(backup, { recursive: true });
  for (const pair of spec.split(",")) {
    const [id, original] = pair.split("=");
    const shot = SHOTS.find((s) => s.id === id);
    if (!shot || !shot.target || !shot.w || !shot.h) { console.error("toma desconocida", id); continue; }
    const dst = join(PHOTOS, shot.target);
    // Respaldo de la versión previa (la primera vez al nombre original; el estado inmediatamente anterior a esta pasada, con sufijo).
    if (existsSync(dst) && !existsSync(join(backup, shot.target))) copyFileSync(dst, join(backup, shot.target));
    const pre = join(backup, shot.target.replace(/\.jpg$/, "-pre-empaque.jpg"));
    if (existsSync(dst) && !existsSync(pre)) copyFileSync(dst, pre);
    await sharp(readFileSync(join(OUT, "originales", `${original}.png`))).resize({ width: shot.w, height: shot.h, fit: "cover", position: "centre" }).jpeg({ quality: 80, mozjpeg: true }).toFile(dst);
    console.log(`instalada ${shot.target} ← ${original}`);
  }
}

if (args.includes("--install")) await install(opt("install"));
else await generate();
