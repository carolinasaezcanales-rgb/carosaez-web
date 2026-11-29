import { connection } from "next/server";
import { paymentMethodsFor } from "@/components/checkout/pricing";
import { productHref, type Product } from "@/lib/catalog";
import { getCategories, getProducts, getStoreSettings } from "@/lib/data";
import { policy } from "@/lib/faq";
import { formatPrice } from "@/lib/format";
import { guideHref, guides } from "@/lib/guides";
import { shoppingTitle } from "@/lib/merchant-feed";
import { absoluteUrl } from "@/lib/seo";
import { commerce, site } from "@/lib/site";
import { offeredPaymentIds } from "@/server/payments/offered";

/**
 * /llms.txt (formato llmstxt.org): la tienda resumida en Markdown para asistentes de IA y agentes de compra: qué vende, a qué
 * precio, envíos, cambios y un enlace a cada joya. Se arma con el catálogo real, igual que el feed de Merchant Center, así que
 * no dice nada que el sitio no diga. Ningún proveedor grande confirma que lo lea; es barato de mantener.
 */
export async function GET() {
  await connection();
  const [products, categories, settings] = await Promise.all([getProducts(), getCategories(), getStoreSettings()]);
  const active = [...products].sort((a, b) => a.price - b.price);
  const prices = active.map((product) => product.price);
  const freeShipping = formatPrice(settings.freeShippingThreshold || commerce.freeShippingThreshold);
  const standard = commerce.shippingMethods.find((method) => method.id === "estandar");
  const shippingPrice = formatPrice(settings.flatShippingPrice || standard?.price || 0);
  // Los medios de pago que el servidor ofrece hoy (esta ruta corre en cada visita, después de `connection()`).
  const gateways = paymentMethodsFor(offeredPaymentIds()).map((method) => method.name);
  const payment = gateways.length
    ? `Pago con ${new Intl.ListFormat("es", { type: "conjunction" }).format(gateways)} (tarjetas de débito, crédito y prepago).`
    : "Pago con tarjetas de débito, crédito y prepago.";

  // «Kit Aleteo: 3 pares de aros de plata 925 con baño de oro blanco 18k y cristal, tono plateado - Caro Sáez» → lo que va tras los dos puntos.
  const describe = (product: Product) => {
    const title = shoppingTitle(product).replace(/ - [^-]+$/, "");
    return title.startsWith(`${product.name}: `) ? title.slice(product.name.length + 2) : product.tagline;
  };
  const line = (product: Product) =>
    `- [${product.name}](${absoluteUrl(productHref(product))}): ${describe(product)}. ${formatPrice(product.price)}${product.stock > 0 ? "" : " (agotada)"}`;

  const sections = categories.flatMap((category) => {
    const items = active.filter((product) => product.category === category.slug);
    if (items.length === 0) return [];
    return [`## ${category.name} (${items.length})\n\n[Ver la categoría](${absoluteUrl(`/joyas/categoria/${category.slug}`)}): ${category.description}\n\n${items.map(line).join("\n")}`];
  });

  const text = `# ${site.name}

> Tienda online chilena de joyas de acero quirúrgico 316L y plata 925, todas con baño de oro 18k de 5 micras, amarillo o blanco según la pieza. ${active.length} joyas entre ${formatPrice(Math.min(...prices))} y ${formatPrice(Math.max(...prices))} (pesos chilenos, IVA incluido), con envío a todo Chile. La opera Carolina Sáez desde ${site.location}.

## Datos clave

- Materiales: acero quirúrgico 316L o plata 925, con baño de oro 18k de 5 micras. Solo las joyas de acero quirúrgico se presentan como hipoalergénicas.
- Envío estándar a todo Chile: ${shippingPrice}; gratis en compras sobre ${freeShipping}. Preparación de ${policy.preparation}, más 3 a 5 días hábiles de viaje (zonas extremas, hasta ${policy.extremeZonesMaxDays}).
- Envío express: 24 a 48 horas en la Región Metropolitana, con precio según destino.
- Cambios en ${commerce.returnDays} días; los aros, por higiene, solo por falla de fabricación. Derecho a retracto de ${policy.withdrawalDays} días (Ley 19.496), con el envío de vuelta a cargo de quien compra. Garantía de ${policy.warrantyMonths} meses.
- ${payment}
- Cada joya llega en caja de regalo, sin precios a la vista.
- Contacto: ${site.email} · WhatsApp ${site.phone} · Instagram ${site.instagramHandle} · ${site.hours}. Respuesta en ${policy.responseTime}.
- Las fotos de producto son recreaciones hechas con IA a partir de fotos reales de cada joya.

${sections.join("\n\n")}

## Guías

${guides.map((guide) => `- [${guide.title}](${absoluteUrl(guideHref(guide.slug))}): ${guide.excerpt}`).join("\n")}

## Políticas y ayuda

- [Envíos y cambios](${absoluteUrl("/envios-y-cambios")})
- [Preguntas frecuentes](${absoluteUrl("/preguntas-frecuentes")})
- [Guía de tallas](${absoluteUrl("/guia-de-tallas")})
- [Cuidados de las joyas](${absoluteUrl("/cuidados")})
- [Términos y condiciones](${absoluteUrl("/terminos")})
- [Contacto](${absoluteUrl("/contacto")})

## Opcional

- [Todas las joyas](${absoluteUrl("/joyas")})
- [Colecciones](${absoluteUrl("/colecciones")})
- [Quiénes somos](${absoluteUrl("/nosotros")})
- [Luma, asesora de joyas con IA](${absoluteUrl("/luma")})
- [Catálogo de productos para Google (XML)](${absoluteUrl("/feeds/google-merchant.xml")})
`;

  return new Response(text, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
