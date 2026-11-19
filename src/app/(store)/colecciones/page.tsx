import type { Metadata } from "next";
import { Seal } from "@/components/brand/logo";
import { CollectionPanel } from "@/components/collections/collection-panel";
import { Reveal } from "@/components/motion/reveal";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { getCollections, getProducts } from "@/lib/data";
import { photos } from "@/lib/images";
import { pageAlternates } from "@/lib/seo";
import { site } from "@/lib/site";

const title = "Colecciones";
const description =
  "Esencia, Luz y Momentos: tres colecciones de joyas en acero quirúrgico y plata 925 para cada día, las ocasiones especiales y regalar con sentido.";

export const metadata: Metadata = {
  title: { absolute: "Colecciones de joyas Esencia, Luz y Momentos | Caro Sáez" },
  description,
  alternates: pageAlternates("/colecciones"),
  openGraph: {
    type: "website",
    locale: site.locale,
    siteName: site.name,
    url: "/colecciones",
    title: `${title} · ${site.name}`,
    description,
    images: [
      {
        url: photos.collectionLuz.src,
        width: photos.collectionLuz.width,
        height: photos.collectionLuz.height,
        alt: "Colección Luz de Caro Sáez Joyas",
      },
    ],
  },
};

export default async function CollectionsPage() {
  const [collections, products] = await Promise.all([getCollections(), getProducts()]);

  return (
    <>
      <PageHeader
        eyebrow="Tres colecciones · una misma luz"
        title="Joyas para cada *capítulo*"
        description="Del café de la mañana a las fechas que se recuerdan siempre: elige la colección que acompaña tu historia."
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Colecciones" }]}
      />

      <div className="border-t border-line">
        {collections.map((collection, index) => (
          <CollectionPanel
            key={collection.slug}
            collection={collection}
            index={index}
            preload={index === 0}
            products={products.filter((product) => product.collection === collection.slug)}
          />
        ))}
      </div>

      <section className="py-24 md:py-36">
        <Container className="flex flex-col items-center text-center">
          <Reveal className="flex flex-col items-center">
            <Seal spin className="size-28 md:size-32" />
            <h2 className="mt-10 max-w-2xl font-serif text-display-md text-ink">
              ¿Aún no decides? <em className="text-bronze">Míralas todas juntas.</em>
            </h2>
            <p className="mt-5 max-w-lg text-[0.9375rem] leading-relaxed text-taupe">
              {products.length} piezas en plata 925, baño de oro 18k y acero quirúrgico, cada una en su caja de regalo.
            </p>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <ButtonLink href="/joyas">Ver todas las joyas</ButtonLink>
              <ButtonLink href="/joyas/categoria/sets" variant="outline">
                Sets para regalar
              </ButtonLink>
            </div>
          </Reveal>
        </Container>
      </section>
    </>
  );
}
