import Link from "next/link";
import { JsonLd } from "@/components/content/json-ld";
import { pageMetadata } from "@/components/content/page-metadata";
import { GuideJsonLd, GuideSection, MoreGuides } from "@/components/guides/guide-parts";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { productHref } from "@/lib/catalog";
import { getProducts, getStoreSettings } from "@/lib/data";
import { policy } from "@/lib/faq";
import { formatPrice } from "@/lib/format";
import { byPrice, getGuide, inStock } from "@/lib/guides";
import { absoluteUrl } from "@/lib/seo";
import { commerce } from "@/lib/site";

const guide = getGuide("regalos-hasta-25000");
const BUDGET = 25000;

export const metadata = pageMetadata({
  title: guide.title,
  description: guide.description,
  path: "/guias/regalos-hasta-25000",
  image: guide.image,
  imageAlt: guide.imageAlt,
});

export default async function GiftsUnder25000Page() {
  const [all, settings] = await Promise.all([getProducts(), getStoreSettings()]);
  const products = inStock(all)
    .filter((product) => product.price <= BUDGET)
    .sort(byPrice);
  const aros = products.filter((product) => product.category === "aros");
  const collares = products.filter((product) => product.category === "collares");
  const kits = products.filter((product) => product.category === "sets");
  const initials = collares.find((product) => product.slug === "collar-inicial")?.option?.values ?? [];
  const freeShipping = formatPrice(settings.freeShippingThreshold || commerce.freeShippingThreshold);
  const flatShipping = settings.flatShippingPrice && settings.flatShippingPrice > 0 ? formatPrice(settings.flatShippingPrice) : null;

  return (
    <>
      <GuideJsonLd guide={guide} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: guide.title,
          itemListElement: products.map((product, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: product.name,
            url: absoluteUrl(productHref(product)),
          })),
        }}
      />

      <PageHeader
        eyebrow={guide.eyebrow}
        title="Regalos que *emocionan,* hasta $25.000"
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Guías", href: "/guias" }, { label: "Regalos hasta $25.000" }]}
        description={`${products.length} joyas con baño de oro 18k${products[0] ? ` desde ${formatPrice(products[0].price)}` : ""}, listas para regalar.`}
        compact
      />

      {/* Las joyas primero (también para quien llega desde un anuncio): los kits de plata, que son el regalo armado y
          tienen el texto más corto, y luego aros y collares; lo que incluye cada regalo va después. */}
      <GuideSection
        id="kits"
        eyebrow={`${kits.length} ${kits.length === 1 ? "opción" : "opciones"}`}
        title={<>Kits de aros para <em className="text-bronze">regalar</em></>}
        products={kits}
      >
        <p>
          Tres pares de topos de cristal en un mismo kit, en plata 925 con baño de oro blanco 18k: un regalo para cambiar de aros según el día.
        </p>
      </GuideSection>

      <GuideSection
        id="aros"
        eyebrow={`${aros.length} ${aros.length === 1 ? "opción" : "opciones"}`}
        title={<>Aros hasta <em className="text-bronze">$25.000</em></>}
        products={aros}
      >
        <p>
          Topos, argollas y colgantes con baño de oro 18k, en acero quirúrgico 316L o plata 925. Son el regalo más fácil de acertar:
          livianos y fáciles de combinar.
        </p>
        <p>
          Por higiene, los aros solo se cambian si presentan una falla de fabricación. Todos tienen {policy.warrantyMonths} meses de
          garantía.
        </p>
      </GuideSection>

      <GuideSection
        id="collares"
        eyebrow={`${collares.length} ${collares.length === 1 ? "opción" : "opciones"}`}
        title={<>Collares hasta <em className="text-bronze">$25.000</em></>}
        products={collares}
      >
        <p>
          Collares finos con dijes delicados y baño de oro 18k, para usar todos los días. Si dudas del largo, revisa la{" "}
          <Link href="/guia-de-tallas">guía de tallas</Link>. Los collares tienen cambios en {commerce.returnDays} días.
        </p>
        {initials.length > 0 && (
          <p>
            ¿Algo más personal? El collar con inicial viene en las letras <strong>{initials.join(", ").replace(/, ([^,]*)$/, " y $1")}</strong>.
          </p>
        )}
      </GuideSection>

      <GuideSection id="lista-para-regalar" eyebrow="Lo que incluye cada regalo" title={<>Llega <em className="text-bronze">lista para regalar</em></>}>
        <p>
          Cada joya viaja en nuestra <strong>caja firma</strong>. No necesitas pedir empaque de regalo: está incluido en todos los
          pedidos, y en la bolsa puedes agregar una tarjeta con tu mensaje.
        </p>
        <p>
          Ni la caja ni el paquete muestran precios, y la boleta llega solo a tu correo. Si la envías directo a quien la recibe, la
          sorpresa queda intacta.
        </p>
        <p>
          El envío estándar es gratis en compras sobre {freeShipping}
          {flatShipping ? `; bajo ese monto cuesta ${flatShipping} a todo Chile` : ""}. Preparamos tu pedido en {policy.preparation}.
        </p>
      </GuideSection>

      <GuideSection id="como-elegir" eyebrow="Si no sabes cuál" title={<>Cómo elegir <em className="text-bronze">sin equivocarte</em></>}>
        <p>
          <strong>Si no conoces bien su estilo,</strong> los topos pequeños son la apuesta más segura: combinan con todo.
        </p>
        <p>
          <strong>Si quieres que sea personal,</strong> un collar con su inicial o con un dije que tenga que ver con su historia.
        </p>
        <p>
          <strong>Si todavía dudas,</strong> cuéntale a <Link href="/luma">Luma</Link>, nuestra asesora con IA, para quién es y qué le
          gusta: te recomienda joyas reales de la tienda.
        </p>
      </GuideSection>

      <Container className="flex flex-col items-center gap-3 pb-20 sm:flex-row sm:justify-center md:pb-28">
        <ButtonLink href="/joyas" variant="primary" size="lg">
          Ver todas las joyas
        </ButtonLink>
        <ButtonLink href="/luma" variant="outline" size="lg">
          Pregúntale a Luma
        </ButtonLink>
      </Container>

      <MoreGuides current={guide.slug} />
    </>
  );
}
