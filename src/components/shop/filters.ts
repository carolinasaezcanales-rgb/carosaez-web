/**
 * Lógica isomórfica del explorador de joyas: valores válidos de cada filtro,
 * etiquetas, filtrado, conteos por faceta y orden. Sin dependencias de cliente,
 * para poder reutilizarla en servidor si hiciera falta.
 */
import {
  categories,
  collections,
  getCategory,
  getCollection,
  getMaterial,
  materials,
  searchProducts,
  toneLabels,
  type CategorySlug,
  type CollectionSlug,
  type MaterialSlug,
  type Product,
  type Tone,
} from "@/lib/catalog";
import { formatPrice } from "@/lib/format";

export const categoryValues = categories.map((category) => category.slug);
export const materialValues = materials.map((material) => material.slug);
export const collectionValues = collections.map((collection) => collection.slug);
export const toneValues = Object.keys(toneLabels) as Tone[];

export const priceRanges = [
  { value: "hasta-15000", label: `Hasta ${formatPrice(15000)}`, min: 0, max: 15000 },
  {
    value: "15000-30000",
    label: `${formatPrice(15000)} a ${formatPrice(30000)}`,
    min: 15000,
    max: 30000,
  },
  { value: "mas-de-30000", label: `Más de ${formatPrice(30000)}`, min: 30000, max: Number.POSITIVE_INFINITY },
] as const;

export type PriceRange = (typeof priceRanges)[number]["value"];
export const priceValues = priceRanges.map((range) => range.value);

export const sortOptions = [
  { value: "destacados", label: "Destacados" },
  { value: "novedades", label: "Novedades" },
  { value: "precio-asc", label: "Precio: menor a mayor" },
  { value: "precio-desc", label: "Precio: mayor a menor" },
] as const;

export type SortKey = (typeof sortOptions)[number]["value"];
/** "relevancia" solo existe implícitamente cuando hay una búsqueda activa. */
export type EffectiveSort = SortKey | "relevancia";
export const sortValues = sortOptions.map((option) => option.value);

export const sortLabels: Record<EffectiveSort, string> = {
  relevancia: "Relevancia",
  destacados: "Destacados",
  novedades: "Novedades",
  "precio-asc": "Precio: menor a mayor",
  "precio-desc": "Precio: mayor a menor",
};

export type ShopFilters = {
  categoria: CategorySlug | null;
  material: MaterialSlug | null;
  tono: Tone | null;
  coleccion: CollectionSlug | null;
  precio: PriceRange | null;
  orden: SortKey | null;
  q: string;
};

export type FacetKey = "categoria" | "material" | "tono" | "coleccion" | "precio";

/** Facetas del panel de filtros (la categoría vive en la fila de píldoras). */
export const panelFacets = ["material", "tono", "coleccion", "precio"] as const;
export type PanelFacet = (typeof panelFacets)[number];

const facetKeys: FacetKey[] = ["categoria", "material", "tono", "coleccion", "precio"];

export const facetTitles: Record<FacetKey, string> = {
  categoria: "Categoría",
  material: "Material",
  tono: "Tono",
  coleccion: "Colección",
  precio: "Precio",
};

export type FacetOption = { value: string; label: string; hint?: string };

/** Opciones de cada faceta del panel, con etiquetas listas para mostrar. */
export const facetOptions: Record<PanelFacet, FacetOption[]> = {
  material: materials.map((material) => ({
    value: material.slug,
    label: material.short,
    hint: material.slug === "acero-quirurgico" ? "316L hipoalergénico" : undefined,
  })),
  tono: toneValues.map((tone) => ({ value: tone, label: toneLabels[tone] })),
  coleccion: collections.map((collection) => ({
    value: collection.slug,
    label: collection.name,
    hint: collection.eyebrow,
  })),
  precio: priceRanges.map((range) => ({ value: range.value, label: range.label })),
};

