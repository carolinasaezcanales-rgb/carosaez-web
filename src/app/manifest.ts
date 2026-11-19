import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

const CREAM = "#faf7f2";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: site.name,
    short_name: site.shortName,
    description: site.description,
    lang: "es-CL",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: CREAM,
    theme_color: CREAM,
    categories: ["shopping", "lifestyle"],
    // Generados por app/icon.tsx y app/apple-icon.tsx (monograma C|S en bronce sobre crema).
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
    shortcuts: [
      { name: "Todas las joyas", url: "/joyas" },
      { name: "Colecciones", url: "/colecciones" },
      { name: "Mis favoritos", url: "/favoritos" },
    ],
  };
}
