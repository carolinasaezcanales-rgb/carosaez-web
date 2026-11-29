"use client";

/**
 * Catálogo para componentes de cliente (bolsa, búsqueda ⌘K, favoritos, vistos recientemente,
 * resumen del checkout…). Lo alimenta el layout desde el servidor con los productos activos reales
 * (DynamoDB, o la semilla de respaldo), de modo que un producto creado o editado en el admin aparece
 * tras `revalidateTag`. Sin proveedor (rutas del admin) la lista queda vacía.
 */
import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { PublicCampaign } from "@/lib/campaign";
import type { Product } from "@/lib/catalog";
import type { CatalogSnapshot } from "@/lib/data";

type CatalogValue = {
  products: readonly Product[];
  bySlug: ReadonlyMap<string, Product>;
  lowStockThreshold: number;
  freeShippingThreshold: number;
  announcement?: string;
  /** Campaña de precios vigente (Black Friday…), o `null`. */
  campaign: PublicCampaign | null;
};

const EMPTY: CatalogValue = { products: [], bySlug: new Map(), lowStockThreshold: 3, freeShippingThreshold: 40000, campaign: null };

const CatalogContext = createContext<CatalogValue>(EMPTY);

export function CatalogProvider({ snapshot, children }: { snapshot: CatalogSnapshot; children: ReactNode }) {
  const value = useMemo<CatalogValue>(
    () => ({
      products: snapshot.products,
      bySlug: new Map(snapshot.products.map((product) => [product.slug, product])),
      lowStockThreshold: snapshot.lowStockThreshold,
      freeShippingThreshold: snapshot.freeShippingThreshold,
      announcement: snapshot.announcement,
      campaign: snapshot.campaign,
    }),
    [snapshot],
  );
  return <CatalogContext value={value}>{children}</CatalogContext>;
}

export function useCatalog() {
  return useContext(CatalogContext);
}

/** Producto activo por slug (undefined si no existe o está oculto). */
export function useProduct(slug: string | undefined) {
  const { bySlug } = useCatalog();
  return slug ? bySlug.get(slug) : undefined;
}
