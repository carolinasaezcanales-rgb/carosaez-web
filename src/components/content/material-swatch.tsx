import type { MaterialSlug } from "@/lib/catalog";
import { cn } from "@/lib/utils";

/** Datos editoriales de cada material, complementan `materials` de @/lib/catalog. */
export const materialFacts: Record<MaterialSlug, { numeral: string; caption: string; anchor: string }> = {
  "plata-925": { numeral: "925", caption: "Plata de ley", anchor: "plata-925" },
  "plata-925-bano-oro": { numeral: "18k", caption: "Baño de oro", anchor: "bano-de-oro" },
  "acero-quirurgico": { numeral: "316L", caption: "Acero quirúrgico", anchor: "acero-quirurgico" },
};

const finishes: Record<MaterialSlug, string> = {
  // Plata rodinada: brillo frío y pulido espejo.
  "plata-925":
    "radial-gradient(circle at 32% 26%, #ffffff 0%, #f1f2f3 18%, transparent 46%), conic-gradient(from 200deg at 50% 50%, #c9ccd0, #f4f5f6, #a4a9ae, #e6e8ea, #8e949a, #dfe2e4, #c9ccd0)",
  // Oro 18k: cálido, luminoso, con reflejo suave.
  "plata-925-bano-oro":
    "radial-gradient(circle at 32% 26%, #fffaf0 0%, #f6e6bb 16%, transparent 46%), conic-gradient(from 210deg at 50% 50%, #c9a964, #f3dfa6, #a8873f, #e4cb87, #8c6c2f, #ead39a, #c9a964)",
  // Acero con baño de oro 18k: dorado más profundo y satinado.
  "acero-quirurgico":
    "radial-gradient(circle at 32% 26%, #f8efd9 0%, #e8d3a0 14%, transparent 44%), conic-gradient(from 190deg at 50% 50%, #b8954f, #e2c98d, #8f723a, #d4b46f, #76592a, #dcc184, #b8954f)",
};

/** Esfera metálica que evoca el acabado de cada material. */
export function MaterialSwatch({ slug, className }: { slug: MaterialSlug; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-10 shrink-0 rounded-full shadow-[inset_0_-3px_8px_rgba(59,50,42,0.18),inset_0_2px_3px_rgba(255,255,255,0.6),0_10px_22px_-12px_rgba(59,50,42,0.55)]",
        className,
      )}
      style={{ backgroundImage: finishes[slug] }}
    />
  );
}
