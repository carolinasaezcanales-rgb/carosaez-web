"use client";

import { useEffect } from "react";
import { useCatalog } from "@/components/catalog-provider";
import { merchantId, track, type TrackEvent, type TrackItem } from "@/lib/tracking";

/**
 * Dispara un evento de comercio al montar. Con `onceKey` no se repite en este navegador (compras: recargar la
 * confirmación no cuenta dos veces). Tarda un instante para que GA4/Meta ya estén cargados si hubo consentimiento.
 */
export function TrackOnMount({ event, items, orderNumber, value, onceKey }: { event: TrackEvent; items: TrackItem[]; orderNumber?: string; value?: number; onceKey?: string }) {
  const { bySlug } = useCatalog();
  const signature = JSON.stringify(items);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (onceKey) {
        try {
          if (window.localStorage.getItem(onceKey)) return;
          window.localStorage.setItem(onceKey, "1");
        } catch {
          /* sin almacenamiento: se envía igual */
        }
      }
      const resolved = (JSON.parse(signature) as TrackItem[]).map((item) => {
        const product = bySlug.get(item.slug);
        return product ? { ...item, id: merchantId(product) } : item;
      });
      track(event, resolved, { orderNumber, value });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [event, signature, orderNumber, value, onceKey, bySlug]);
  return null;
}
