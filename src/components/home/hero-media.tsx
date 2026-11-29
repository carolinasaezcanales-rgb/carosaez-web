"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { getImageProps, type StaticImageData } from "next/image";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { preload } from "react-dom";
import { Seal } from "@/components/brand/logo";
import { HeroHotspot, type HotspotProduct } from "@/components/home/hero-hotspot";
import { HeroProductCard } from "@/components/home/hero-product-card";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;
const DESKTOP = "(min-width: 1024px)";
const MOBILE = "(max-width: 1023.98px)";
/** Pantallas angostas: el clip liviano de 540 px. */
const MOBILE_VIDEO = "(max-width: 767.98px)";

export type HeroShot = {
  image: StaticImageData;
  /** Encuadre (object-position) en fracciones 0–1. */
  focus: { x: number; y: number };
  /** Dónde está la joya dentro de la foto original, en fracciones 0–1. */
  spot: { x: number; y: number };
};

// Ola suave del brand board: borde izquierdo en escritorio, borde inferior en móvil.
const desktopEdge = "M0 100C7 86 12 72 8 56C4 40 2 22 14 0";
const mobileEdge = "M100 93C84 100 66 100 50 95C34 90 16 89 0 95";

function svgMask(path: string) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><path d='${path}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const masks = {
  "--mask-d": svgMask(`M14 0H100V100H0C7 86 12 72 8 56C4 40 2 22 14 0Z`),
  "--mask-m": svgMask(`M0 0H100V93C84 100 66 100 50 95C34 90 16 89 0 95Z`),
} as CSSProperties;

/**
 * Posiciona un punto de la foto original sobre un contenedor con `object-fit: cover`,
 * con unidades de contenedor: el punto queda sobre la joya en cualquier proporción.
 */
function coverPoint({ image, focus, spot }: HeroShot): CSSProperties {
  const ratio = (image.width / image.height).toFixed(4);
  const renderedWidth = `max(100cqw, 100cqh * ${ratio})`;
  const renderedHeight = `max(100cqh, 100cqw / ${ratio})`;
  return {
    left: `calc((100cqw - ${renderedWidth}) * ${focus.x} + ${renderedWidth} * ${spot.x})`,
    top: `calc((100cqh - ${renderedHeight}) * ${focus.y} + ${renderedHeight} * ${spot.y})`,
  };
}

const position = ({ focus }: HeroShot) => `${focus.x * 100}% ${focus.y * 100}%`;

/** Capa del tamaño de la foto con parallax (más alta que el marco para no dejar huecos). */
const layer = "absolute inset-x-0 -top-[14%] h-[128%]";

/** Una escena de la portada: foto fija, joya y (opcional) el video de 10 s que parte de esa misma foto. */
export type HeroScene = {
  id: string;
  alt: string;
  desktop: HeroShot;
  mobile: HeroShot;
  product: HotspotProduct;
  /** URLs absolutas (CloudFront). Sin video, la escena es solo la foto. */
  video?: { mp4: string; webm: string; mobile: string };
};

/** El video solo se pide cuando la página ya cargó y la persona puede verlo bien (sin "reducir movimiento", sin ahorro de datos, sin 2G/3G). */
function useVideoAllowed(desktopOnly: boolean) {
  const reduce = useReducedMotion();
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (reduce !== false) return;
    // Escenas solo para escritorio: en pantallas angostas el bloque está oculto, así que el video no se pide.
    if (desktopOnly && !window.matchMedia(DESKTOP).matches) return;
    const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
    if (nav.connection?.saveData || /(^|-)(2g|3g)$/.test(nav.connection?.effectiveType ?? "")) return;
    if (document.readyState === "complete") {
      const timer = window.setTimeout(() => setOk(true), 400);
      return () => window.clearTimeout(timer);
    }
    const onLoad = () => window.setTimeout(() => setOk(true), 400);
    window.addEventListener("load", onLoad, { once: true });
    return () => window.removeEventListener("load", onLoad);
  }, [reduce, desktopOnly]);
  return ok;
}

/** GIF transparente de 1 px: lo que "carga" un teléfono cuando las escenas son solo para escritorio. */
const EMPTY_PIXEL = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

const ROTATE_MS = 8000;

