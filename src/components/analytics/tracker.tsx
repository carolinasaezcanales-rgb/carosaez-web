"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { trackingEnabled } from "@/lib/tracking";

/** Rutas que no se miden (el servidor también las descarta). */
const IGNORED = ["/admin", "/api", "/vendedoras/panel", "/cuenta", "/checkout"];
const isIgnored = (p: string) => IGNORED.some((x) => p === x || p.startsWith(`${x}/`));

const safe = <T,>(fn: () => T): T | undefined => {
  try {
    return fn();
  } catch {
    return undefined;
  }
};

/**
 * Medición propia de visitas: un beacon por navegación (`/api/v`), sin datos personales.
 * No envía si el navegador pide "No rastrear". No renderiza nada (salvo un aviso de una sola vez).
 * Lee la URL con `window.location` dentro de un efecto, así no obliga a ningún <Suspense> ni afecta el prerender.
 */
export function Tracker() {
  const pathname = usePathname();
  const router = useRouter();
  const last = useRef("");

  useEffect(() => {
    if (!pathname || isIgnored(pathname)) return;
    if (navigator.doNotTrack === "1" || (window as { doNotTrack?: string }).doNotTrack === "1") return;
    // Evita el doble disparo del modo estricto de desarrollo.
    if (last.current === pathname) return;
    last.current = pathname;

    const params = new URLSearchParams(window.location.search);
    const first = safe(() => sessionStorage.getItem("cs_seen") !== "1") ?? true;
    safe(() => sessionStorage.setItem("cs_seen", "1"));

    const payload = JSON.stringify({
      path: pathname,
      referrer: first && document.referrer ? document.referrer : undefined,
      utm_source: params.get("utm_source") ?? undefined,
      utm_medium: params.get("utm_medium") ?? undefined,
      utm_campaign: params.get("utm_campaign") ?? undefined,
      lang: navigator.language,
      screen: `${window.screen.width}x${window.screen.height}`,
    });

    const sent = safe(() => navigator.sendBeacon("/api/v", new Blob([payload], { type: "text/plain;charset=UTF-8" })));
    if (!sent) {
      void fetch("/api/v", { method: "POST", body: payload, keepalive: true, credentials: "same-origin", headers: { "Content-Type": "text/plain;charset=UTF-8" } }).catch(() => {});
    }

    // Aviso mínimo, una sola vez por navegador (con medición de terceros el aviso es el de cookies de MarketingTags).
    if (trackingEnabled) return;
    if (safe(() => localStorage.getItem("cs_notice") === "1")) return;
    const t = setTimeout(() => {
      safe(() => localStorage.setItem("cs_notice", "1"));
      toast("Medimos las visitas con cookies propias, sin datos personales.", {
        duration: 9000,
        action: { label: "Saber más", onClick: () => router.push("/privacidad#medicion-de-visitas") },
      });
    }, 2500);
    return () => clearTimeout(t);
  }, [pathname, router]);

  return null;
}
