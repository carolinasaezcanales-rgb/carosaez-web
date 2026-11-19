/**
 * Arma el `ProductBrief` (fidelidad + referencias) de CUALQUIER producto a partir de su ficha.
 * Reutiliza STYLE_BIBLE y `buildPrompt` de brief.ts: la dirección de arte es una sola.
 * Si el producto es el collar hecho a mano, se usa su brief manual (COLLAR_LATIDO_LIBRE).
 */
import { buildPrompt, COLLAR_LATIDO_LIBRE, SHOTS_LATIDO_LIBRE, type ProductBrief, type Shot } from "@/server/imagegen/brief";
import type { AspectRatio } from "@/server/imagegen/gemini";
import { COLLAR_LATIDO_LIBRE_SLUG, customShot, jewelryKind, resolveGenericShot } from "@/server/imagegen/shots";
import type { StoredProduct } from "@/server/types";

const MATERIAL_EN: Record<string, string> = {
  "plata-925": "sterling silver 925, rhodium-plated (bright cool silver)",
  "plata-925-bano-oro": "18k gold plating over sterling silver 925 (warm yellow gold)",
  "acero-quirurgico": "18k gold plating over 316L surgical steel (warm yellow gold)",
};

const TONE_EN = { dorado: "warm yellow gold tone", plateado: "bright cool silver tone" } as const;

const clean = (v: string, max: number) => v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export type BuiltGeneration = {
  brief: ProductBrief;
  shot: Shot;
  prompt: string;
  /** Texto alternativo sugerido para la imagen resultante. */
  alt: string;
  /** El brief manual del collar trae sus propias referencias en disco. */
  manualRefs: boolean;
  /** Cantidad de referencias del producto que acompañan al prompt (para numerarlas en el texto). */
  referenceCount: number;
};

export function isManualBriefProduct(slug: string) {
  return slug === COLLAR_LATIDO_LIBRE_SLUG;
}

/** Brief genérico: la fidelidad se ancla a las fotos reales de la galería. */
export function briefFromProduct(p: StoredProduct, referenceCount: number): ProductBrief {
  const kind = jewelryKind(p.category);
  const kindEn = { earrings: "pair of earrings", necklace: "necklace", bracelet: "bracelet", ring: "ring", set: "jewelry set" }[kind];
  // Una pieza de tono plateado NO se pinta dorada (aunque el material diga «baño de oro»): sin esto el modelo dibujaba oro en piezas plateadas.
  const material = p.tone === "plateado"
    ? (p.material === "acero-quirurgico"
        ? "316L surgical steel, bright cool polished silver tone (NOT gold, no yellow tint)"
        : "sterling silver 925, bright cool polished silver tone (NOT gold, no yellow tint)")
    : (MATERIAL_EN[p.material] ?? "fine jewelry metal");
  const specs = p.details
    .map((d) => `${clean(d.label, 40)}: ${clean(d.value, 80)}`)
    .filter((s) => s.length > 2)
    .slice(0, 10)
    .join("; ");
  const option = p.option ? ` Available ${clean(p.option.name, 30)} options: ${p.option.values.map((v) => clean(v, 20)).join(", ")} (show a single size).` : "";
  const fidelity = `
PRODUCT (reproduce EXACTLY the piece shown in the reference photographs — this is a real piece that customers will receive):
"${clean(p.name, 80)}", a ${kindEn} in ${material}, ${TONE_EN[p.tone]}.
${specs ? `Store specifications (in Spanish, for context only; the photographs prevail): ${specs}.` : ""}${option}
- Reproduce EXACTLY the piece in the reference photographs: same shape, proportions, settings, chain or link type, clasp and finish.
- Do NOT invent gemstones, pearls, crystals, charms, pendants, engravings or any element that is not visible in the references. Do not add or remove pieces.
- If a detail is unclear, keep it simple rather than inventing.
`.trim();
  return {
    key: p.slug,
    name: clean(p.name, 80),
    fidelity,
    realRefs: Array.from({ length: referenceCount }, (_, i) => ({
      file: `ref-${i + 1}`,
      caption: `real photograph ${i + 1} of the actual product, shot from a different angle (the source of truth for the design)`,
    })),
  };
}

/** Elige toma + brief + prompt. Devuelve null si la toma no existe o no aplica al producto. */
export function buildGeneration(
  p: StoredProduct,
  opts: { shotId?: string; customPrompt?: string; aspectRatio?: AspectRatio; referenceCount: number },
): BuiltGeneration | null {
  const customPrompt = opts.customPrompt ? clean(opts.customPrompt, 400) : "";

  if (isManualBriefProduct(p.slug)) {
    const shot = SHOTS_LATIDO_LIBRE.find((s) => s.id === opts.shotId);
    if (!shot) return null;
    const withStyle = shot.useStyleRef && !!COLLAR_LATIDO_LIBRE.styleRef;
    const base = buildPrompt(COLLAR_LATIDO_LIBRE, shot, withStyle);
    return {
      brief: COLLAR_LATIDO_LIBRE,
      shot,
      prompt: withExtra(base, customPrompt),
      alt: `${p.name}: ${shot.title.split("·").pop()?.trim().toLowerCase() ?? "imagen"}`,
      manualRefs: true,
      referenceCount: COLLAR_LATIDO_LIBRE.realRefs.length + (withStyle ? 1 : 0),
    };
  }

  const ctx = { kind: jewelryKind(p.category), name: p.name };
  const brief = briefFromProduct(p, opts.referenceCount);
  let shot: Shot;
  let alt: string;
  if (opts.shotId) {
    const found = resolveGenericShot(opts.shotId, ctx);
    if (!found) return null;
    shot = found.shot;
    alt = found.alt;
  } else if (customPrompt) {
    shot = customShot(customPrompt, ctx, opts.aspectRatio ?? "4:5");
    alt = p.name;
  } else {
    return null;
  }
  // La proporción elegida por el usuario manda sobre la de la toma.
  if (opts.aspectRatio && opts.aspectRatio !== shot.aspectRatio) {
    shot = {
      ...shot,
      aspectRatio: opts.aspectRatio,
      scene: shot.scene.replace(/ (Portrait 4:5|Square 1:1|Landscape 16:9)\.$/, ` Aspect ratio ${opts.aspectRatio}.`),
    };
  }
  const base = buildPrompt(brief, shot, false);
  return {
    brief,
    shot,
    prompt: opts.shotId ? withExtra(base, customPrompt) : base,
    alt,
    manualRefs: false,
    referenceCount: opts.referenceCount,
  };
}

function withExtra(prompt: string, extra: string) {
  if (!extra) return prompt;
  return prompt.replace(
    /\n\nOutput only the final image\.$/,
    `\n\nEXTRA DIRECTION FROM THE ART DIRECTOR (adjusts the scene only; never changes the product design): ${extra}\n\nOutput only the final image.`,
  );
}
