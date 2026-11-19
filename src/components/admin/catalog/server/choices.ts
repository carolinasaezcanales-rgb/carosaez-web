import { categories, collections, materials } from "@/lib/catalog";
import { getCollectionOverrides } from "./collection-store";

/** Categorías, colecciones y materiales para filtros y selectores (con nombres editados en Colecciones). */
export async function catalogChoices() {
  const overrides = await getCollectionOverrides();
  return {
    categories: categories.map((c) => ({ value: c.slug as string, label: overrides.categories[c.slug]?.name || c.name })),
    collections: collections.map((c) => ({ value: c.slug as string, label: overrides.collections[c.slug]?.name || c.name })),
    materials: materials.map((m) => ({ value: m.slug as string, label: m.name, short: m.short })),
  };
}
