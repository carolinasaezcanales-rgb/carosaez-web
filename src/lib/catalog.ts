/**
 * Catálogo de Caro Sáez Joyas: tipos de vista, taxonomía editorial (categorías, colecciones,
 * materiales) y helpers isomórficos (servidor y cliente).
 *
 * Los PRODUCTOS viven en DynamoDB (`StoredProduct`, fuente de verdad); `catalog-seed.ts` es la
 * semilla/respaldo. Las páginas los leen con `@/lib/data` (cacheado, etiquetas `products`) y los
 * componentes de cliente (bolsa, búsqueda, favoritos…) desde `CatalogProvider`
 * (`useCatalog()`); por eso los helpers de consulta reciben la lista de productos como primer
 * argumento en vez de leer un arreglo global.
 */
import type { StaticImageData } from "next/image";
import type { ProductPromo } from "@/lib/campaign";
import { photos } from "@/lib/images";
import { normalize } from "@/lib/utils";

export type CategorySlug = "aros" | "collares" | "pulseras" | "anillos" | "sets";
export type CollectionSlug = "esencia" | "luz" | "momentos";
export type MaterialSlug = "plata-925" | "plata-925-bano-oro" | "acero-quirurgico";
export type Tone = "dorado" | "plateado";
export type Badge = "nuevo" | "mas-vendido" | "edicion-limitada";

export type ProductOption = { name: string; values: string[] };
export type ProductDetail = { label: string; value: string };

/** Imagen lista para `next/image`: foto del repo (import estático) o URL del bucket de medios. */
export type ProductImage = StaticImageData;

export type Product = {
  id: string;
  /** SKU y EAN-13 propios (públicos: datos estructurados / marketplaces). El código del fabricante NO está aquí. */
  sku?: string;
  ean?: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  /** Campaña vigente que rebaja esta joya (`price` ya es el precio rebajado y `compareAtPrice` el de lista). */
  promo?: ProductPromo;
  category: CategorySlug;
  collection: CollectionSlug;
  material: MaterialSlug;
  tone: Tone;
  /** Siempre hay al menos dos (si el producto tiene una sola foto se repite). */
  images: readonly [ProductImage, ProductImage, ...ProductImage[]];
  option?: ProductOption;
  details: ProductDetail[];
  badges: Badge[];
  rating: number;
  reviewCount: number;
  /** Unidades totales disponibles (suma de todas las opciones). */
  stock: number;
  /** Unidades por valor de opción; sin opción usa la clave "_". */
  stockByOption: Record<string, number>;
  /** Peso en gramos (solo la joya, sin embalaje). */
  weightGrams: number;
  featured?: boolean;
  /** Solo los productos `active` llegan a la tienda. */
  status: "active" | "draft" | "archived";
  /** Fecha de lanzamiento ISO, usada para ordenar por novedades. */
  releasedAt: string;
  /** Última modificación ISO (sitemap `lastmod`). Ausente en la semilla estática. */
  updatedAt?: string;
};

export type Category = {
  slug: CategorySlug;
  name: string;
  description: string;
  image: StaticImageData;
};

export type Collection = {
  slug: CollectionSlug;
  name: string;
  eyebrow: string;
  tagline: string;
  description: string;
  story: string;
  image: StaticImageData;
};

export type Material = {
  slug: MaterialSlug;
  name: string;
  short: string;
  description: string;
};

export const categories: Category[] = [
  {
    slug: "aros",
    name: "Aros",
    description: "Argollas, topos y gotas de luz para iluminar tu rostro.",
    image: photos.categoryAros,
  },
  {
    slug: "collares",
    name: "Collares",
    description: "Cadenas finas con dijes delicados que cuentan tu historia.",
    image: photos.categoryCollares,
  },
  {
    slug: "pulseras",
    name: "Pulseras",
    description: "Detalles delicados para tu muñeca, solos o superpuestos.",
    image: photos.categoryPulseras,
  },
  {
    slug: "anillos",
    name: "Anillos",
    description: "Bandas, solitarios y sets para apilar a tu manera.",
    image: photos.categoryAnillos,
  },
  {
    slug: "sets",
    name: "Sets",
    description: "Tres pares de aros en un kit, pensados para regalar (o regalarte).",
    image: photos.categorySets,
  },
];

export const collections: Collection[] = [
  {
    slug: "esencia",
    name: "Esencia",
    eyebrow: "Todos los días",
    tagline: "Piezas con carácter para todos los días.",
    description:
      "Corazones, tréboles, estrellas de mar y esmaltes de color: joyas pequeñas, livianas y con baño de oro que se convierten en parte de ti. Hechas para acompañarte del café de la mañana a la última conversación de la noche.",
    story:
      "Esencia nace de la idea de que las joyas más importantes son las que nunca te sacas. Acero quirúrgico hipoalergénico con baño de oro 18k de 5 micras, pensado para el ritmo de tu vida.",
    image: photos.collectionEsencia,
  },
  {
    slug: "luz",
    name: "Luz",
    eyebrow: "Brillo y cristal",
    tagline: "Circonias y cristales que atrapan la luz.",
    description:
      "Estrellas, flores y gotas con circonias y cristales, en acero y plata 925 con baño de oro 18k. Para los momentos en que quieres brillar, sin hacer ruido.",
    story:
      "Luz reúne nuestras piezas más luminosas: plata 925 y acero quirúrgico con baño de oro 18k de 5 micras, terminados para que cada destello se vea como en la foto.",
    image: photos.collectionLuz,
  },
  {
    slug: "momentos",
    name: "Momentos",
    eyebrow: "Kits y regalos",
    tagline: "Kits de tres pares para combinar o regalar.",
    description:
      "Kits de tres pares de topos de cristal y joyas pensadas para regalar, en nuestra caja firma y, si quieres, con una tarjeta con tu mensaje. Para celebrar a quienes quieres, o a ti misma.",
    story:
      "Momentos reúne las joyas pensadas para regalar. Cada pedido llega en nuestra caja de regalo y, si quieres, con una tarjeta con tus palabras.",
    image: photos.collectionMomentos,
  },
];

