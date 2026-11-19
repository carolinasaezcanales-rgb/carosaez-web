import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

/** Parámetros de filtro/orden/búsqueda del explorador: la canónica es siempre `/joyas` (o la página de categoría). */
const filterParams = ["q", "categoria", "coleccion", "material", "tono", "precio", "orden"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        // Recursos que Google necesita para renderizar y para el feed de productos.
        allow: ["/", "/vendedoras$", "/media/", "/_next/static/", "/_next/image", "/feeds/google-merchant.xml", "/feeds/imagen/"],
        disallow: [
          // Privado o transaccional.
          "/admin",
          "/api/",
          "/cuenta",
          "/vendedoras",
          "/r/",
          "/checkout",
          "/carrito",
          "/favoritos",
          "/baja",
          // Hilos privados de consultas (enlace mágico).
          "/ayuda/t/",
          "/dev/",
          // Resultados de búsqueda y filtros del explorador (contenido duplicado).
          ...filterParams.flatMap((param) => [`/*?${param}=`, `/*&${param}=`]),
        ],
      },
    ],
    sitemap: new URL("/sitemap.xml", site.url).toString(),
    host: site.url,
  };
}
