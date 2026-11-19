/**
 * Sesión de Instagram @carosaez.cl: 10 fotos con modelos (feed 4:5 y historia 9:16) con las mejores joyas, sin precio.
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/branding/instagram.mts --generate [--shots f01,f02] [--format feed|story|both] [--tag v1] [--conc 3]
 * Salida: ~/Desktop/CaroSaez-Entrega/instagram/originales/<id>-<feed|story>-<tag>.png (+ .jpg de revisión).
 * La composición gráfica (logo, titulares, marcos) se hace aparte con scripts/branding/instagram-compose.mjs.
 * Las historias se generan a partir de la foto de feed aprobada (seleccion.json: { "f01": "f01-feed-v1", ... }) para conservar modelo, ropa y joya.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { COLLAR_LATIDO_LIBRE } from "@/server/imagegen/brief";
import { generateImage, type AspectRatio, type ReferenceImage } from "@/server/imagegen/gemini";

const args = process.argv.slice(2);
const opt = (n: string, d = "") => { const i = args.indexOf(`--${n}`); return i >= 0 ? (args[i + 1] ?? d) : d; };
const ENTREGA = join(homedir(), "Desktop/CaroSaez-Entrega");
const OUT = join(ENTREGA, "instagram");
const NUEVOS = join(ENTREGA, "nuevos-productos");
const FACES = join(ENTREGA, "branding-home");

const EDITORIAL = `
ART DIRECTION — "Caro Sáez Joyas", Chilean fine jewelry. Instagram campaign where fashion meets jewelry: quiet luxury, luminous, warm, human.
LOOK: a real photograph, not an illustration or CGI. Full-frame camera, 85mm lens, f/2, soft natural window light, warm white balance, very subtle film grain. Natural skin with visible pores and fine texture (NO plastic or airbrushed skin), natural hair flyaways, relaxed natural expression.
PALETTE: warm neutrals only — cream, sand, beige, camel, bone white, soft taupe; the jewelry is the only brilliant accent.
WARDROBE: minimal and plain (white linen shirt, cream knit, camel blazer, ivory silk); no logos, no prints, no other jewelry besides the piece in the reference photographs. The jewelry is the FOCUS of the image: razor sharp, correctly scaled to the body (earrings are small), never hidden by hair.
FORBIDDEN: any text, letters, logos, watermarks or numbers; extra jewelry; distorted anatomy, hands or ears; duplicated or merged earrings; plastic skin; heavy retouching; harsh flash; stock-photo smiles.
`.trim();

const CAST = {
  rubia: "a Chilean woman who looks 33 to 34 years old — a fresh young-adult look: smooth glowing skin with only very faint fine lines (NO deep wrinkles, never older than 35), defined features, natural skin texture with freckles, warm honey-blonde hair with sun-kissed highlights in soft shoulder-length waves, fair skin, calm, confident, elegant presence",
  ejecutiva: "a Chilean woman of about 30, modern young executive from Santiago, warm golden-blonde hair (clearly blonde with warmth and shine — NOT gray, NOT silver, NOT platinum, NOT white) worn sleek (low ponytail or straight shoulder-length cut), fair skin with a healthy glow, polished, sharp and confident, effortless contemporary look",
  morena: "a Chilean woman of about 33, long glossy dark-brown hair, light olive skin, very chic 'cuica' Santiago look (Vitacura / Las Condes), effortless and sophisticated, subtle natural make-up",
} as const;
type CastId = keyof typeof CAST;
const FACE_FILE: Record<CastId, string> = { rubia: "hero-main-v2", ejecutiva: "collection-luz-v3", morena: "collection-esencia-v1" };

type Piece = { refs: { dir: string; files: string[] }; fidelity: string };
const gal = (p: string, files = ["principal-travertino-v1.png", "macro-detalle-v1.png"]) => ({ dir: join(NUEVOS, p, "originales"), files });
const PIECES: Record<string, Piece> = {
  miel: {
    refs: { dir: join(NUEVOS, "p20-5", "originales"), files: ["principal-travertino-v3.png", "macro-detalle-v3.png", join(FACES, "refs/corazon-real.jpg")] },
    fidelity: "PIECE (reproduce exactly; the THIRD reference is the REAL pendant, ignore its blue background): a delicate necklace with a very fine silver box chain and ONE small asymmetric faceted CRYSTAL HEART pendant (only about 1.7 cm tall, the size of a thumbnail) in translucent champagne / honey-amber, with large flat facets. CRITICAL: the crystal is NOT set in a frame — NO metal bezel, NO rim, NO border around the heart; it is a bare faceted crystal. The only metal on the pendant is a small polished silver teardrop bail at the top where the chain passes. All metal is cool bright silver (no gold). Exactly one heart, no other pendants.",
  },
  latido: {
    refs: { dir: join(ENTREGA, "arte-ia/collar-latido-libre/originales"), files: ["02-macro-corazon-pluma-v1.png", "03-puesto-cuello-v1.png"] },
    fidelity: COLLAR_LATIDO_LIBRE.fidelity,
  },
  hilo: {
    refs: gal("p2"),
    fidelity: "PIECE (reproduce exactly like the reference photographs): an ASYMMETRIC pair of gold earrings with crystals. One ear: a tiny pavé crystal STAR stud. The other ear: a small open ring with a half-moon of crystals, from which a very fine chain falls with a small crystal star at its end. Warm gold finish. Both earrings are small and delicate.",
  },
  pradera: {
    refs: { dir: join(NUEVOS, "p11", "originales"), files: [join(FACES, "refs/pradera-real.jpg"), "principal-travertino-v1.png"] },
    fidelity: "PIECE (reproduce exactly like the FIRST reference, the real piece): small gold HUGGIE hoops; from each hangs a puffy DOMED HEART charm made ENTIRELY of glossy olive-green enamel, with ONE soft white highlight. CRITICAL: the heart has NO metal rim, NO gold bezel, NO edge or outline around it — the green enamel goes all the way to the edge. Gold appears ONLY in the thin hoop and the tiny ring that attaches the heart (total drop about 2.4 cm). Same on both ears.",
  },
  doble: {
    refs: gal("p10"),
    fidelity: "PIECE (reproduce exactly like the reference photographs): chunky polished gold HEART stud earrings, each with a smaller faceted black crystal heart set at the base of the gold heart. About 1.5 cm. Nothing else.",
  },
  polar: {
    refs: gal("p4"),
    fidelity: "PIECE (reproduce exactly like the reference photographs): a pair of small warm-gold STAR stud earrings with eight points (two crossed four-point stars), thin edges with a delicate dotted border; at the center one larger round clear crystal surrounded by four tiny crystals. About 1.3 cm each, same on both ears.",
  },
  flor: {
    refs: gal("p3"),
    fidelity: "PIECE (reproduce exactly like the reference photographs): small gold HUGGIE hoop earrings (about 1 cm) with a four-petal flower made of four clear crystals and a plain smooth gold bead in the center, fixed inside the hoop. Same on both ears.",
  },
  solitaria: {
    refs: gal("p20-1"),
    fidelity: "PIECE (reproduce exactly like the reference photographs): a very fine silver-tone chain with ONE small round clear crystal (about 6 mm) held by four prongs, resting on the collarbone. Nothing else on the chain, no other pendants. Cool bright silver metal.",
  },
  querencias: {
    refs: gal("p20-2"),
    fidelity: "PIECE (reproduce exactly like the reference photographs): a fine warm-gold link chain that joins at a SAFETY-PIN pendant with tiny crystals set in the pin head; from the pin hang TWO small charms: a polished smooth gold PAW print with a heart-shaped central pad, and a small gold STARFISH with a clear crystal in its center. Charms are small (about 1.2 cm).",
  },
  vuelo: {
    refs: gal("p13"),
    fidelity: "PIECE (reproduce exactly like the reference photographs): small silver-tone (white-gold colored) HUGGIE hoops (about 1 cm) with a butterfly figure sitting on each hoop: two marquise-cut clear crystal wings and two tiny round stones, with a ribbed edge. Same on both ears. Cool bright silver metal.",
  },
};

type Shot = { id: string; cast: CastId; piece: keyof typeof PIECES; feed: string; story: string };
const SHOTS: Shot[] = [
  { id: "f01", cast: "rubia", piece: "miel",
    feed: "SHOT: Vertical editorial portrait, waist-up, three-quarter view near a bright window. The woman (cast) in a loose white linen shirt with an open collar, gaze off-camera, chin slightly lifted, hair swept back so her neck, collarbone and upper chest are fully visible. She wears the single-pendant necklace exactly as in the references, resting on her sternum, sharp and clearly visible, small and delicate. Soft warm light from the left, calm creamy background with generous negative space.",
    story: "a quiet moment by the window, light falling on the pendant at her sternum" },
  { id: "f02", cast: "ejecutiva", piece: "latido",
    feed: "SHOT: Vertical lifestyle photograph of the woman (cast) in an ivory silk blouse with the top buttons open, standing in warm morning sunlight in a bright modern apartment, one hand lightly touching the longer chain near the feather charm, looking down with a soft smile. The layered double necklace (shorter chain and longer chain with the feather) is clearly visible and sharp on her chest.",
    story: "morning light, hand at the feather charm" },
  { id: "f03", cast: "morena", piece: "hilo",
    feed: "SHOT: Close beauty portrait in profile. The woman (cast) with dark hair swept behind her ear so that her ear and jawline fill the frame, wearing the ASYMMETRIC pair of earrings exactly as in the references: the tiny crystal star stud in one ear and the ring with the falling chain and crystal star in the visible ear (choose the side so that the falling-chain earring is the one visible, sharp and large in frame). Cream knit top, soft warm window light, extremely sharp on the jewelry.",
    story: "profile close-up of the ear, falling-chain earring in focus" },
  { id: "f04", cast: "rubia", piece: "pradera",
    feed: "SHOT: Vertical candid photograph of the woman (cast) walking in soft golden sunlight in a white linen shirt, head slightly turned, hair moving in the breeze, the huggie hoop with the olive-green enamel heart charm swinging and clearly visible next to her cheek. Warm blurred greenery behind her, shallow depth of field.",
    story: "walking in golden light, green heart charm swinging" },
  { id: "f05", cast: "ejecutiva", piece: "doble",
    feed: "SHOT: Vertical portrait of the woman (cast) in a camel blazer, sitting at a sunlit cafe table by a window with a cup of coffee, hair worn sleek and tucked behind the ear so the heart stud earring is clearly visible, looking softly out of the window. Warm natural light, travertine table, calm background.",
    story: "cafe by the window, heart earring visible" },
  { id: "f06", cast: "morena", piece: "polar",
    feed: "SHOT: Elegant close-up portrait. The woman (cast) in an ivory knit sweater, long dark hair tucked behind both ears, face cropped just above the eyes, looking down gently, both ears visible with the star stud earrings exactly as in the references, extremely sharp, soft warm side light and creamy shadows.",
    story: "close portrait, star studs catching the light" },
  { id: "f07", cast: "rubia", piece: "flor",
    feed: "SHOT: Vertical close crop of the woman (cast) laughing quietly, looking down, one hand lightly touching her hair behind the ear that wears the small huggie hoop with the crystal flower (exactly as in the references), sharp, warm natural light, cream wall behind.",
    story: "laughing quietly, hand at her hair, flower huggie sharp" },
  { id: "f08", cast: "ejecutiva", piece: "solitaria",
    feed: "SHOT: Elegant vertical close portrait. The woman (cast) in an ivory silk camisole with bare shoulders, face cropped at the lips, chin, neck, collarbone and upper chest filling the frame, wearing the fine silver chain with the single round crystal exactly as in the references, resting on her collarbone, razor sharp. Soft window light, warm creamy background.",
    story: "collarbone close-up with the crystal solitaire" },
  { id: "f09", cast: "morena", piece: "querencias",
    feed: "SHOT: Vertical relaxed lifestyle photograph of the woman (cast) sitting on a cream linen sofa in a plain white t-shirt, long dark hair over one shoulder, looking toward the camera with a gentle smile, wearing the safety-pin necklace with the paw and starfish charms exactly as in the references, charms clearly visible and sharp on her chest. Soft warm light, linen cushions.",
    story: "relaxed on the linen sofa, charms in focus" },
  { id: "f10", cast: "rubia", piece: "vuelo",
    feed: "SHOT: Vertical portrait of the woman (cast) in profile, hair pulled back with a few loose strands, her ear and jawline in focus, wearing the silver butterfly huggie hoop exactly as in the references, extremely sharp, soft cool-neutral daylight with a bit of warm sun on her cheek, light cream background.",
    story: "profile, silver butterfly huggie sparkling" },
];

async function toRef(file: string, edge = 1400): Promise<ReferenceImage> {
  const data = await sharp(readFileSync(file)).rotate().resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  return { mimeType: "image/jpeg", data };
}

async function one(shot: Shot, format: "feed" | "story", tag: string) {
  const piece = PIECES[shot.piece];
  const refs: ReferenceImage[] = [];
  for (const f of piece.refs.files) refs.push(await toRef(resolve(piece.refs.dir, f)));
  const nPiece = refs.length;
  const faceFile = join(FACES, "originales", `${FACE_FILE[shot.cast]}.png`);
  let approved = "";
  if (format === "story") {
    const sel: Record<string, string> = JSON.parse(readFileSync(join(OUT, "seleccion.json"), "utf8"));
    approved = join(OUT, "originales", `${sel[shot.id]}.png`);
    refs.push(await toRef(approved));
  } else if (existsSync(faceFile)) refs.push(await toRef(faceFile));
  const refText =
    `REFERENCE IMAGES: the first ${nPiece} are real/approved photographs of the jewelry piece (source of truth for its design; ignore their flat-lay background).` +
    (format === "story"
      ? " The LAST image is the approved campaign photograph of this exact scene: keep the SAME woman (face, hair, skin), the SAME outfit, the SAME jewelry and the SAME light and setting."
      : " The LAST image shows the woman of this campaign: keep her face, hair color and look IDENTICAL.");
  const composition =
    format === "story"
      ? `SHOT: Recompose the approved photograph as a TALL VERTICAL 9:16 photograph that fills the ENTIRE frame edge to edge: ${shot.story}. Extend the scene naturally above and below (more room, more environment) without changing the woman or the piece. Keep the jewelry sharp in the middle third of the frame. Leave calm, uncluttered, softly out-of-focus space in the top 15% and in the bottom 25% of the frame. It is a pure photograph: NO borders, NO letterbox bars, NO grey or black bands, NO screenshot, NO phone or app interface, NO usernames, NO icons, NO captions, NO text of any kind.`
      : `${shot.feed} Compose for a 4:5 Instagram feed post; keep the jewelry in the central area and leave some calm space at the bottom.`;
  const prompt = [`Create ONE photorealistic professional campaign photograph.`, refText, `SUBJECT: ${CAST[shot.cast]}.`, piece.fidelity, EDITORIAL, composition, "Output only the final image."].join("\n\n");
  if (args.includes("--dry")) { console.log(`\n=== ${shot.id} ${format} ===\n${prompt}\n`); return; }
  const aspect: AspectRatio = format === "feed" ? "4:5" : "9:16";
  const name = `${shot.id}-${format}-${tag}`;
  try {
    console.log(`generando ${name} …`);
    const img = await generateImage({ prompt, aspectRatio: aspect, imageSize: "2K", references: refs });
    writeFileSync(join(OUT, "originales", `${name}.png`), img.data);
    await sharp(img.data).resize({ width: 900, withoutEnlargement: true }).jpeg({ quality: 80 }).toFile(join(OUT, "originales", `${name}.jpg`));
    console.log(`  ok ${name} (${img.model})`);
  } catch (e) {
    console.error(`  FALLÓ ${name}: ${e instanceof Error ? e.message : e}`);
  }
}

async function main() {
  mkdirSync(join(OUT, "originales"), { recursive: true });
  const only = opt("shots").split(",").map((s) => s.trim()).filter(Boolean);
  const tag = opt("tag", "v1");
  const format = opt("format", "feed");
  const conc = Math.max(1, Number(opt("conc", "3")));
  const jobs: (() => Promise<void>)[] = [];
  for (const shot of SHOTS.filter((s) => !only.length || only.includes(s.id))) {
    if (format === "feed" || format === "both") jobs.push(() => one(shot, "feed", tag));
    if (format === "story" || format === "both") jobs.push(() => one(shot, "story", tag));
  }
  let next = 0;
  await Promise.all(Array.from({ length: conc }, async () => { while (next < jobs.length) await jobs[next++](); }));
}
await main();
