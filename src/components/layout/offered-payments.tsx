"use client";

import { useOfferedPayments } from "@/components/catalog-provider";

const list = new Intl.ListFormat("es", { style: "long", type: "conjunction" });

/**
 * Nombres de los medios de pago que el servidor ofrece hoy («Mercado Pago», «Webpay Plus y Mercado Pago»), precedidos
 * por `prefix`. Sin medios ofrecidos muestra `fallback`. Lee del `CatalogProvider`: el pie no afirma una pasarela que
 * el checkout no ofrece.
 */
export function OfferedPaymentNames({ prefix = "", fallback = "" }: { prefix?: string; fallback?: string }) {
  const offered = useOfferedPayments();
  if (offered.length === 0) return <>{fallback}</>;
  return (
    <>
      {prefix}
      {list.format(offered.map((method) => method.name))}
    </>
  );
}
