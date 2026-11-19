import { create } from "zustand";

/**
 * Estimación de envío vigente (no persistida): la escribe `ShippingEstimator` y la leen la barra de envío gratis
 * y el resumen de la bolsa. `key` identifica el carrito + destino para ignorar estimaciones desfasadas.
 */
export type ShippingEstimate = {
  key: string;
  /** Precio de la opción a domicilio más económica (0 = gratis). */
  price: number;
  free: boolean;
  destination: string;
};

type ShippingEstimateState = {
  /** Umbral de envío gratis vigente en el servidor (ajustes de la tienda). */
  threshold: number | null;
  estimate: ShippingEstimate | null;
  setThreshold: (threshold: number | null) => void;
  setEstimate: (estimate: ShippingEstimate | null) => void;
};

export const useShippingEstimate = create<ShippingEstimateState>((set) => ({
  threshold: null,
  estimate: null,
  setThreshold: (threshold) => set((s) => (s.threshold === threshold ? s : { threshold })),
  setEstimate: (estimate) => set({ estimate }),
}));
