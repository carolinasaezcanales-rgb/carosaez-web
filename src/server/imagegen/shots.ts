/**
 * Catálogo de tomas genéricas reutilizables para CUALQUIER producto.
 * Isomórfico (sin imports de servidor): el diálogo del admin lo usa para listar las tomas y el
 * servidor para armar la escena. La dirección de arte (STYLE_BIBLE) se agrega en `buildPrompt`.
 * Las escenas van en inglés (los modelos de imagen las siguen mejor); títulos y textos de UI en español.
 */
import type { AspectRatio } from "@/server/imagegen/gemini";
import { SHOTS_LATIDO_LIBRE, type Shot } from "@/server/imagegen/brief";

export const COLLAR_LATIDO_LIBRE_SLUG = "collar-latido-libre";

export type JewelryKind = "earrings" | "necklace" | "bracelet" | "ring" | "set";

export type ShotContext = {
  kind: JewelryKind;
  /** Nombre del producto (para el texto alternativo). */
  name: string;
};

/** Categorías de la tienda → tipo de joya. Lo desconocido se trata como un set (sin toma "puesto"). */
export function jewelryKind(category: string): JewelryKind {
  switch (category) {
    case "aros":
      return "earrings";
    case "collares":
      return "necklace";
    case "pulseras":
      return "bracelet";
    case "anillos":
      return "ring";
    default:
      return "set";
  }
}

const NOUN: Record<JewelryKind, { singular: string; verb: string }> = {
  earrings: { singular: "pair of earrings", verb: "lies" },
  necklace: { singular: "necklace", verb: "lies" },
  bracelet: { singular: "bracelet", verb: "lies" },
  ring: { singular: "ring", verb: "rests" },
  set: { singular: "jewelry set (all pieces together)", verb: "lie" },
};

export type GenericShot = {
  id: string;
  title: string;
  /** Una línea para la tarjeta del diálogo. */
  blurb: string;
  aspectRatio: AspectRatio;
  /** Solo para ciertas joyas (p. ej. el cierre solo en collares y pulseras). */
  kinds?: JewelryKind[];
  scene: (ctx: ShotContext) => string;
  /** Texto alternativo sugerido (sin mencionar IA). */
  alt: (ctx: ShotContext) => string;
};

const worn: Record<JewelryKind, string> = {
  earrings: `SHOT: Editorial worn photograph, profile view of a woman's ear and jawline, cropped below the eye so most of the face is NOT visible. Medium-brown hair is gently tucked behind the ear. She wears the earrings (both visible only if natural; at least the nearest one is sharp and fully visible). Warm sunlight from a window grazes her skin; natural skin texture, no retouching sheen. Plain white linen collar at the edge of the frame. Soft neutral warm-gray background. The earrings keep their true small scale. Portrait 4:5.`,
  necklace: `SHOT: Editorial worn photograph. A woman's neck, collarbone and upper chest, cropped at the chin so the face is NOT visible. She wears a loose white linen shirt with an open collar. Warm sunlight from a window casts soft diagonal light and shadows across her skin; medium-brown hair falls to one side; natural skin texture, no retouching sheen. The necklace lies naturally on the skin, exactly as designed, at true real scale (delicate in the frame). Soft neutral warm-gray background. Portrait 4:5.`,
  bracelet: `SHOT: Editorial worn photograph. A woman's wrist and forearm resting on a honed cream travertine surface next to a folded raw linen cloth, hand relaxed and elegant, cropped so no face is visible. She wears the bracelet closed on the wrist, exactly as designed, true scale. Natural skin texture, short natural nails with a sheer neutral polish, warm sunlight from the upper left with soft shadows. Portrait 4:5.`,
  ring: `SHOT: Editorial worn photograph. A woman's relaxed hand with fingers softly curved, resting on a folded raw linen cloth over honed cream travertine, cropped at the wrist so no face is visible. She wears the ring on one finger, exactly as designed, true scale; the ring is the sharpest element. Natural skin texture, short natural nails with a sheer neutral polish, no other rings, warm sunlight from the upper left. Portrait 4:5.`,
  set: "",
};

const wornAlt: Record<JewelryKind, string> = {
  earrings: "puestos en la oreja",
  necklace: "puesto en el cuello",
  bracelet: "puesta en la muñeca",
  ring: "puesto en la mano",
  set: "",
};