function matchesFacet(product: Product, key: FacetKey, value: string) {
  switch (key) {
    case "categoria":
      return product.category === value;
    case "material":
      return product.material === value;
    case "tono":
      return product.tone === value;
    case "coleccion":
      return product.collection === value;
    case "precio": {
      const range = priceRanges.find((candidate) => candidate.value === value);
      return range ? product.price > range.min && product.price <= range.max : true;
    }
  }
}

/** Productos que cumplen todos los filtros activos, opcionalmente ignorando una faceta. */
export function applyFilters(pool: Product[], filters: ShopFilters, skip?: FacetKey) {
  return pool.filter((product) =>
    facetKeys.every((key) => {
      const value = filters[key];
      return key === skip || value === null || matchesFacet(product, key, value);
    }),
  );
}

/** Restringe el catálogo a la búsqueda libre y guarda el orden de relevancia. */
export function searchPool(products: Product[], query: string) {
  if (!query) return { pool: products, rank: null };
  const ranked = searchProducts(products, query, products.length);
  const rank = new Map(ranked.map((product, index) => [product.slug as string, index]));
  return { pool: products.filter((product) => rank.has(product.slug)), rank };
}

/** Conteo de resultados que daría cada opción de una faceta, respetando el resto de filtros. */
export function facetCounts(pool: Product[], filters: ShopFilters, key: FacetKey, values: readonly string[]) {
  const base = applyFilters(pool, filters, key);
  const counts: Record<string, number> = {};
  for (const value of values) {
    counts[value] = base.filter((product) => matchesFacet(product, key, value)).length;
  }
  return { total: base.length, counts };
}

export function sortProducts(list: Product[], sort: EffectiveSort, rank: Map<string, number> | null) {
  const sorted = [...list];
  switch (sort) {
    case "relevancia":
      return rank ? sorted.sort((a, b) => (rank.get(a.slug) ?? 0) - (rank.get(b.slug) ?? 0)) : sorted;
    case "novedades":
      return sorted.sort((a, b) => b.releasedAt.localeCompare(a.releasedAt));
    case "precio-asc":
      return sorted.sort((a, b) => a.price - b.price || b.reviewCount - a.reviewCount);
    case "precio-desc":
      return sorted.sort((a, b) => b.price - a.price || b.reviewCount - a.reviewCount);
    case "destacados":
      return sorted.sort(
        (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || b.reviewCount - a.reviewCount,
      );
  }
}

export function effectiveSort(filters: Pick<ShopFilters, "orden" | "q">): EffectiveSort {
  return filters.orden ?? (filters.q.trim() ? "relevancia" : "destacados");
}

/** Limpia la búsqueda para mostrarla dentro de un titular (sin marcas de cursiva). */
export function displayQuery(query: string) {
  return query.replace(/[*«»]/g, "").replace(/\s+/g, " ").trim().slice(0, 48);
}

export type ActiveChip = { key: FacetKey | "q"; label: string };

/** Filtros activos en forma de etiquetas legibles, en el orden en que se muestran. */
export function activeChips(filters: ShopFilters): ActiveChip[] {
  const chips: ActiveChip[] = [];
  const query = displayQuery(filters.q);
  if (query) chips.push({ key: "q", label: `«${query}»` });
  if (filters.categoria) chips.push({ key: "categoria", label: getCategory(filters.categoria)?.name ?? "" });
  if (filters.material) chips.push({ key: "material", label: getMaterial(filters.material)?.short ?? "" });
  if (filters.tono) chips.push({ key: "tono", label: toneLabels[filters.tono] });
  if (filters.coleccion) {
    chips.push({ key: "coleccion", label: `Colección ${getCollection(filters.coleccion)?.name ?? ""}` });
  }
  if (filters.precio) {
    chips.push({ key: "precio", label: priceRanges.find((range) => range.value === filters.precio)?.label ?? "" });
  }
  return chips;
}

/** Número de filtros del panel activos (sin contar categoría ni búsqueda). */
export function panelFilterCount(filters: ShopFilters) {
  return panelFacets.filter((key) => filters[key] !== null).length;
}

/** Búsquedas sugeridas para estados vacíos. */
export const suggestedSearches = ["argollas", "corazón", "perla", "plata", "inicial"];
