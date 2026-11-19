import type { ReactNode } from "react";
import { CatalogProvider } from "@/components/catalog-provider";
import { getCatalogSnapshot } from "@/lib/data";

/** Server Component: lee el catálogo (cacheado, etiqueta `products`) y lo entrega a los componentes de cliente. */
export async function CatalogBoundary({ children }: { children: ReactNode }) {
  const snapshot = await getCatalogSnapshot();
  return <CatalogProvider snapshot={snapshot}>{children}</CatalogProvider>;
}
