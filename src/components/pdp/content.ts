import type { MaterialSlug, ProductOption } from "@/lib/catalog";

/** Centinela al final de la ficha: la barra móvil de compra se oculta al alcanzarlo. */
export const PDP_END_ID = "ficha-fin";

/** Umbral de "quedan pocas unidades". */
export const LOW_STOCK_THRESHOLD = 8;

/** Consejos de cuidado según el material de la joya. */
export const careTips: Record<MaterialSlug, string[]> = {
  "plata-925": [
    "Guárdala en su bolsita o caja, lejos de la humedad y de la luz directa.",
    "Póntela al final de tu rutina: perfumes, cremas y cloro opacan la plata.",
    "Sácatela para nadar, ducharte o hacer deporte.",
    "Si pierde brillo, un paño suave para plata le devuelve su luz.",
  ],
  "plata-925-bano-oro": [
    "Póntela después del perfume y las cremas para cuidar el baño de oro.",
    "Evita el agua de mar, la piscina y los productos de limpieza.",
    "Límpiala solo con un paño suave y seco, sin productos abrasivos.",
    "Guárdala por separado para que no se raye con otras joyas.",
  ],
  "acero-quirurgico": [
    "Puedes usarla todos los días: resiste el agua y el sudor.",
    "Para limpiarla, usa agua tibia con jabón neutro y sécala bien.",
    "Evita el cloro de la piscina y los productos abrasivos.",
    "Guárdala en su caja para mantener intacto el brillo del baño de oro.",
  ],
};

const optionPhrases: Record<string, string> = {
  Talla: "una talla",
  Largo: "un largo",
  "Tamaño": "un tamaño",
  Letra: "tu letra",
};

/** "un largo", "una talla", "tu letra"… para mensajes como "Elige un largo". */
export function optionPhrase(option: ProductOption) {
  return optionPhrases[option.name] ?? "una opción";
}

/** Opciones que enlazan a la guía de tallas. */
export function hasSizeGuide(option: ProductOption) {
  return option.name === "Talla" || option.name === "Largo";
}

/** Primera letra en minúscula: "Plata 925" → "plata 925" (respeta "316L"). */
export function lowerFirst(text: string) {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
