import Link from "next/link";
import { pageMetadata } from "@/components/content/page-metadata";
import { GuideJsonLd, GuideSection, MoreGuides } from "@/components/guides/guide-parts";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { getProducts } from "@/lib/data";
import { policy } from "@/lib/faq";
import { formatPrice } from "@/lib/format";
import { byPrice, getGuide, hasWord, inStock } from "@/lib/guides";
import { commerce } from "@/lib/site";

const guide = getGuide("como-elegir-aros-de-acero-quirurgico");

export const metadata = pageMetadata({
  title: guide.title,
  description: guide.description,
  path: "/guias/como-elegir-aros-de-acero-quirurgico",
  image: guide.image,
  imageAlt: guide.imageAlt,
});

const HOOP = /\bargollas?\b/;
const STUD = /\btopos?\b/;

export default async function SteelEarringsGuidePage() {
  const aros = inStock(await getProducts())
    .filter((product) => product.category === "aros" && product.material === "acero-quirurgico")
    .sort(byPrice);
  // Cada pieza en un solo grupo: las argollas con colgante cuentan como argollas.
  const argollas = aros.filter((product) => hasWord(product, HOOP));
  const topos = aros.filter((product) => !hasWord(product, HOOP) && hasWord(product, STUD));
  const otros = aros.filter((product) => !argollas.includes(product) && !topos.includes(product));

  return (
    <>
      <GuideJsonLd guide={guide} />

      <PageHeader
        eyebrow={guide.eyebrow}
        title="Cómo elegir aros de *acero quirúrgico*"
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Guías", href: "/guias" }, { label: "Aros de acero quirúrgico" }]}
        description="Qué es el acero 316L, por qué lo ofrecemos como hipoalergénico y cómo elegir entre topos y argollas, con aros reales de la tienda."
      />

      <GuideSection id="que-es" eyebrow="El material" title={<>Qué es el <em className="text-bronze">acero quirúrgico 316L</em></>}>
        <p>
          Es un <strong>acero inoxidable de grado médico</strong>. Resiste el agua, el sudor y el calor, y no se oxida: por eso es el
          material de nuestras joyas para todos los días.
        </p>
        <p>
          Sobre el acero va un <strong>baño de oro de 18 quilates de 5 micras</strong>, amarillo o blanco según la pieza, que le da su
          color. Cada ficha indica el material y el tono.
        </p>
      </GuideSection>

      <GuideSection id="hipoalergenico" eyebrow="Para tus orejas" title={<>¿Es <em className="text-bronze">hipoalergénico</em>?</>}>
        <p>
          Sí. El acero 316L libera una cantidad mínima de níquel, el metal que más alergias causa en joyería. Por eso ofrecemos
          nuestros aros de acero como hipoalergénicos.
        </p>
        <p>
          Si tienes una alergia severa, <Link href="/contacto">escríbenos antes de comprar</Link> y te orientamos.
        </p>
      </GuideSection>

      <GuideSection
        id="topos"
        eyebrow="Discretos"
        title={<>Topos: <em className="text-bronze">para todos los días</em></>}
        products={topos}
      >
        <p>
          Van pegados al lóbulo. Son livianos y combinan con todo: la opción más segura para el día a día o para regalar si no conoces
          bien su estilo.
        </p>
      </GuideSection>

      <GuideSection
        id="argollas"
        eyebrow="Con movimiento"
        title={<>Argollas: <em className="text-bronze">un poco más de brillo</em></>}
        products={argollas}
      >
        <p>
          Rodean el lóbulo con un aro cerrado. Algunas llevan un colgante, cristales o circonias que les dan movimiento y brillo.
        </p>
      </GuideSection>

      {otros.length > 0 && (
        <GuideSection id="mas-disenos" eyebrow="Y más" title={<>Más diseños de <em className="text-bronze">acero</em></>} products={otros}>
          <p>Otras formas y detalles, todos de acero quirúrgico 316L con baño de oro 18k.</p>
        </GuideSection>
      )}

      <GuideSection id="cuidados" eyebrow="Para que dure" title={<>Cómo cuidar el <em className="text-bronze">baño de oro</em></>}>
        <p>
          Póntelos al final, cuando tu perfume y tus cremas ya se hayan absorbido. Sácatelos para nadar o ir al sauna: el cloro, el
          mar y los químicos son los mayores enemigos del brillo.
        </p>
        <p>
          Después de usarlos, sécalos bien y guárdalos por separado para que no se rayen. Más consejos en{" "}
          <Link href="/cuidados">cómo cuidar tus joyas</Link>.
        </p>
      </GuideSection>

      <GuideSection id="antes-de-comprar" eyebrow="Antes de comprar" title={<>Lo que conviene <em className="text-bronze">saber</em></>}>
        <p>
          Por higiene, los aros no se cambian: solo si presentan una falla de fabricación, y tienen {policy.warrantyMonths} meses de
          garantía. Revisa los detalles en <Link href="/envios-y-cambios">envíos y cambios</Link>.
        </p>
        <p>
          Todos llegan en nuestra caja firma, listos para regalar, y el envío es gratis sobre {formatPrice(commerce.freeShippingThreshold)}.
        </p>
      </GuideSection>

      <Container className="flex justify-center pb-20 md:pb-28">
        <ButtonLink href="/joyas/categoria/aros" variant="primary" size="lg">
          Ver todos los aros
        </ButtonLink>
      </Container>

      <MoreGuides current={guide.slug} />
    </>
  );
}
