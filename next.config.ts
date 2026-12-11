import type { NextConfig } from "next";

type RemotePattern = NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]>[number];

/**
 * Imágenes subidas desde el admin (`media:<key>`): se sirven desde MEDIA_BASE_URL (CloudFront /media/*).
 * Además se permiten los dominios propios y de CloudFront bajo /media/** para no depender del orden de despliegue.
 */
function mediaPatterns(): RemotePattern[] {
  const patterns: RemotePattern[] = [
    { protocol: "https", hostname: "carosaez.cl", pathname: "/media/**" },
    { protocol: "https", hostname: "www.carosaez.cl", pathname: "/media/**" },
    { protocol: "https", hostname: "cdn.carosaez.cl", pathname: "/media/**" },
    { protocol: "https", hostname: "*.cloudfront.net", pathname: "/media/**" },
  ];
  try {
    const url = new URL(process.env.MEDIA_BASE_URL ?? "");
    const base = url.pathname.replace(/\/+$/, "");
    patterns.push({
      protocol: url.protocol === "http:" ? "http" : "https",
      hostname: url.hostname,
      ...(url.port ? { port: url.port } : {}),
      pathname: `${base}/**`,
    });
  } catch {
    /* MEDIA_BASE_URL vacío o inválido: solo los patrones por defecto */
  }
  return patterns;
}

/**
 * CDN de la tienda: CloudFront en cdn.carosaez.cl, con esta misma app como origen (nodo en Santiago).
 * El JavaScript, el CSS, las fuentes, las fotos optimizadas y los videos se piden al CDN en vez de al servidor.
 *
 * Va encendido por defecto en toda construcción de producción (`next build`), porque la dirección queda grabada
 * al construir y Kilby no entrega variables propias a esa etapa. `next dev` nunca lo usa.
 * Para una construcción local de prueba sin CDN: `CDN_URL= next build` (y lo mismo en `next start`).
 * Para apagarlo en producción: cambiar el valor por defecto aquí a "" y desplegar.
 */
const CDN_DEFAULT = process.env.NODE_ENV === "production" ? "https://cdn.carosaez.cl" : "";
const CDN_URL = (process.env.CDN_URL ?? CDN_DEFAULT).trim().replace(/\/+$/, "");

const nextConfig: NextConfig = {
  /* config options here */
  ...(CDN_URL ? { assetPrefix: CDN_URL } : {}),
  // La misma dirección para el código de la app (videos de la portada): queda grabada al construir.
  env: { NEXT_PUBLIC_CDN_URL: CDN_URL },
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  images: {
    // Fotos importadas estáticamente (URL con hash): seguras de cachear un año en CloudFront.
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 31536000,
    deviceSizes: [640, 828, 1080, 1440, 1920, 2560],
    imageSizes: [64, 128, 256, 384],
    remotePatterns: mediaPatterns(),
    // El optimizador de fotos responde por el CDN, que guarda cada tamaño en el borde durante un año.
    ...(CDN_URL ? { path: `${CDN_URL}/_next/image` } : {}),
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      // La campaña vive en /black-friday; así también funciona escrito todo junto. Temporal: la página solo existe en campaña.
      { source: "/blackfriday", destination: "/black-friday", permanent: false },
      // Campaña de Navidad: variantes que la gente escribe a mano.
      { source: "/navidad-2026", destination: "/navidad", permanent: false },
    ];
  },
};

export default nextConfig;