export const GENERIC_SHOTS: GenericShot[] = [
  {
    id: "principal-travertino",
    title: "Principal · sobre travertino",
    blurb: "Foto de catálogo en plano cenital, con lino y eucalipto.",
    aspectRatio: "4:5",
    scene: (c) =>
      `SHOT: Hero product photograph, high-angle three-quarter flat lay. The ${NOUN[c.kind].singular} ${NOUN[c.kind].verb} on a honed cream travertine slab, arranged naturally so its whole design is clearly visible and razor sharp in the center of the frame. A folded raw linen cloth at the right edge, a sprig of dried eucalyptus entering from the upper left, a matte ceramic dish partly visible at the far edge. Warm window light from the upper left, soft shadows under the piece. Portrait 4:5.`,
    alt: (c) => `${c.name} sobre travertino`,
  },
  {
    id: "macro-detalle",
    title: "Detalle · macro",
    blurb: "Primer plano extremo del diseño y el brillo del metal.",
    aspectRatio: "4:5",
    scene: (c) =>
      `SHOT: Extreme macro close-up of the most distinctive part of the ${NOUN[c.kind].singular}, resting on honed travertine with a soft linen fold out of focus behind. Very shallow depth of field: the design is tack sharp, everything else melts into soft cream bokeh. The metal catches a soft window highlight. Portrait 4:5.`,
    alt: (c) => `Detalle de ${c.name}`,
  },
  {
    id: "puesto",
    title: "Puesto · en modelo",
    blurb: "La pieza puesta, a escala real, sin mostrar el rostro.",
    aspectRatio: "4:5",
    kinds: ["earrings", "necklace", "bracelet", "ring"],
    scene: (c) => worn[c.kind],
    alt: (c) => `${c.name} ${wornAlt[c.kind]}`.trim(),
  },
  {
    id: "bandeja-ceramica",
    title: "Estilo de vida · bandeja de cerámica",
    blurb: "Sobre una bandeja de cerámica artesanal, aire y calma.",
    aspectRatio: "1:1",
    scene: (c) =>
      `SHOT: The ${NOUN[c.kind].singular} gently placed in a handmade matte cream ceramic jewelry dish, resting on raw linen, the design clearly visible toward the camera. A sprig of dried eucalyptus beside the dish. Soft window light, calm still life, lots of negative space. Square 1:1.`,
    alt: (c) => `${c.name} en bandeja de cerámica`,
  },
  {
    id: "regalo",
    title: "Regalo · caja abierta",
    blurb: "Presentada en una caja de regalo con papel de seda.",
    aspectRatio: "4:5",
    scene: (c) =>
      `SHOT: Gift presentation. An open cream rigid gift box with off-white tissue paper, the ${NOUN[c.kind].singular} laid on the tissue with its whole design clearly visible, a small blank cream card (no text on it) tucked beside it and a thin natural linen ribbon. Soft window light, honed travertine surface under the box, a dried eucalyptus sprig. Premium, tender, minimal. Portrait 4:5.`,
    alt: (c) => `${c.name} en caja de regalo`,
  },
  {
    id: "banner-amplio",
    title: "Banner · amplio con espacio para texto",
    blurb: "Formato horizontal con la mitad libre para titulares.",
    aspectRatio: "16:9",
    scene: (c) =>
      `SHOT: Wide editorial banner. The ${NOUN[c.kind].singular} on the right third of the frame, on a honed travertine slab with soft linen folds, design sharp. The entire left half of the image is calm empty travertine and soft out-of-focus cream background — clean negative space reserved for headline text (do NOT write any text). Warm window light from the left. Landscape 16:9.`,
    alt: (c) => `${c.name}, imagen panorámica`,
  },
  {
    id: "detalle-cierre",
    title: "Detalle · cierre",
    blurb: "Macro del broche y la cadena (solo collares y pulseras).",
    aspectRatio: "4:5",
    kinds: ["necklace", "bracelet"],
    scene: (c) =>
      `SHOT: Macro of the clasp and the chain ends of the ${NOUN[c.kind].singular}, exactly as in the reference photographs, resting on a sand-colored linen fold. Tack-sharp hardware, shallow depth of field, warm soft light. Portrait 4:5.`,
    alt: (c) => `Cierre de ${c.name}`,
  },
];

/** Tomas disponibles para un producto (las del collar hecho a mano usan sus tomas propias). */
export type ShotOption = { id: string; title: string; blurb: string; aspectRatio: AspectRatio };

export function shotOptions(slug: string, category: string): ShotOption[] {
  if (slug === COLLAR_LATIDO_LIBRE_SLUG) {
    return SHOTS_LATIDO_LIBRE.map((s) => ({ id: s.id, title: s.title, blurb: "Toma de la sesión original de este producto.", aspectRatio: s.aspectRatio }));
  }
  const kind = jewelryKind(category);
  return GENERIC_SHOTS.filter((s) => !s.kinds || s.kinds.includes(kind)).map(({ id, title, blurb, aspectRatio }) => ({ id, title, blurb, aspectRatio }));
}

/** Convierte una toma genérica en un `Shot` de `brief.ts` (el generador común). */
export function resolveGenericShot(id: string, ctx: ShotContext): { shot: Shot; alt: string } | null {
  const g = GENERIC_SHOTS.find((s) => s.id === id);
  if (!g || (g.kinds && !g.kinds.includes(ctx.kind))) return null;
  return {
    shot: { id: g.id, title: g.title, aspectRatio: g.aspectRatio, useStyleRef: false, scene: g.scene(ctx) },
    alt: g.alt(ctx),
  };
}

/** Toma libre: solo la instrucción del usuario sobre la dirección de arte de la marca. */
export function customShot(instruction: string, ctx: ShotContext, aspectRatio: AspectRatio): Shot {
  return {
    id: "personalizada",
    title: "Personalizada",
    aspectRatio,
    useStyleRef: false,
    scene: `SHOT: Photograph of the ${NOUN[ctx.kind].singular} in the brand's art direction. ${instruction} Keep the product itself exactly as in the references. Aspect ratio ${aspectRatio}.`,
  };
}
