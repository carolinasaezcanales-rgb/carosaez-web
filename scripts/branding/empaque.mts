/**
 * Imágenes del empaque (caja real mejorada + tarjeta dedicatoria) con Gemini, ancladas a las fotos reales.
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/branding/empaque.mts [--shots a,b] [--tag v1]
 * Salida: ~/Desktop/CaroSaez-Entrega/empaque/<toma>-<tag>.png (+ .jpg de revisión).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { generateImage, type AspectRatio, type ReferenceImage } from "@/server/imagegen/gemini";

const args = process.argv.slice(2);
const opt = (n: string, d = "") => { const i = args.indexOf(`--${n}`); return i >= 0 ? (args[i + 1] ?? d) : d; };
const DESK = join(homedir(), "Desktop/CaroSaez-Entrega");
const OUT = join(DESK, "empaque");
mkdirSync(OUT, { recursive: true });

const ref = (path: string): ReferenceImage => ({
  mimeType: path.endsWith(".png") ? "image/png" : "image/jpeg",
  data: readFileSync(path),
});
const BOX = ref(join(DESK, "refs-caja/caja-real-banda-kraft.jpg"));
const BAND_PATH = opt("band");
const BAND = BAND_PATH ? [ref(BAND_PATH)] : [];
const NECK = [
  ref(join(DESK, "nuevos-productos/p20-5/originales/principal-travertino-v3.png")),
  ref(join(DESK, "nuevos-productos/p20-5/originales/macro-detalle-v3.png")),
];

const STYLE = `
ART DIRECTION — "Caro Sáez Joyas", Chilean fine jewelry packaging photographed as a real premium product photo (not CGI): full-frame camera, 70mm macro-friendly lens, soft natural window light from the upper left, warm white balance, very subtle film grain, shallow depth of field. Quiet luxury, luminous, minimal, lots of air. Surface: pale travertino stone or raw linen. Palette: cream, bone, sand, soft taupe, copper-gold foil accents. A single small sprig of dried flowers or olive leaves as styling is allowed. NOTHING else on the scene.
THE GIFT BOX (reproduce EXACTLY from the FIRST reference photo; IGNORE the blue cutting mat, the measuring tape, phone, scissors, papers and every other clutter in that photo — they must NOT appear): a square rigid two-piece gift box. Cream / pale-blush paper with a fine woven linen-dot texture. The lid is deeper than the base and overhangs it slightly; the base is a slightly darker dusty-blush tone. A vertical kraft-paper band wraps across the middle of the lid and down its front, printed in copper-gold foil with two leafy olive sprigs and, in the center, the wordmark "Caro Sáez" in an elegant serif with a thin rule, a small four-point star and "JOYAS" in small spaced capitals — copy the band design exactly as in the reference. Make the box look pristine, crisp corners, perfect texture and clean (this is the "improved" real box).
`.trim();

const NECKLACE = `
THE NECKLACE (reproduce exactly like the other reference photos): a delicate silver necklace with a very fine box chain and ONE small asymmetric faceted CRYSTAL HEART pendant in translucent champagne/honey-amber with large flat facets (about 1.7 cm tall). The crystal is NOT set in a frame: NO metal bezel, NO rim or border around the heart; the only metal is a small silver bail at the top. Cool bright silver, no gold. Exactly one heart.
`.trim();

const CARD = `
THE DEDICATION CARD: a thick cotton-paper card in warm ivory with a deckled soft edge, about 10×14 cm when open (folded in half, closed ≈ 10×7 cm), and its closed front is blind-embossed with a tiny four-point star and the small monogram "CS" (no ink). Inside, the right-hand page reads in two layers:
(1) HANDWRITTEN with a fine dark-blue ink pen, natural slightly slanted personal cursive, a bit imperfect, in the upper half: "Para Martina," on one line and below it "por cada momento que brillamos juntas." 
(2) PRINTED in small elegant serif type in warm taupe, centered, lower on the same page: "Que cada vez que la uses" / "recuerdes lo increíble que eres." and at the very bottom, tiny spaced capitals "CARO SÁEZ · JOYAS".
Spell every word exactly as quoted, with correct Spanish accents. No other text anywhere.
`.trim();

type Shot = { id: string; aspect: AspectRatio; refs: ReferenceImage[]; scene: string };
const SHOTS: Shot[] = [
  {
    id: "caja-cerrada", aspect: "4:5", refs: [BOX],
    scene: `SCENE: hero shot of the CLOSED gift box in three-quarter view, centered on pale travertino, a thin ivory linen ribbon tied around the base is NOT used (keep the band as the only wrap). Soft shadow, window light, a single sprig of dried olive leaves at the side. The kraft band with the logo faces the camera and is perfectly legible.`,
  },
  {
    id: "caja-abierta", aspect: "4:5", refs: [BOX, ...NECK],
    scene: `SCENE: the gift box OPEN, seen from a high three-quarter angle. The lid rests leaning against the base at the back (its kraft band visible). Inside: crumpled ivory tissue paper, the silver crystal-heart necklace laid in a soft curve on an ivory linen pad, and the folded dedication card (closed, front embossed, ivory) tucked at the side with a thin linen ribbon. Warm, delicate, gift-ready.\n${NECKLACE}`,
  },
  {
    id: "tarjeta-abierta", aspect: "4:5", refs: [BOX, ...NECK],
    scene: `SCENE: top-down flat lay on ivory linen. The dedication card lies OPEN in the center showing its right page with the handwritten and printed text; the silver crystal-heart necklace is laid across the lower left corner of the card; the corner of the gift box with its kraft band peeks in at the top-left edge. All text perfectly legible and exactly spelled.\n${CARD}\n${NECKLACE}`,
  },
  {
    id: "tarjeta-cerrada", aspect: "4:5", refs: [BOX],
    scene: `SCENE: the CLOSED dedication card (ivory, blind-embossed star and "CS" on its front, no ink) rests on the lid of the closed gift box, tied with a thin natural linen ribbon in a small bow; a tiny sprig of dried olive leaves tucked under the ribbon. Close, intimate, shallow depth of field.\n${CARD}`,
  },
  {
    id: "todo-junto", aspect: "3:2", refs: [BOX, ...NECK],
    scene: `SCENE: complete unboxing flat-lay from above on pale travertino: the open gift box with the necklace inside tissue paper (left), the lid with the kraft band face-up (top), the dedication card OPEN showing the handwritten and printed text (right), and a second CLOSED card with a linen ribbon (bottom). Everything harmonious and airy.\n${CARD}\n${NECKLACE}`,
  },
  {
    id: "home-regalo", aspect: "16:9", refs: [BOX, ...NECK],
    scene: `SCENE: wide editorial banner for a website section. COMPOSITION: all the objects sit in the LEFT 45% of the frame; the RIGHT 50% of the frame is calm, empty pale travertino stone with soft window light and gentle shadow (no objects, space for text). Objects: the gift box OPEN (lid leaning behind it with its kraft band visible), the silver crystal-heart necklace on an ivory linen pad inside ivory tissue paper, a dedication card CLOSED tied with a thin linen ribbon resting in front of the box, and a small sprig of dried olive leaves. Airy, luminous, quiet luxury.\n${NECKLACE}`,
  },
  {
    id: "envio-kraft", aspect: "4:5", refs: [BOX],
    scene: `SCENE: how the order is shipped: a clean plain kraft-paper corrugated mailer box (closed, taped, no printing) with a small round cream sticker bearing a bronze four-point star and a plain white rectangular shipping label (blank lines, NO readable text), on a pale linen surface; next to it, the cream gift box with its kraft band, and a few sheets of ivory tissue paper. Calm, organized, premium.`,
  },
];

const only = opt("shots") ? opt("shots").split(",") : null;
const tag = opt("tag", "v1");
const todo = SHOTS.filter((s) => !only || only.includes(s.id));
await Promise.all(
  todo.map(async (shot) => {
    const bandNote = BAND.length ? "\nIMPORTANT: the kraft band must use EXACTLY the artwork of the LAST reference image (a vertical kraft strip printed in copper foil: two olive sprigs framing the large wordmark \"Caro Sáez\" with a thin rule, a small four-point star and \"JOYAS\" and tiny \"CAROSAEZ.CL\", plus small stars near the ends). Wrap it across the center of the lid and down its front like the real box; the wordmark is large and perfectly legible. Ignore the older band artwork of the first reference." : "";
    const prompt = `${STYLE}${bandNote}\n\n${shot.scene}\n\nFORBIDDEN: any other text, extra logos, watermarks, people, blue mats, measuring tapes, scissors, clutter, harsh flash, plastic look, distorted box proportions.`;
    try {
      const out = await generateImage({ prompt, references: [...shot.refs, ...BAND], aspectRatio: shot.aspect, imageSize: "2K" });
      const base = join(OUT, `${shot.id}-${tag}`);
      writeFileSync(`${base}.png`, out.data);
      await sharp(out.data).jpeg({ quality: 85 }).toFile(`${base}.jpg`);
      console.log("OK", shot.id, out.model);
    } catch (e) {
      console.log("FAIL", shot.id, (e as Error).message.slice(0, 200));
    }
  }),
);
