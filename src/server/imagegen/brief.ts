/**
 * Dirección de arte de Caro Sáez para generación de imágenes.
 * Todo prompt = STYLE_BIBLE (igual en todas las tomas, para que el catálogo se vea como una sola sesión)
 * + FIDELITY del producto (anclado a fotos reales) + la toma concreta.
 * Los prompts van en inglés porque los modelos de imagen lo siguen mejor.
 */
import type { AspectRatio } from "@/server/imagegen/gemini";

export const STYLE_BIBLE = `
ART DIRECTION — "Caro Sáez Joyas", Chilean fine jewelry brand. Editorial, minimal, luminous, quiet luxury.
LOOK: a real photograph, not an illustration or 3D render. Shot on a full-frame camera, 85mm macro lens, f/2.8, natural soft window light coming from the upper left, gentle long soft shadows, subtle fine film grain, very natural skin and material textures, true-to-life colors.
PALETTE: warm neutrals only — cream (#faf7f2), sand (#f3ebe1), beige, light caramel, bone white; the gold of the jewelry is the only saturated accent. Warm white balance, never cold or blue, never oversaturated.
MATERIALS & PROPS (use sparingly, one or two per image): honed travertine / limestone slab, raw natural linen, hand-thrown matte cream ceramic dish, a sprig of dried eucalyptus, plain white cotton or linen clothing. Nothing else: no flowers in bright colors, no glitter, no other jewelry unless the shot asks for it.
COMPOSITION: generous negative space, calm and uncluttered, refined, the jewelry is the hero and is razor sharp; background falls off softly.
FORBIDDEN: any text, letters, logos, watermarks or numbers; extra gemstones, crystals or diamonds on the piece; extra chains or extra pendants; plastic or CGI sheen; harsh flash; heavy vignette; distorted hands, fingers or anatomy; duplicated or melted chain links.
`.trim();

/** Fidelidad del producto: se describe con precisión y se ancla con fotos reales de referencia. */
export type ProductBrief = {
  key: string;
  name: string;
  /** Texto que describe la pieza real, medido sobre las fotos. */
  fidelity: string;
  /** Archivos de referencia (carpeta scripts/imagegen/refs/<key>/), en este orden. */
  realRefs: { file: string; caption: string }[];
  styleRef?: { file: string; caption: string };
};

export const COLLAR_LATIDO_LIBRE: ProductBrief = {
  key: "collar-latido-libre",
  name: "Collar Latido Libre",
  fidelity: `
PRODUCT (must be reproduced EXACTLY as in the reference photographs — this is a real piece that customers will receive):
A layered double necklace, warm yellow gold tone (18k gold plating over surgical steel), high polish, minimalist, delicate.
- LONGER chain: a very fine round "snake" chain (smooth, flexible, seamless-looking, about 1.2 mm thick) with ONE small flat gold FEATHER charm hanging from a tiny jump ring at the lowest point. The feather is elongated (about 2.5 cm), slender, slightly curved, with a single engraved central vein and a split tip. Mirror-polished.
- SHORTER chain, sitting above it: a fine delicate cable chain of tiny round-oval links (about 1.5 mm) with ONE small polished puffy HEART charm (about 1 cm, smooth domed glossy gold, no stones, no engraving) hanging from a small bale ring.
- Both chains end at the same small lobster clasp, followed by a short extender chain ending in a tiny round flat gold disc.
- NO gemstones, NO pearls, NO engravings of text, NO additional charms. Exactly one heart and exactly one feather.
- The heart sits above and slightly to the side of the feather, as in the references; the two chains drape in two parallel soft curves.
`.trim(),
  realRefs: [
    { file: "real-detalle-corazon-pluma.jpg", caption: "close-up of the real heart and feather" },
    { file: "real-collar-completo.jpg", caption: "the whole real necklace, both chains" },
    { file: "real-color-original.jpg", caption: "real piece in original color (true gold tone)" },
    { file: "real-cierre.jpg", caption: "real lobster clasp and chains" },
  ],
  styleRef: { file: "estilo-aprobado.jpg", caption: "APPROVED visual style and mood to match (lighting, stone, linen, color) — match its feel, not necessarily its exact composition" },
};

export type Shot = {
  id: string;
  title: string;
  aspectRatio: AspectRatio;
  useStyleRef: boolean;
  scene: string;
};

