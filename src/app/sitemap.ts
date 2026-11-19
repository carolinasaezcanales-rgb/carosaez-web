import type { MetadataRoute } from "next";
import { productHref } from "@/lib/catalog";
import { getCategories, getCollections, getProducts } from "@/lib/data";
import { guideHref, guides } from "@/lib/guides";
import { absoluteUrl } from "@/lib/seo";

type ChangeFrequency = NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;

/**
 * Páginas estáticas indexables. Quedan fuera a propósito: carrito, checkout, favoritos, cuenta, baja,
 * admin, el panel y los enlaces de vendedoras (`/vendedoras/**` es noindex salvo su portada `/vendedoras`), `/r/**` y los filtros `/joyas?...` (canónica `/joyas`).
 * `catalog: true` = la fecha de modificación sigue a la del catálogo; el resto no declara `lastmod`
 * (no se inventan fechas: Google prefiere omitirla a una fecha falsa).
 */
const staticRoutes: { path: string; priority: number; changeFrequency: ChangeFrequency; catalog?: boolean; lastModified?: string }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly", catalog: true },
  { path: "/joyas", priority: 0.9, changeFrequency: "daily", catalog: true },
  { path: "/colecciones", priority: 0.8, changeFrequency: "weekly", catalog: true },
  { path: "/luma", priority: 0.6, changeFrequency: "monthly" },
  { path: "/nosotros", priority: 0.6, changeFrequency: "monthly" },
  { path: "/contacto", priority: 0.5, changeFrequency: "yearly" },
  { path: "/envios-y-cambios", priority: 0.4, changeFrequency: "yearly" },
  { path: "/guia-de-tallas", priority: 0.4, changeFrequency: "yearly" },
  { path: "/cuidados", priority: 0.4, changeFrequency: "yearly" },
  { path: "/preguntas-frecuentes", priority: 0.4, changeFrequency: "monthly" },
  { path: "/ayuda", priority: 0.5, changeFrequency: "monthly" },
  { path: "/guias", priority: 0.6, changeFrequency: "monthly" },
  ...guides.map((guide) => ({ path: guideHref(guide.slug), priority: 0.6, changeFrequency: "monthly" as const, lastModified: guide.published })),
  { path: "/vendedoras", priority: 0.4, changeFrequency: "monthly" },
  { path: "/terminos", priority: 0.2, changeFrequency: "yearly" },
  { path: "/privacidad", priority: 0.2, changeFrequency: "yearly" },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, collections, categories] = await Promise.all([getProducts(), getCollections(), getCategories()]);

  // Fechas deterministas (Cache Components, sin `new Date()`): la más reciente entre `updatedAt` y `releasedAt`.
  const modified = (list: typeof products) =>
    list.reduce((latest, product) => {
      const date = product.updatedAt && product.updatedAt > product.releasedAt ? product.updatedAt : product.releasedAt;
      return date > latest ? date : latest;
    }, "") || undefined;
  const catalogUpdated = modified(products);

  return [
    ...staticRoutes.map(({ path, priority, changeFrequency, catalog, lastModified }) => ({
      url: absoluteUrl(path),
      ...(lastModified ? { lastModified } : catalog && catalogUpdated ? { lastModified: catalogUpdated } : {}),
      changeFrequency,
      priority,
    })),
    // Colecciones y categorías solo si tienen joyas activas (las vacías responden con noindex).
    ...collections.flatMap((collection) => {
      const inCollection = products.filter((product) => product.collection === collection.slug);
      if (inCollection.length === 0) return [];
      return [
        {
          url: absoluteUrl(`/colecciones/${collection.slug}`),
          lastModified: modified(inCollection),
          changeFrequency: "weekly" as const,
          priority: 0.8,
          images: [absoluteUrl(collection.image.src)],
        },
      ];
    }),
    ...categories.flatMap((category) => {
      const inCategory = products.filter((product) => product.category === category.slug);
      if (inCategory.length === 0) return [];
      return [
        {
          url: absoluteUrl(`/joyas/categoria/${category.slug}`),
          lastModified: modified(inCategory),
          changeFrequency: "weekly" as const,
          priority: 0.8,
        },
      ];
    }),
    ...products.map((product) => ({
      url: absoluteUrl(productHref(product)),
      lastModified: modified([product]),
      changeFrequency: "weekly" as const,
      priority: 0.7,
      images: [...new Set(product.images.map((image) => absoluteUrl(image.src)))],
    })),
  ];
}
