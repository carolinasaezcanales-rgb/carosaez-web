/**
 * Capa de datos del servidor (Server Components, generateMetadata, generateStaticParams).
 *
 * Los productos salen de DynamoDB (`@/server/repos/products`) y, si la tabla está vacía o falla,
 * del catálogo estático de respaldo — la tienda nunca queda vacía. Cada consulta usa "use cache"
 * con etiquetas: tras mutar el catálogo basta `revalidateTag("products")` / `product:<slug>`.
 * Solo muestra productos `active`. Nunca importar desde componentes cliente.
 */
import { cacheLife, cacheTag } from "next/cache";
import * as catalog from "@/lib/catalog";
import { toProducts } from "@/lib/catalog-adapter";
import { applyCategoryOverrides, applyCollectionOverrides } from "@/lib/collection-overrides";
import { serverEnv } from "@/server/env";
import { getCollectionOverrides } from "@/server/repos/collections";
import { listProducts, listProductsWithSource } from "@/server/repos/products";
import { getSettings } from "@/server/repos/settings";
import type { StoreSettings } from "@/server/types";

// Perfiles de caché. `stale` y `expire` ≥ 5 min para que el prerender los incluya en el shell de la app
// (menos que eso los vuelve "agujeros dinámicos" y exigiría Suspense en el layout raíz).
const LIVE = { stale: 300, revalidate: 300, expire: 86400 };
/** Si DynamoDB falló y se sirvió la semilla estática, se vuelve a intentar pronto (1 min). */
const FALLBACK = { stale: 300, revalidate: 60, expire: 600 };

/** Productos activos como vista de tienda (con imágenes resueltas). */
export async function getProducts(): Promise<catalog.Product[]> {
  "use cache";
  cacheTag("products");
  // Vista previa local (PREVIEW_DRAFTS=1 en .env.local): muestra también los borradores. Nunca en producción.
  const preview = !serverEnv.isProduction && process.env.PREVIEW_DRAFTS === "1";
  const listed = await listProductsWithSource({ status: preview ? "all" : "active" });
  const items = preview ? listed.items.filter((p) => p.status !== "archived") : listed.items;
  const source = listed.source;
  // Datos reales: se refrescan solos cada 5 min (y al instante con revalidateTag). Respaldo: reintento rápido.
  cacheLife(source === "static" ? FALLBACK : LIVE);
  return toProducts(items, serverEnv.media.baseUrl);
}

export async function getProduct(slug: string) {
  "use cache";
  cacheLife(LIVE);
  cacheTag("products", `product:${slug}`);
  return catalog.getProductBySlug(await getProducts(), slug) ?? null;
}

export async function getRelatedProducts(slug: string, limit = 4) {
  "use cache";
  cacheLife(LIVE);
  cacheTag("products");
  return catalog.relatedProducts(await getProducts(), slug, limit);
}

export async function getFeaturedProducts() {
  "use cache";
  cacheLife(LIVE);
  cacheTag("products");
  return catalog.featuredProducts(await getProducts());
}

export async function getBestsellers(limit = 8) {
  "use cache";
  cacheLife(LIVE);
  cacheTag("products");
  return catalog.bestsellers(await getProducts()).slice(0, limit);
}

export async function getNewArrivals(limit = 8) {
  "use cache";
  cacheLife(LIVE);
  cacheTag("products");
  return catalog.newArrivals(await getProducts()).slice(0, limit);
}

export async function getCategories() {
  "use cache";
  cacheLife("weeks");
  cacheTag("catalog");
  return applyCategoryOverrides(catalog.categories, await getCollectionOverrides(), serverEnv.media.baseUrl);
}

export async function getCollections() {
  "use cache";
  cacheLife("weeks");
  cacheTag("catalog");
  return applyCollectionOverrides(catalog.collections, await getCollectionOverrides(), serverEnv.media.baseUrl);
}

export async function getCollectionWithProducts(slug: string) {
  "use cache";
  cacheLife(LIVE);
  cacheTag("catalog", "products", `collection:${slug}`);
  const base = catalog.getCollection(slug);
  if (!base) return null;
  const [collection] = applyCollectionOverrides([base], await getCollectionOverrides(), serverEnv.media.baseUrl);
  return { collection, products: catalog.productsByCollection(await getProducts(), collection.slug) };
}

/** Ajustes públicos de la tienda (umbral de envío gratis, stock bajo, anuncio…). */
export async function getStoreSettings(): Promise<StoreSettings> {
  "use cache";
  cacheLife(LIVE);
  cacheTag("settings");
  return getSettings();
}

/** Datos mínimos que necesita el `CatalogProvider` del cliente. */
export type CatalogSnapshot = {
  products: catalog.Product[];
  lowStockThreshold: number;
  freeShippingThreshold: number;
  /** Texto del anuncio superior (Ajustes del admin); vacío = mensajes por defecto. */
  announcement?: string;
};

export async function getCatalogSnapshot(): Promise<CatalogSnapshot> {
  // Load the storefront snapshot after a request arrives. A private Kilby database
  // is unavailable while building the image.
  const [stored, settings] = await Promise.all([
    listProducts({ status: !serverEnv.isProduction && process.env.PREVIEW_DRAFTS === "1" ? "all" : "active" }),
    getSettings(),
  ]);
  const products = toProducts(stored.filter(p => p.status !== "archived"), serverEnv.media.baseUrl);
  return {
    products,
    lowStockThreshold: settings.lowStockThreshold,
    freeShippingThreshold: settings.freeShippingThreshold,
    announcement: settings.announcement,
  };
}

/**
 * Catálogo REAL para cotizar y validar pedidos en el servidor (precios, stock y pesos vigentes en
 * DynamoDB). Sin caché a propósito: úsalo desde Server Actions / Route Handlers, nunca desde el cliente.
 */
export async function getPricingCatalog() {
  const [stored, settings] = await Promise.all([listProducts({ status: "active" }), getSettings()]);
  const products = toProducts(stored, serverEnv.media.baseUrl);
  const bySlug = new Map(products.map((product) => [product.slug, product]));
  return {
    products,
    settings,
    /** Producto activo por slug (undefined si no existe, está oculto o archivado). */
    find: (slug: string) => bySlug.get(slug),
  };
}

export type PricingCatalog = Awaited<ReturnType<typeof getPricingCatalog>>;
