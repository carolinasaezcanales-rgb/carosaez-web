import { useEffect } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { PaymentMethodId, ShippingMethodId } from "@/components/checkout/pricing";
import type { CollectCourier, CollectMode } from "@/lib/shipping-collect";
import { usePersistHydrated } from "@/hooks/use-persist-hydrated";
import type { CarrierRate } from "@/server/types";

/** Borrador del formulario de checkout (sobrevive a recargas dentro de la pestaña). */
export type CheckoutDraft = {
  email: string;
  phone: string;
  newsletter: boolean;
  firstName: string;
  lastName: string;
  rut: string;
  region: string;
  comuna: string;
  address: string;
  apartment: string;
  notes: string;
  /** Método fijo de respaldo ("" = ninguno). Solo se usa si falla la cotización en línea. */
  shipping: ShippingMethodId | "";
  /** Tarifa de transportista elegida (firmada por el servidor). Tiene prioridad sobre `shipping`. */
  shippingRate: CarrierRate | null;
  /** `pagado`: se cobra en la tienda (tarifa de arriba). `por_pagar`: lo paga al recibir, al courier. */
  shippingPayment: "pagado" | "por_pagar";
  /** Solo por pagar: a domicilio o retiro en sucursal, courier y sucursal escrita por la clienta. */
  collectMode: CollectMode | "";
  collectCourier: CollectCourier | "";
  collectBranch: string;
  /** Sucursal elegida en el listado o el mapa (`chilexpress:<código>`, `osm:…`, «manual») y su ubicación. */
  collectBranchId: string;
  collectBranchLat: number | null;
  collectBranchLng: number | null;
  payment: PaymentMethodId;
  discountCode: string;
  /** Datos del código validado por el servidor (los códigos creados en el admin no están en el cliente). */
  discountInfo: { code: string; kind: "percent" | "fixed"; value: number; label: string } | null;
  /**
   * Resultado de revisar la dirección en el mapa del transportista, atado a la dirección exacta (`key`): si la
   * clienta cambia región, comuna o calle, deja de valer. `verified` trae el comprobante firmado por el servidor;
   * `confirmed` = no se encontró y la clienta dijo que está bien; `unchecked` = no se pudo revisar.
   */
  addressCheck: { key: string; status: "verified" | "confirmed" | "unchecked"; token?: string } | null;
};

export const emptyDraft: CheckoutDraft = {
  email: "",
  phone: "",
  newsletter: false,
  firstName: "",
  lastName: "",
  rut: "",
  region: "",
  comuna: "",
  address: "",
  apartment: "",
  notes: "",
  shipping: "",
  shippingRate: null,
  shippingPayment: "pagado",
  collectMode: "",
  collectCourier: "",
  collectBranch: "",
  collectBranchId: "",
  collectBranchLat: null,
  collectBranchLng: null,
  payment: "webpay",
  discountCode: "",
  discountInfo: null,
  addressCheck: null,
};

type CheckoutState = {
  draft: CheckoutDraft;
  /** Número del último pedido creado en esta sesión (el detalle se lee del servidor). */
  lastOrderNumber: string | null;
  updateDraft: (patch: Partial<CheckoutDraft>) => void;
  setLastOrder: (orderNumber: string) => void;
  clearOrder: () => void;
};

type PersistedCheckout = Pick<CheckoutState, "draft" | "lastOrderNumber">;

export const useCheckout = create<CheckoutState>()(
  persist(
    (set) => ({
      draft: emptyDraft,
      lastOrderNumber: null,
      updateDraft: (patch) => set((state) => ({ draft: { ...state.draft, ...patch } })),
      // Conserva los datos de contacto y entrega para una próxima compra en la sesión.
      setLastOrder: (lastOrderNumber) => set({ lastOrderNumber }),
      clearOrder: () => set((state) => ({ lastOrderNumber: null, draft: { ...state.draft, discountCode: "", discountInfo: null, notes: "" } })),
    }),
    {
      name: "cs-checkout",
      version: 1,
      storage: createJSONStorage(() => window.sessionStorage),
      skipHydration: true,
      partialize: (state): PersistedCheckout => ({ draft: state.draft, lastOrderNumber: state.lastOrderNumber }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<PersistedCheckout>;
        return {
          ...current,
          lastOrderNumber: typeof saved.lastOrderNumber === "string" ? saved.lastOrderNumber : null,
          draft: { ...current.draft, ...saved.draft },
        };
      },
    },
  ),
);

/**
 * Rehidrata el store de checkout desde sessionStorage al montar y devuelve
 * `true` cuando ya está listo (evita parpadeos de formulario vacío o "sin pedido").
 */
export function useCheckoutHydrated() {
  useEffect(() => {
    if (!useCheckout.persist.hasHydrated()) void useCheckout.persist.rehydrate();
  }, []);
  return usePersistHydrated(useCheckout);
}
