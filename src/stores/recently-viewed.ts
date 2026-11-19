import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

const LIMIT = 8;

type RecentlyViewedState = {
  slugs: string[];
  push: (slug: string) => void;
};

export const useRecentlyViewed = create<RecentlyViewedState>()(
  persist(
    (set, get) => ({
      slugs: [],
      push: (slug) => set({ slugs: [slug, ...get().slugs.filter((s) => s !== slug)].slice(0, LIMIT) }),
    }),
    {
      name: "cs-recently-viewed",
      version: 1,
      storage: createJSONStorage(() => window.localStorage),
      skipHydration: true,
    },
  ),
);
