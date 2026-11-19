"use client";

import { useEffect, useState } from "react";
import { useCart, type CartLine } from "@/stores/cart";

type RemovedLine = { slug: string; option?: string; quantity: number; name: string };

/** Elimina líneas de la bolsa con opción de deshacer durante unos segundos. */
export function useLineRemoval(timeout = 6000) {
  const remove = useCart((state) => state.remove);
  const add = useCart((state) => state.add);
  const [removed, setRemoved] = useState<RemovedLine | null>(null);

  useEffect(() => {
    if (!removed) return;
    const timer = window.setTimeout(() => setRemoved(null), timeout);
    return () => window.clearTimeout(timer);
  }, [removed, timeout]);

  return {
    removed,
    removeLine: (line: CartLine) => {
      remove(line.id);
      setRemoved({ slug: line.slug, option: line.option, quantity: line.quantity, name: line.product.name });
    },
    undo: () => {
      if (!removed) return;
      add(removed.slug, removed.option, removed.quantity);
      setRemoved(null);
    },
    dismiss: () => setRemoved(null),
  };
}
