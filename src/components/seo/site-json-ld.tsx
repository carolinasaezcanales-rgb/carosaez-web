import { CONTACT_PHONE_CONFIRMED } from "@/lib/seo";
import { site } from "@/lib/site";

const absolute = (path: string) => new URL(path, site.url).toString();

/**
 * Datos estructurados de la marca: OnlineStore (Organization) + WebSite con SearchAction
 * hacia `/joyas?q=`. Se monta una vez en el layout de la tienda.
 */
export function SiteJsonLd() {
  const organizationId = absolute("/#organizacion");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "OnlineStore",
        "@id": organizationId,
        name: site.name,
        alternateName: site.shortName,
        url: absolute("/"),
        logo: {
          "@type": "ImageObject",
          url: absolute("/icon/512"),
          width: 512,
          height: 512,
        },
        image: absolute("/opengraph-image"),
        description: site.description,
        slogan: site.tagline,
        email: site.email,
        // El teléfono de site.ts es de ejemplo: no se publica hasta confirmarlo (CONTACT_PHONE_CONFIRMED en @/lib/seo).
        ...(CONTACT_PHONE_CONFIRMED ? { telephone: site.phone } : {}),
        address: {
          "@type": "PostalAddress",
          addressLocality: "Santiago",
          addressCountry: "CL",
        },
        areaServed: { "@type": "Country", name: "Chile" },
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "customer service",
          url: `${site.url}/ayuda`,
          email: site.email,
          ...(CONTACT_PHONE_CONFIRMED ? { telephone: site.phone } : {}),
          areaServed: "CL",
          availableLanguage: ["es"],
        },
        sameAs: [site.instagram],
      },
      {
        "@type": "WebSite",
        "@id": absolute("/#sitio"),
        url: absolute("/"),
        name: site.name,
        alternateName: site.shortName,
        description: site.description,
        inLanguage: "es-CL",
        publisher: { "@id": organizationId },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${absolute("/joyas")}?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      // Escapa "<" para que ningún texto pueda cerrar la etiqueta <script>.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
    />
  );
}