export function HeroMedia({
  scenes,
  className,
  desktopOnly = false,
}: {
  scenes: HeroScene[];
  className?: string;
  /**
   * El bloque solo se muestra desde 1024 px (quien lo usa lo oculta con `max-lg:hidden`). Con esto, además,
   * un teléfono no descarga ni la foto ni el video que no va a ver.
   */
  desktopOnly?: boolean;
}) {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 1000], reduce ? ["0%", "0%"] : ["0%", "8%"]);
  const allowVideo = useVideoAllowed(desktopOnly);
  const [active, setActive] = useState(0);
  const [ready, setReady] = useState<boolean[]>(() => scenes.map(() => false));
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  const many = scenes.length > 1;

  const next = useCallback(() => setActive((index) => (index + 1) % scenes.length), [scenes.length]);

  // Con video: la escena activa arranca desde el primer cuadro y las demás se detienen.
  useEffect(() => {
    if (!allowVideo) return;
    videos.current.forEach((video, index) => {
      if (!video) return;
      if (index === active) {
        video.currentTime = 0;
        void video.play().catch(() => undefined);
      } else {
        const timer = window.setTimeout(() => video.pause(), 1000);
        return () => window.clearTimeout(timer);
      }
    });
  }, [active, allowVideo]);

  // Sin video (ahorro de datos, conexión lenta): las fotos rotan solas, salvo con "reducir movimiento".
  useEffect(() => {
    if (allowVideo || !many || reduce !== false) return;
    const timer = window.setInterval(next, ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [allowVideo, many, reduce, next]);

  // Dirección de arte: una sola <img> por escena con <source> por breakpoint (solo se descarga una foto).
  // `sizes` refleja el ancho real renderizado: la foto cubre un marco alto y una capa de
  // parallax de 128 %, así que se dibuja bastante más ancha que el propio marco.
  const rendered = scenes.map((scene, index) => {
    const lead = index === 0;
    const shared = { alt: scene.alt, fill: true, placeholder: "blur", fetchPriority: lead ? "high" : "low", loading: lead ? "eager" : "lazy" } as const;
    const { props: desktopImg } = getImageProps({ ...shared, src: scene.desktop.image, sizes: `${DESKTOP} 105vw, 100vw` });
    const { props: mobileImg } = getImageProps({ ...shared, src: scene.mobile.image, sizes: "140vw" });
    return { scene, lead, desktopImg, mobileImg };
  });

  const first = rendered[0];
  if (first) {
    preload(first.desktopImg.src, { as: "image", imageSrcSet: first.desktopImg.srcSet, imageSizes: first.desktopImg.sizes, fetchPriority: "high", media: DESKTOP });
    if (!desktopOnly) {
      preload(first.mobileImg.src, { as: "image", imageSrcSet: first.mobileImg.srcSet, imageSizes: first.mobileImg.sizes, fetchPriority: "high", media: MOBILE });
    }
  }

  return (
    <div className={cn("relative", className)} style={masks}>
      {/* Foto (y video) enmascarada con la ola */}
      <motion.div
        initial={{ clipPath: "inset(100% 0% 0% 0%)" }}
        animate={{ clipPath: "inset(0% 0% 0% 0%)" }}
        transition={{ duration: 1.5, delay: 0.1, ease }}
        className="absolute inset-0 overflow-hidden bg-sand [mask-image:var(--mask-m)] [mask-repeat:no-repeat] [mask-size:100%_100%] lg:[mask-image:var(--mask-d)]"
      >
        <motion.div style={{ y }} className={layer}>
          <motion.div
            initial={{ scale: 1.14 }}
            animate={{ scale: 1 }}
            transition={{ duration: 2.6, ease }}
            className="absolute inset-0"
          >
            {rendered.map(({ scene, lead, desktopImg, mobileImg }, index) => {
              const vars = {
                "--ph-m": mobileImg.style?.backgroundImage,
                "--ph-d": desktopImg.style?.backgroundImage,
                "--pos-m": position(scene.mobile),
                "--pos-d": position(scene.desktop),
              } as CSSProperties;
              const isActive = index === active;
              const fit = "absolute inset-0 size-full object-cover [object-position:var(--pos-m)] lg:[object-position:var(--pos-d)]";
              return (
                <div
                  key={scene.id}
                  aria-hidden={!isActive}
                  style={vars}
                  className={cn("absolute inset-0 transition-opacity duration-[1100ms] ease-luxe", isActive ? "opacity-100" : "opacity-0")}
                >
                  <picture>
                    <source media={DESKTOP} srcSet={desktopImg.srcSet} sizes={desktopImg.sizes} />
                    <img
                      alt={isActive ? scene.alt : ""}
                      src={desktopOnly ? EMPTY_PIXEL : mobileImg.src}
                      srcSet={desktopOnly ? undefined : mobileImg.srcSet}
                      sizes={desktopOnly ? undefined : mobileImg.sizes}
                      loading={lead ? "eager" : "lazy"}
                      fetchPriority={lead ? "high" : "low"}
                      decoding="async"
                      className="absolute inset-0 size-full bg-cover bg-no-repeat object-cover text-transparent [background-image:var(--ph-m)] [background-position:var(--pos-m)] [object-position:var(--pos-m)] lg:[background-image:var(--ph-d)] lg:[background-position:var(--pos-d)] lg:[object-position:var(--pos-d)]"
                    />
                  </picture>
                  {allowVideo && scene.video && (
                    <video
                      ref={(node) => {
                        videos.current[index] = node;
                      }}
                      muted
                      playsInline
                      disablePictureInPicture
                      disableRemotePlayback
                      aria-hidden
                      tabIndex={-1}
                      loop={!many}
                      autoPlay={lead}
                      preload={lead || index === (active + 1) % scenes.length ? "auto" : "none"}
                      onPlaying={() => setReady((state) => (state[index] ? state : state.map((v, i) => (i === index ? true : v))))}
                      onEnded={many ? next : undefined}
                      className={cn(fit, "pointer-events-none transition-opacity duration-700 ease-luxe", ready[index] ? "opacity-100" : "opacity-0")}
                    >
                      <source media={MOBILE_VIDEO} src={scene.video.mobile} type="video/mp4" />
                      <source src={scene.video.webm} type="video/webm" />
                      <source src={scene.video.mp4} type="video/mp4" />
                    </video>
                  )}
                </div>
              );
            })}
          </motion.div>
        </motion.div>
      </motion.div>

      {/* Filete dorado que acompaña la ola */}
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 hidden size-full overflow-visible text-gold lg:block"
      >
        <g transform="translate(-2.4 0)">
          <motion.path
            d={desktopEdge}
            fill="none"
            stroke="currentColor"
            strokeWidth={0.16}
            strokeOpacity={0.75}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 2.2, delay: 0.6, ease }}
          />
        </g>
      </svg>
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 size-full overflow-visible text-gold lg:hidden"
      >
        <g transform="translate(0 3)">
          <motion.path
            d={mobileEdge}
            fill="none"
            stroke="currentColor"
            strokeWidth={0.16}
            strokeOpacity={0.75}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 2, delay: 0.6, ease }}
          />
        </g>
      </svg>

      {/* Sello que gira sobre el borde de la ola */}
      <motion.div
        aria-hidden
        initial={{ opacity: 0, scale: 0.6, rotate: -40 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ duration: 1.4, delay: 1.1, ease }}
        className="absolute right-5 bottom-0 z-10 size-[5.75rem] translate-y-[38%] rounded-full bg-cream p-1.5 shadow-[0_18px_44px_-22px_rgba(59,50,42,0.5)] lg:right-auto lg:bottom-auto lg:left-[8.1%] lg:top-[78.75%] lg:size-[8.5rem] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:p-2"
      >
        <Seal spin className="size-full text-bronze" />
      </motion.div>

      {/* Punto comprable de la escena activa: una capa por foto, alineada con la imagen y su parallax */}
      {scenes.map((scene, index) =>
        index === active ? (
          <div key={scene.id}>
            <motion.div style={{ y }} className={cn(layer, "pointer-events-none z-20 [container-type:size] lg:hidden")}>
              <HeroHotspot product={scene.product} className="pointer-events-auto" style={coverPoint(scene.mobile)} />
            </motion.div>
            <motion.div style={{ y }} className={cn(layer, "pointer-events-none z-20 hidden [container-type:size] lg:block")}>
              <HeroHotspot product={scene.product} className="pointer-events-auto" style={coverPoint(scene.desktop)} />
            </motion.div>
          </div>
        ) : null,
      )}

      {/* Soporte de la joya al lado del video: se puede tocar mientras corre */}
      {scenes[active] && (
        <HeroProductCard
          product={scenes[active].product}
          className="bottom-0 left-4 w-[calc(100%-8.75rem)] max-w-[18rem] translate-y-[46%] lg:right-7 lg:bottom-9 lg:left-auto lg:w-[18.5rem] lg:max-w-none lg:translate-y-0"
        />
      )}

      {/* Elegir la escena a mano: columna de rayitas en el borde derecho */}
      {many && (
        <div role="group" aria-label="Escenas de la portada" className="absolute top-[42%] right-1.5 z-30 flex -translate-y-1/2 flex-col items-center lg:right-3">
          {scenes.map((scene, index) => (
            <button
              key={scene.id}
              type="button"
              aria-label={`Ver ${scene.product.name}`}
              aria-current={index === active}
              onClick={() => setActive(index)}
              className="grid size-9 place-items-center"
            >
              <span
                className={cn(
                  "w-[3px] rounded-full bg-ivory shadow-[0_1px_6px_rgba(59,50,42,0.55)] transition-all duration-500 ease-luxe",
                  index === active ? "h-7 opacity-100" : "h-3.5 opacity-60",
                )}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
