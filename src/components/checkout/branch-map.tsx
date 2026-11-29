"use client";

/**
 * Mapa de sucursales (MapLibre + mapa base de OpenFreeMap, datos de OpenStreetMap: sin clave ni costo).
 * Se carga solo cuando se muestra (import dinámico desde `collect-shipping.tsx`), así el checkout no paga su peso.
 * El listado de al lado es el control accesible; el mapa lo acompaña (y también permite elegir tocando un punto).
 */
import maplibregl, { type Map as MapLibreMap, type Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export type MapPoint = { id: string; lat: number; lng: number; label: string };

const STYLE = "https://tiles.openfreemap.org/styles/positron";
/** Santiago, por si aún no hay puntos. */
const FALLBACK_CENTER: [number, number] = [-70.65, -33.45];

function pin(selected: boolean, label: string) {
  const el = document.createElement("button");
  el.type = "button";
  el.tabIndex = -1;
  el.setAttribute("aria-label", label);
  el.title = label;
  el.className = cn(
    "grid place-items-center rounded-full border-2 border-white shadow-[0_6px_16px_-6px_rgba(59,50,42,0.7)] transition-transform duration-300",
    selected ? "z-10 size-8 bg-ink" : "size-6 cursor-pointer bg-bronze hover:scale-110",
  );
  const dot = document.createElement("span");
  dot.className = cn("block rounded-full bg-white", selected ? "size-2.5" : "size-1.5");
  el.appendChild(dot);
  return el;
}

function homePin() {
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  el.title = "Tu dirección";
  el.className = "size-4 rounded-full border-[3px] border-white bg-gold shadow-[0_0_0_6px_rgba(201,169,100,0.25)]";
  return el;
}

export default function BranchMap({
  points,
  selectedId,
  home,
  onSelect,
  className,
}: {
  points: readonly MapPoint[];
  selectedId?: string;
  home?: { lat: number; lng: number } | null;
  onSelect?: (id: string) => void;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const onSelectRef = useRef(onSelect);
  const framed = useRef("");

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // El mapa se crea una vez.
  useEffect(() => {
    if (!container.current) return;
    const instance = new maplibregl.Map({
      container: container.current,
      style: STYLE,
      center: FALLBACK_CENTER,
      zoom: 11,
      attributionControl: { compact: true },
      // En el celular un dedo desplaza la página, no el mapa (dos dedos para moverlo).
      cooperativeGestures: true,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.current = instance;
    return () => {
      instance.remove();
      map.current = null;
      markers.current = [];
      framed.current = "";
    };
  }, []);

  // Puntos: se redibujan al cambiar el listado o la selección (son pocos).
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    for (const marker of markers.current) marker.remove();
    markers.current = [];
    if (home) markers.current.push(new maplibregl.Marker({ element: homePin() }).setLngLat([home.lng, home.lat]).addTo(instance));
    for (const point of points) {
      const element = pin(point.id === selectedId, point.label);
      element.addEventListener("click", (event) => {
        event.stopPropagation();
        onSelectRef.current?.(point.id);
      });
      markers.current.push(new maplibregl.Marker({ element, anchor: "center" }).setLngLat([point.lng, point.lat]).addTo(instance));
    }

    // Encuadre: cuando cambia el conjunto de puntos, se muestran todos; al elegir uno, se acerca a él.
    const key = `${points.map((p) => p.id).join(",")}|${home ? `${home.lat},${home.lng}` : ""}`;
    const selected = points.find((p) => p.id === selectedId);
    if (key !== framed.current) {
      framed.current = key;
      const all = [...points.map((p) => [p.lng, p.lat] as [number, number]), ...(home ? [[home.lng, home.lat] as [number, number]] : [])];
      if (all.length === 1) instance.jumpTo({ center: all[0], zoom: 15 });
      else if (all.length > 1) {
        const bounds = all.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(all[0], all[0]));
        instance.fitBounds(bounds, { padding: 44, maxZoom: 15, duration: 0 });
      }
    } else if (selected) {
      instance.easeTo({ center: [selected.lng, selected.lat], zoom: Math.max(instance.getZoom(), 14), duration: 600 });
    }
  }, [points, selectedId, home]);

  return (
    <div
      ref={container}
      aria-hidden
      className={cn("h-64 w-full overflow-hidden rounded-[3px] border border-line bg-sand/60 sm:h-72", className)}
    />
  );
}
