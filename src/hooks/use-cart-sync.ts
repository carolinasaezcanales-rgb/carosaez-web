"use client";

import { useEffect, useRef } from "react";
import { useCart } from "@/stores/cart";
import { useCustomer } from "@/stores/customer";
import { usePersistHydrated } from "@/hooks/use-persist-hydrated";

const DEBOUNCE_MS = 4000;

/**
 * Manda la bolsa al servidor (con debounce de 4 s) cuando cambia, y una vez al montar si hay sesión y bolsa, para que se
 * pueda recordar una bolsa abandonada. Solo con sesión iniciada; sin ella no se envía nada. Un envío por cambio, sin
 * reintentos en bucle: si falla se intenta de nuevo recién en el siguiente cambio de la bolsa.
 */
export function useCartSync() {
  const hydrated = usePersistHydrated(useCart);
  const items = useCart((state) => state.items);
  const status = useCustomer((state) => state.status);
  const lastSent = useRef<string | null>(null);

  useEffect(() => {
    if (!hydrated || status !== "auth") return;
    const payload = items.map(({ slug, option, quantity }) => ({ slug, ...(option ? { option } : {}), quantity }));
    const key = JSON.stringify(payload);
    if (key === lastSent.current) return;
    // Al montar con la bolsa vacía no hay nada que avisar (no se borra lo guardado por un efecto de arranque).
    if (lastSent.current === null && payload.length === 0) {
      lastSent.current = key;
      return;
    }
    const timer = window.setTimeout(() => {
      lastSent.current = key;
      fetch("/api/carrito/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        keepalive: true,
        body: JSON.stringify({ items: payload.slice(0, 40) }),
      }).catch(() => undefined);
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [hydrated, status, items]);
}
