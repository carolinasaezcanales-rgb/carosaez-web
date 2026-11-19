import type { MediaItem } from "@/server/repos/media";

/** Registro de una imagen subida (tabla carosaez-media; pk = key). `filename` es un atributo extra que guarda el admin. */
export type MediaRecord = MediaItem & { filename?: string };

/** Registro + datos derivados para mostrar en el navegador. */
export type MediaView = MediaRecord & {
  /** URL pública (MEDIA_BASE_URL). */
  url: string;
  /** Clave tal como se guarda en StoredProduct.images. */
  imageKey: string;
  /** Dónde se usa (productos, colecciones…). */
  usedBy: { type: "product" | "collection" | "campaign"; id: string; label: string }[];
};
