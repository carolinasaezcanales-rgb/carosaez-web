"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/system/error-state";

/** Límite de error de la tienda: la cabecera y el pie siguen visibles; `retry` vuelve a pedir el segmento. */
export default function StoreError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <ErrorState error={error} retry={retry} />;
}
