import { create } from "zustand";
import type { HelpPrefill, HelpTab } from "@/lib/support";

type UIState = {
  cartOpen: boolean;
  searchOpen: boolean;
  menuOpen: boolean;
  setCartOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  setMenuOpen: (open: boolean) => void;
  openCart: () => void;
  openSearch: () => void;
  /** Centro de ayuda (panel lateral): pestaña activa y mensaje prellenado al pasar de Luma a una persona. */
  helpOpen: boolean;
  helpTab: HelpTab;
  helpPrefill: HelpPrefill | null;
  setHelpOpen: (open: boolean) => void;
  openHelp: (tab?: HelpTab, prefill?: HelpPrefill | null) => void;
  setHelpTab: (tab: HelpTab) => void;
};

/** Estado de overlays globales: bolsa, búsqueda y menú móvil. */
export const useUI = create<UIState>()((set) => ({
  cartOpen: false,
  searchOpen: false,
  menuOpen: false,
  setCartOpen: (cartOpen) => set({ cartOpen, searchOpen: false, menuOpen: false }),
  setSearchOpen: (searchOpen) => set({ searchOpen, cartOpen: false, menuOpen: false }),
  setMenuOpen: (menuOpen) => set({ menuOpen, cartOpen: false, searchOpen: false }),
  openCart: () => set({ cartOpen: true, searchOpen: false, menuOpen: false }),
  openSearch: () => set({ searchOpen: true, cartOpen: false, menuOpen: false }),
  helpOpen: false,
  helpTab: "luma",
  helpPrefill: null,
  setHelpOpen: (helpOpen) => set(helpOpen ? { helpOpen, cartOpen: false, searchOpen: false, menuOpen: false } : { helpOpen }),
  openHelp: (tab, prefill) =>
    set((state) => ({ helpOpen: true, helpTab: tab ?? state.helpTab, helpPrefill: prefill === undefined ? state.helpPrefill : prefill, cartOpen: false, searchOpen: false, menuOpen: false })),
  setHelpTab: (helpTab) => set({ helpTab }),
}));
