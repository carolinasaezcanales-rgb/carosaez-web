import { useSyncExternalStore } from "react";

type PersistedStore = {
  persist: {
    hasHydrated: () => boolean;
    onFinishHydration: (listener: () => void) => () => void;
  };
};

/**
 * `true` cuando un store persistido (carrito, favoritos…) ya leyó localStorage.
 * Úsalo para no mostrar estados vacíos falsos antes de la rehidratación.
 */
export function usePersistHydrated(store: PersistedStore) {
  return useSyncExternalStore(
    (listener) => store.persist.onFinishHydration(listener),
    () => store.persist.hasHydrated(),
    () => false,
  );
}
