"use client";

import { ReactLenis, useLenis } from "lenis/react";
import { useEffect, useState, type ReactNode } from "react";
import { useUI } from "@/stores/ui";

/** Scroll suave con Lenis; se detiene cuando hay un overlay abierto. */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setEnabled(!query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return (
    <>
      {enabled && (
        <ReactLenis root options={{ lerp: 0.11, smoothWheel: true, anchors: true }}>
          <LenisOverlayLock />
        </ReactLenis>
      )}
      {children}
    </>
  );
}

function LenisOverlayLock() {
  const lenis = useLenis();
  const overlayOpen = useUI((state) => state.cartOpen || state.searchOpen || state.menuOpen);

  useEffect(() => {
    if (!lenis) return;
    if (overlayOpen) lenis.stop();
    else lenis.start();
  }, [lenis, overlayOpen]);

  return null;
}
