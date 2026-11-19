import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type WishlistState = {
  slugs: string[];
  toggle: (slug: string) => boolean;
  remove: (slug: string) => void;
};

export const useWishlist = create<WishlistState>()(
  persist(
    (set, get) => ({
      slugs: [],
      toggle: (slug) => {
        const saved = get().slugs.includes(slug);
        set({ slugs: saved ? get().slugs.filter((s) => s !== slug) : [slug, ...get().slugs] });
        return !saved;
      },
      remove: (slug) => set({ slugs: get().slugs.filter((s) => s !== slug) }),
    }),
    {
      name: "cs-wishlist",
      version: 1,
      storage: createJSONStorage(() => window.localStorage),
      skipHydration: true,
    },
  ),
);
