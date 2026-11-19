import { cn } from "@/lib/utils";

/** Columnas de la grilla en escritorio (densidad elegida por la usuaria). */
export type Density = 3 | 4;

/** Posición de la pieza editorial: tras el sexto producto (o al final si hay menos). */
export const PROMO_AFTER = 6;

export const sizesByDensity: Record<Density, string> = {
  3: "(min-width: 1536px) 450px, (min-width: 768px) 31vw, 46vw",
  4: "(min-width: 1536px) 340px, (min-width: 1024px) 23vw, (min-width: 768px) 31vw, 46vw",
};

/** Clases de la grilla, compartidas por el explorador y su versión estática para que el relevo no salte. */
export function gridClassName(density: Density) {
  return cn(
    "relative grid grid-cols-2 gap-x-4 gap-y-11 md:grid-cols-3 md:gap-x-6 md:gap-y-16",
    density === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3 lg:gap-x-8",
  );
}
