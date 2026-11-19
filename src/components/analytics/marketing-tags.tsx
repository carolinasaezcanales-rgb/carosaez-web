"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { CONSENT_KEY, tracking, trackingEnabled, type Consent } from "@/lib/tracking";

const ease = [0.22, 1, 0.36, 1] as const;
const CHANGE = "cs-consent-change";
/** Páginas internas que nunca se miden con terceros. */
const SKIP = ["/admin", "/vendedoras/panel", "/api"];

type Win = Window & { gtag?: (...args: unknown[]) => void; fbq?: (...args: unknown[]) => void };

function readConsent(): Consent {
  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === "all" || value === "essential" ? value : null;
  } catch {
    return null;
  }
}
const doNotTrack = () => typeof navigator !== "undefined" && (navigator.doNotTrack === "1" || (window as { doNotTrack?: string }).doNotTrack === "1");

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener("storage", onChange);
  };
}
/** "pending" mientras no haya decisión (y en el servidor, para no cambiar el HTML inicial). */
const getSnapshot = (): Consent | "pending" | "dnt" => (doNotTrack() ? "dnt" : (readConsent() ?? "pending"));

function decide(value: Exclude<Consent, null>) {
  try {
    window.localStorage.setItem(CONSENT_KEY, value);
  } catch {
    /* sin almacenamiento: se decide para esta visita */
  }
  window.dispatchEvent(new Event(CHANGE));
}

/**
 * GA4 con Consent Mode v2: la etiqueta carga siempre (así Google la detecta) pero parte SIN cookies ni identificadores
 * (solo pings anónimos). Pasa a "granted" únicamente si la persona aceptó (ahora o en una visita anterior).
 */
const gaInit = (id: string, key: string) =>
  `window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};var ok=false;try{ok=localStorage.getItem('${key}')==='all'}catch(e){}var v=ok?'granted':'denied';gtag('consent','default',{ad_storage:v,analytics_storage:v,ad_user_data:v,ad_personalization:v});gtag('js',new Date());gtag('config','${id}',{send_page_view:false});gtag('event','page_view',{page_path:location.pathname,page_location:location.href});`;
const pixelInit = (id: string) => `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${id}');fbq('track','PageView');`;

/**
 * GA4 (Consent Mode: carga siempre, con cookies solo si se acepta) y Meta Pixel (solo con consentimiento). Manda las
 * vistas de página al navegar y muestra el aviso de cookies. Con «No rastrear» no carga nada. Sin IDs no renderiza nada.
 */
export function MarketingTags() {
  const pathname = usePathname();
  const consent = useSyncExternalStore(subscribe, getSnapshot, () => "pending" as const);
  const skipped = SKIP.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const gaOn = Boolean(tracking.gaId) && !skipped && consent !== "dnt";
  const pixelOn = Boolean(tracking.pixelId) && !skipped && consent === "all";
  const active = gaOn || pixelOn;
  const last = useRef<string | null>(null);

  // Aceptar (o haber aceptado antes) concede el uso de cookies a GA4.
  useEffect(() => {
    if (!gaOn || consent !== "all") return;
    (window as Win).gtag?.("consent", "update", { ad_storage: "granted", analytics_storage: "granted", ad_user_data: "granted", ad_personalization: "granted" });
  }, [gaOn, consent]);

  // El script de inicio ya envía la vista de la página donde se aceptó; aquí van las siguientes navegaciones.
  useEffect(() => {
    if (!active) {
      last.current = null;
      return;
    }
    if (last.current === null) {
      last.current = pathname;
      return;
    }
    if (last.current === pathname) return;
    last.current = pathname;
    const w = window as Win;
    w.gtag?.("event", "page_view", { page_path: pathname, page_location: window.location.href });
    w.fbq?.("track", "PageView");
  }, [active, pathname]);

  if (!trackingEnabled || skipped) return null;
  return (
    <>
      {gaOn && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${tracking.gaId}`} strategy="afterInteractive" />
          <Script id="ga4-init" strategy="afterInteractive">{gaInit(tracking.gaId, CONSENT_KEY)}</Script>
        </>
      )}
      {pixelOn && <Script id="meta-pixel-init" strategy="afterInteractive">{pixelInit(tracking.pixelId)}</Script>}
      <AnimatePresence>
        {consent === "pending" && (
          <motion.aside
            role="dialog"
            aria-label="Cookies de medición"
            data-consent-banner
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.6, delay: 1.2, ease }}
            className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ivory/95 text-ink shadow-[0_-12px_40px_-24px_rgba(59,50,42,0.35)] backdrop-blur"
          >
            <div className="container-luxe flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:py-3.5">
              <p className="text-[0.6875rem] leading-snug text-taupe sm:text-[0.8125rem] sm:leading-relaxed">
                Usamos cookies para medir qué joyas te gustan y mostrarte novedades que te sirvan. Tú decides.{" "}
                <Link href="/privacidad#medicion-de-visitas" className="underline underline-offset-2 hover:text-ink">Más información</Link>
              </p>
              <div className="flex shrink-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => decide("all")}
                  className="eyebrow rounded-[2px] bg-ink px-5 py-2.5 text-[0.625rem] text-cream transition-colors hover:bg-bronze sm:py-3"
                >
                  Aceptar
                </button>
                <button type="button" onClick={() => decide("essential")} className="eyebrow px-2 py-2.5 text-[0.625rem] text-taupe transition-colors hover:text-ink sm:py-3">
                  Solo esenciales
                </button>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