export const materials: Material[] = [
  {
    slug: "plata-925",
    name: "Plata 925",
    short: "Plata 925",
    description:
      "Plata de ley con 92,5% de plata pura, rodinada para mayor brillo y resistencia a las manchas.",
  },
  {
    slug: "plata-925-bano-oro",
    name: "Plata 925 con baño de oro 18k",
    short: "Baño de oro 18k",
    description:
      "Base de plata 925 recubierta con baño de oro 18k de 5 micras, amarillo o blanco según la pieza: el brillo del oro sobre la nobleza de la plata.",
  },
  {
    slug: "acero-quirurgico",
    name: "Acero quirúrgico 316L",
    short: "Acero quirúrgico",
    description:
      "Acero hipoalergénico de grado médico con baño de oro 18k de 5 micras.",
  },
];

export const badgeLabels: Record<Badge, string> = {
  nuevo: "Nuevo",
  "mas-vendido": "Más vendido",
  "edicion-limitada": "Edición limitada",
};

export const toneLabels: Record<Tone, string> = {
  dorado: "Dorado",
  plateado: "Plateado",
};

// ——— Helpers isomórficos ———
// Reciben la lista de productos (del CatalogProvider en cliente, de `@/lib/data` en servidor).

type Products = readonly Product[];

export function getProductBySlug(list: Products, slug: string) {
  return list.find((product) => product.slug === slug);
}

export function getCategory(slug: string) {
  return categories.find((category) => category.slug === slug);
}

export function getCollection(slug: string) {
  return collections.find((collection) => collection.slug === slug);
}

export function getMaterial(slug: string) {
  return materials.find((material) => material.slug === slug);
}

export function productsByCollection(list: Products, slug: CollectionSlug | string) {
  return list.filter((product) => product.collection === slug);
}

export function productsByCategory(list: Products, slug: CategorySlug | string) {
  return list.filter((product) => product.category === slug);
}

export function featuredProducts(list: Products) {
  return list.filter((product) => product.featured);
}

export function bestsellers(list: Products) {
  return [...list]
    .filter((product) => product.badges.includes("mas-vendido"))
    .sort((a, b) => b.reviewCount - a.reviewCount);
}

export function newArrivals(list: Products) {
  return [...list].sort((a, b) => b.releasedAt.localeCompare(a.releasedAt));
}

/** Productos relacionados: misma colección primero, luego misma categoría. */
export function relatedProducts(list: Products, slug: string, limit = 4) {
  const product = getProductBySlug(list, slug);
  if (!product) return [];
  const score = (candidate: Product) =>
    (candidate.collection === product.collection ? 2 : 0) +
    (candidate.category === product.category ? 1 : 0) +
    (candidate.tone === product.tone ? 0.5 : 0);
  return list
    .filter((candidate) => candidate.slug !== slug)
    .sort((a, b) => score(b) - score(a) || b.reviewCount - a.reviewCount)
    .slice(0, limit);
}

/** Búsqueda tolerante a tildes sobre nombre, descripción, material y colección. */
export function searchProducts(list: Products, query: string, limit = 24) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];
  return list
    .map((product) => {
      const haystack = normalize(
        [
          product.name,
          product.tagline,
          product.description,
          getMaterial(product.material)?.name,
          getCollection(product.collection)?.name,
          getCategory(product.category)?.name,
          toneLabels[product.tone],
        ].join(" "),
      );
      const name = normalize(product.name);
      const matches = terms.every((term) => haystack.includes(term));
      const score = terms.reduce((total, term) => total + (name.includes(term) ? 2 : 1), 0);
      return { product, matches, score };
    })
    .filter((entry) => entry.matches)
    .sort((a, b) => b.score - a.score || b.product.reviewCount - a.product.reviewCount)
    .slice(0, limit)
    .map((entry) => entry.product);
}

export function productHref(product: Pick<Product, "slug">) {
  return `/joyas/${product.slug}`;
}

// ——— Stock ———

/** Unidades de una opción (o del producto sin opciones). Si la opción no existe, 0. */
export function optionStock(product: Pick<Product, "stock" | "stockByOption" | "option">, option?: string) {
  if (!product.option) return product.stockByOption?._ ?? product.stock;
  if (!option) return product.stock;
  return product.stockByOption?.[option] ?? 0;
}

export type StockStatus = "out" | "low" | "ok";

/** "out" sin unidades, "low" si quedan `threshold` o menos, "ok" en otro caso. */
export function stockStatus(units: number, threshold: number): StockStatus {
  if (units <= 0) return "out";
  return units <= threshold ? "low" : "ok";
}