export const SHOTS_LATIDO_LIBRE: Shot[] = [
  {
    id: "01-hero-travertino",
    title: "Principal · flat lay sobre travertino",
    aspectRatio: "4:5",
    useStyleRef: true,
    scene: `SHOT: Hero product photograph, high-angle three-quarter flat lay. The full necklace rests on a honed cream travertine slab, both chains draped in two soft parallel S-curves, the clasp and extender visible at the top, heart and feather clearly visible and sharp in the lower center. A folded raw linen cloth at the right edge, a sprig of dried eucalyptus entering from the upper left, a matte ceramic dish partly visible at the far right edge. Warm window light from the upper left, soft shadows under the chains. Portrait 4:5.`,
  },
  {
    id: "02-macro-corazon-pluma",
    title: "Detalle · corazón y pluma en macro",
    aspectRatio: "4:5",
    useStyleRef: true,
    scene: `SHOT: Extreme macro close-up of the heart and feather charms and the chains around them, resting on honed travertine with a soft linen fold out of focus behind. Very shallow depth of field: the heart and feather are tack sharp, with the chain links crisp, everything else melts into soft cream bokeh. Mirror-polished gold catching a soft window highlight, the heart reflecting a bright rounded window reflection. Portrait 4:5.`,
  },
  {
    id: "03-puesto-cuello",
    title: "Puesto · cuello y clavícula",
    aspectRatio: "4:5",
    useStyleRef: false,
    scene: `SHOT: Editorial worn photograph. A woman's neck, collarbone and upper chest, cropped at the chin so the face is NOT visible. She wears a loose white linen shirt with an open collar. Warm sunlight from a window casts soft diagonal light and shadow patterns across her skin. Medium-brown hair falls to one side. Natural skin texture, no retouching sheen. She wears the double necklace: the shorter chain with the small heart rests at the base of the neck, the longer snake chain with the feather hangs lower on the chest; both lie naturally on the skin and clothing in two parallel curves. The pieces are small and delicate in the frame, true to real scale (heart ~1 cm). Soft neutral warm-gray background. Portrait 4:5.`,
  },
  {
    id: "04-bandeja-ceramica",
    title: "Estilo de vida · bandeja de cerámica",
    aspectRatio: "1:1",
    useStyleRef: true,
    scene: `SHOT: The necklace gently coiled and draped over the rim of a handmade matte cream ceramic jewelry dish, resting on raw linen, with the heart and feather hanging naturally over the edge toward the camera. A sprig of dried eucalyptus beside the dish. Soft window light, calm still life, lots of negative space. Square 1:1.`,
  },
  {
    id: "05-regalo",
    title: "Regalo · caja abierta",
    aspectRatio: "4:5",
    useStyleRef: true,
    scene: `SHOT: Gift presentation. An open cream rigid gift box with off-white tissue paper, the double necklace laid on the tissue with heart and feather clearly visible, a small blank cream card (no text on it) tucked beside it and a thin natural linen ribbon. Soft window light, honed travertine surface under the box, a dried eucalyptus sprig. Premium, tender, minimal. Portrait 4:5.`,
  },
  {
    id: "06-banner-amplio",
    title: "Banner · amplio con espacio para texto",
    aspectRatio: "16:9",
    useStyleRef: true,
    scene: `SHOT: Wide editorial banner. The necklace on the right third of the frame, draped on a honed travertine slab with soft linen folds, heart and feather sharp. The entire left half of the image is calm empty travertine and soft out-of-focus cream background — clean negative space reserved for headline text (do NOT write any text). Warm window light from the left. Landscape 16:9.`,
  },
  {
    id: "07-cierre-extensor",
    title: "Detalle · cierre y cadena extensora",
    aspectRatio: "4:5",
    useStyleRef: true,
    scene: `SHOT: Macro of the lobster clasp, the extender chain and its small round disc end, with the two chains converging, resting on a sand-colored linen fold. Tack-sharp gold hardware, shallow depth of field, warm soft light. Portrait 4:5.`,
  },
];

export function buildPrompt(product: ProductBrief, shot: Shot, hasStyleRef: boolean): string {
  const refs = product.realRefs.map((r, i) => `Image ${i + 1}: ${r.caption}.`);
  if (hasStyleRef && product.styleRef) refs.push(`Image ${product.realRefs.length + 1}: ${product.styleRef.caption}.`);
  return [
    "Create ONE photorealistic professional jewelry photograph.",
    "REFERENCE IMAGES (provided after this text, in this order):",
    refs.join("\n"),
    "Reproduce the real product faithfully from the real-product references (shape, proportions, chain types, charm shapes, gold tone). Do not invent details that are not in them.",
    product.fidelity,
    STYLE_BIBLE,
    shot.scene,
    "Output only the final image.",
  ].join("\n\n");
}
