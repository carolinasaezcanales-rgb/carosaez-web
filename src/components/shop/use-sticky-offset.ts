"use client";

import { useMotionValueEvent, useScroll } from "motion/react";
import { useState, useSyncExternalStore } from "react";

/** El header del sitio es el primer <header> del documento (la barra de anuncios es un div). */
function getSiteHeader() {
  return document.querySelector<HTMLElement>("header");
}

function subscribe(onChange: () => void) {
  const header = getSiteHeader();
  if (!header) return () => {};
  const observer = new ResizeObserver(onChange);
  observer.observe(header);
  return () => observer.disconnect();
}

const getHeaderHeight = () => getSiteHeader()?.offsetHeight ?? 0;
const getServerHeaderHeight = () => 0;

/**
 * Desplazamiento para barras "sticky" bajo el header. Replica la regla del
 * header (se oculta al bajar pasado 260 px y vuelve al subir) para que la
 * barra suba y baje en sincronía con él.
 */
export function useStickyOffset() {
  const headerHeight = useSyncExternalStore(subscribe, getHeaderHeight, getServerHeaderHeight);
  const { scrollY } = useScroll();
  const [headerHidden, setHeaderHidden] = useState(false);

  useMotionValueEvent(scrollY, "change", (current) => {
    const previous = scrollY.getPrevious() ?? 0;
    setHeaderHidden(current > 260 && current > previous);
  });

  return { offset: headerHidden ? 0 : headerHeight, headerHeight };
}
