import type { Metadata } from "next";
import type { StaticImageData } from "next/image";
import { pageAlternates } from "@/lib/seo";
import { site } from "@/lib/site";

type PageMetadataInput = {
  title: string;
  description: string;
  path: `/${string}`;
  /** Foto para compartir en redes. Sin foto se hereda el Open Graph del layout raíz. */
  image?: StaticImageData;
  imageAlt?: string;
  /** Páginas útiles para la clienta pero sin contenido para buscadores (p. ej. /seguimiento). */
  noindex?: boolean;
};

/** Metadata coherente para páginas de marca y ayuda: título, descripción, canónica y Open Graph. */
export function pageMetadata({ title, description, path, image, imageAlt, noindex }: PageMetadataInput): Metadata {
  return {
    title,
    description,
    alternates: pageAlternates(path),
    robots: { index: !noindex, follow: true },
    // Sin foto propia se usa la imagen de marca de app/opengraph-image.tsx (un openGraph hijo no hereda `images`).
    openGraph: {
      type: "website",
      locale: site.locale,
      siteName: site.name,
      url: path,
      title: `${title} · ${site.name}`,
      description,
      images: image
        ? [{ url: image.src, width: image.width, height: image.height, alt: imageAlt ?? title }]
        : [{ url: "/opengraph-image", width: 1200, height: 630, alt: site.name }],
    },
    twitter: { card: "summary_large_image", title: `${title} · ${site.name}`, description },
  };
}
