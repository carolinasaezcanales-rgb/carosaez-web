"use client";

import { MotionConfig } from "motion/react";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "sonner";
import { SmoothScroll } from "@/components/smooth-scroll";
import { useCartSync } from "@/hooks/use-cart-sync";
import { useCart } from "@/stores/cart";
import { useCustomer } from "@/stores/customer";
import { useRecentlyViewed } from "@/stores/recently-viewed";
import { useWishlist } from "@/stores/wishlist";

export function Providers({ children }: { children: ReactNode }) {
  useCartSync();
  useEffect(() => {
    useCart.persist.rehydrate();
    useWishlist.persist.rehydrate();
    useRecentlyViewed.persist.rehydrate();
    void useCustomer.getState().load();
  }, []);

  return (
    <NuqsAdapter>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
        <SmoothScroll>{children}</SmoothScroll>
        <Toaster
          position="bottom-center"
          offset={24}
          toastOptions={{
            unstyled: true,
            classNames: {
              toast:
                "flex w-[min(92vw,380px)] items-center gap-3 rounded-[3px] border border-line bg-ivory/95 px-5 py-4 text-[0.8125rem] text-ink shadow-[0_20px_60px_-25px_rgba(59,50,42,0.35)] backdrop-blur",
              title: "font-medium",
              description: "text-taupe",
              actionButton: "eyebrow ml-auto text-bronze",
            },
          }}
        />
      </MotionConfig>
    </NuqsAdapter>
  );
}
