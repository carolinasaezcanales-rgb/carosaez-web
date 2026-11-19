import type { StaticImageData } from "next/image";
import type { Product } from "@/lib/catalog";
import { photos } from "@/lib/images";

/** Guías de compra (contenido para Google): índice en `/guias`, sitemap y pie de página. */
export type Guide = {
  slug: string;
  /** Título de la página (≤ 60 caracteres con el sufijo de marca). */
  title: string;
  /** Meta descripción (≤ 155 caracteres). */
  description: string;
  eyebrow: string;
  excerpt: string;
  image: StaticImageData;
  imageAlt: string;
  /** Fecha de publicación (AAAA-MM-DD) para el JSON-LD `Article`. */
  published: string;
};

export const guides: Guide[] = [
  {
    slug: "regalos-hasta-25000",
    title: "Regalos de joyas hasta $25.000",
    description:
      "Ideas de regalo en joyas con baño de oro 18k por menos de $25.000: aros, collares y kits que llegan en caja de regalo y sin precios a la vista.",
    eyebrow: "Guía de regalos",
    excerpt: "Aros, collares y kits por menos de $25.000, listos para regalar en nuestra caja firma.",
    image: photos.categorySets,
    imageAlt: "Kit de tres pares de topos de cristal Caro Sáez en su caja de regalo",
    published: "2026-11-08",
  },
  {
    slug: "como-elegir-aros-de-acero-quirurgico",
    title: "Cómo elegir aros de acero quirúrgico",
    description:
      "Qué es el acero quirúrgico 316L, por qué es hipoalergénico y cómo elegir entre topos y argollas con baño de oro 18k. Una guía simple, con ejemplos reales.",
    eyebrow: "Guía de aros",
    excerpt: "Qué es el acero 316L, cómo cuidar su baño de oro 18k y cómo elegir entre topos y argollas.",
    image: photos.categoryAros,
    imageAlt: "Argollas doradas con colgante Caro Sáez en su caja de regalo",
    published: "2026-11-08",
  },
  {
    slug: "acero-quirurgico-o-plata-925",
    title: "Acero quirúrgico o plata 925: cuál elegir",
    description:
      "Diferencias entre acero quirúrgico 316L y plata 925 con baño de oro 18k: resistencia, cuidados, precios e hipoalergenia, para elegir la joya para ti.",
    eyebrow: "Guía de materiales",
    excerpt: "Resistencia, cuidados, precios e hipoalergenia de cada material, lado a lado.",
    image: photos.lifestyle[5],
    imageAlt: "Aros dorados Caro Sáez sobre un plato de cerámica",
    published: "2026-11-08",
  },
];

export const guideHref = (slug: string) => `/guias/${slug}`;

/** Guía relacionada con cada categoría, enlazada desde su página. */
const categoryGuides: Record<string, string> = {
  aros: "como-elegir-aros-de-acero-quirurgico",
  collares: "acero-quirurgico-o-plata-925",
  sets: "regalos-hasta-25000",
};

export const guideForCategory = (category: string) => guides.find((guide) => guide.slug === categoryGuides[category]);

export function getGuide(slug: string) {
  const guide = guides.find((item) => item.slug === slug);
  if (!guide) throw new Error(`Guía desconocida: ${slug}`);
  return guide;
}

/** Texto de la ficha (nombre, descripción y detalles) para clasificar piezas por estilo. */
const productText = (product: Product) =>
  [product.name, product.description, ...product.details.map((detail) => `${detail.label} ${detail.value}`)].join(" ").toLowerCase();

export const hasWord = (product: Product, pattern: RegExp) => pattern.test(productText(product));

export const inStock = (products: readonly Product[]) => products.filter((product) => product.stock > 0);

export const byPrice = (a: Product, b: Product) => a.price - b.price;
