/**
 * Ediciones de colecciones y categorías. Se guardan como un único ítem `collections`
 * en carosaez-settings y se superponen al catálogo base (src/lib/catalog.ts).
 * `image` usa el mismo formato de clave que los productos: "media:<key>" (o vacío = foto de marca).
 */
export type CollectionOverride = {
  name?: string;
  eyebrow?: string;
  tagline?: string;
  description?: string;
  story?: string;
  image?: string;
};
export type CategoryOverride = { name?: string; description?: string; image?: string };

export type CollectionOverrides = {
  collections: Record<string, CollectionOverride>;
  categories: Record<string, CategoryOverride>;
};

export const emptyOverrides = (): CollectionOverrides => ({ collections: {}, categories: {} });
