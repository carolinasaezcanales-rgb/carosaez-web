/**
 * Aplica las ediciones del admin (/admin/colecciones) sobre el catálogo base.
 * Puro e isomórfico; el servidor entrega las ediciones leídas de `repos/collections`.
 */
import type { Category, Collection } from "@/lib/catalog";
import { resolveProductImage } from "@/lib/catalog-adapter";
import type { CollectionOverrides } from "@/components/admin/catalog/collection-types";

const text = (value: string | undefined, fallback: string) => (value && value.trim() ? value : fallback);

export function applyCollectionOverrides(base: Collection[], overrides: CollectionOverrides, mediaBase: string): Collection[] {
  return base.map((c) => {
    const o = overrides.collections[c.slug];
    if (!o) return c;
    return {
      ...c,
      name: text(o.name, c.name),
      eyebrow: text(o.eyebrow, c.eyebrow),
      tagline: text(o.tagline, c.tagline),
      description: text(o.description, c.description),
      story: text(o.story, c.story),
      image: (o.image && resolveProductImage(o.image, mediaBase)) || c.image,
    };
  });
}

export function applyCategoryOverrides(base: Category[], overrides: CollectionOverrides, mediaBase: string): Category[] {
  return base.map((c) => {
    const o = overrides.categories[c.slug];
    if (!o) return c;
    return {
      ...c,
      name: text(o.name, c.name),
      description: text(o.description, c.description),
      image: (o.image && resolveProductImage(o.image, mediaBase)) || c.image,
    };
  });
}
