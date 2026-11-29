import { connection } from "next/server";
import type { ReactNode } from "react";
import { CatalogProvider } from "@/components/catalog-provider";
import { getCatalogSnapshot } from "@/lib/data";
import { offeredPaymentIds } from "@/server/payments/offered";

/**
 * Server Component: lee el catálogo (cacheado, etiqueta `products`) y lo entrega a los componentes de cliente,
 * junto con los medios de pago que el servidor ofrece.
 *
 * Los medios de pago salen del entorno del servidor (credenciales presentes o no) y se leen aquí, en cada visita y
 * después de `connection()`, FUERA de `getCatalogSnapshot`: esa función es "use cache" y su resultado se comparte
 * entre visitas, así que una decisión de entorno no debe quedar guardada dentro de una entrada de caché.
 */
export async function CatalogBoundary({ children }: { children: ReactNode }) {
  await connection();
  const snapshot = await getCatalogSnapshot();
  return (
    <CatalogProvider snapshot={snapshot} paymentMethods={offeredPaymentIds()}>
      {children}
    </CatalogProvider>
  );
}
