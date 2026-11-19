import Link from "next/link";
import { pageMetadata } from "@/components/content/page-metadata";
import { GuideJsonLd, GuideSection, MoreGuides } from "@/components/guides/guide-parts";
import { Reveal } from "@/components/motion/reveal";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import type { Product } from "@/lib/catalog";
import { getProducts } from "@/lib/data";
import { formatPrice } from "@/lib/format";
import { byPrice, getGuide, inStock } from "@/lib/guides";

const guide = getGuide("acero-quirurgico-o-plata-925");

export const metadata = pageMetadata({
  title: guide.title,
  description: guide.description,
  path: "/guias/acero-quirurgico-o-plata-925",
  image: guide.image,
  imageAlt: guide.imageAlt,
});

const CATEGORY_WORDS: Record<string, [string, string]> = {
  aros: ["aro", "aros"],
  collares: ["collar", "collares"],
  sets: ["kit de aros", "kits de aros"],
};

/** «3 collares, 1 aro y 3 kits de aros». */
function countByCategory(products: readonly Product[]) {
  const parts = Object.entries(CATEGORY_WORDS).flatMap(([slug, [one, many]]) => {
    const count = products.filter((product) => product.category === slug).length;
    return count > 0 ? [`${count} ${count === 1 ? one : many}`] : [];
  });
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} y ${parts[parts.length - 1]}` : (parts[0] ?? "");
}

const priceRange = (products: readonly Product[]) =>
  products.length > 0 ? `De ${formatPrice(products[0].price)} a ${formatPrice(products[products.length - 1].price)}` : "—";

const toneSplit = (products: readonly Product[]) => {
  const golden = products.filter((product) => product.tone === "dorado").length;
  const silver = products.length - golden;
  if (silver === 0) return "amarillo (tono dorado)";
  if (golden === 0) return "blanco (tono plateado)";
  return `amarillo en ${golden} y blanco en ${silver} ${silver === 1 ? "pieza" : "piezas"}`;
};

export default async function SteelOrSilverGuidePage() {
  const products = inStock(await getProducts()).sort(byPrice);
  const steel = products.filter((product) => product.material === "acero-quirurgico");
  const silver = products.filter((product) => product.material === "plata-925-bano-oro");

  const rows: { label: string; steel: string; silver: string }[] = [
    { label: "Qué es", steel: "Acero inoxidable de grado médico", silver: "Plata de ley: 92,5 % plata" },
    {
      label: "Baño",
      steel: `Oro 18k de 5 micras, ${toneSplit(steel)}`,
      silver: `Oro 18k de 5 micras, ${toneSplit(silver)}`,
    },
    { label: "Alergias", steel: "Hipoalergénica", silver: "No la ofrecemos como hipoalergénica" },
    {
      label: "En el día a día",
      steel: "Resiste el agua, el sudor y el calor, y no se oxida",
      silver: "Más delicada: lejos del cloro, el mar, el sauna y los roces",
    },
    {
      label: "Limpieza",
      steel: "Agua tibia, jabón neutro y un paño suave",
      silver: "Un paño suave y seco; nunca paños ni líquidos para limpiar plata",
    },
    { label: "Precios en la tienda", steel: priceRange(steel), silver: priceRange(silver) },
    { label: "Piezas disponibles", steel: countByCategory(steel), silver: countByCategory(silver) },
  ];

  return (
    <>
      <GuideJsonLd guide={guide} />

      <PageHeader
        eyebrow={guide.eyebrow}
        title="Acero quirúrgico o plata 925: *¿cuál elegir?*"
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Guías", href: "/guias" }, { label: "Acero o plata 925" }]}
        description="Todas nuestras joyas llevan baño de oro 18k. Lo que cambia es el metal de abajo: aquí está la diferencia, lado a lado."
      />

      <section aria-labelledby="comparacion" className="pb-16 md:pb-24">
        <Container className="max-w-4xl">
          <h2 id="comparacion" className="sr-only">
            Comparación entre acero quirúrgico y plata 925
          </h2>
          <Reveal>
            <div className="rounded-[3px] border border-line bg-ivory/70">
              {/* Tres columnas también en el celular: las dos opciones siempre a la vista, sin desplazamiento lateral. */}
              <table className="w-full table-fixed border-collapse text-left text-[0.8125rem] leading-snug sm:text-[0.875rem]">
                <thead>
                  <tr className="border-b border-line">
                    <th scope="col" className="w-[26%] px-3 py-3.5 sm:px-5 sm:py-4">
                      <span className="sr-only">Característica</span>
                    </th>
                    <th scope="col" className="eyebrow px-3 py-3.5 text-[0.5625rem] text-ink sm:px-5 sm:py-4 sm:text-[0.625rem]">
                      Acero quirúrgico 316L
                    </th>
                    <th scope="col" className="eyebrow px-3 py-3.5 text-[0.5625rem] text-ink sm:px-5 sm:py-4 sm:text-[0.625rem]">
                      Plata 925
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.label} className="border-b border-line last:border-b-0">
                      <th scope="row" className="px-3 py-3.5 align-top font-serif break-words hyphens-auto text-[0.9375rem] font-normal text-ink sm:px-5 sm:py-4 sm:text-[1rem]">
                        {row.label}
                      </th>
                      <td className="px-3 py-3.5 align-top text-taupe sm:px-5 sm:py-4">{row.steel}</td>
                      <td className="px-3 py-3.5 align-top text-taupe sm:px-5 sm:py-4">{row.silver}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
        </Container>
      </section>

      <GuideSection
        id="acero"
        eyebrow="Para todos los días"
        title={<>Elige <em className="text-bronze">acero quirúrgico</em> si…</>}
        products={steel.slice(0, 4)}
      >
        <p>
          …la quieres para usar todos los días sin preocuparte del agua o el sudor, o si buscas una joya hipoalergénica. Es nuestro
          material más resistente y el de la mayoría de la tienda: {countByCategory(steel)}.
        </p>
      </GuideSection>

      <GuideSection
        id="plata"
        eyebrow="Para ocasiones especiales"
        title={<>Elige <em className="text-bronze">plata 925</em> si…</>}
        products={silver}
      >
        <p>
          …buscas una pieza de metal noble para cuidar un poco más. En plata 925 tenemos {countByCategory(silver)}, casi todas con
          cristales.
        </p>
      </GuideSection>

      <GuideSection id="cuidados" eyebrow="Para las dos" title={<>Un mismo <em className="text-bronze">cuidado</em></>}>
        <p>
          El baño de oro dura más si te pones la joya al final, cuando tu perfume y tus cremas ya se absorbieron, y si te la sacas para
          nadar, dormir o hacer deporte. Lo explicamos paso a paso en <Link href="/cuidados">cómo cuidar tus joyas</Link>.
        </p>
      </GuideSection>

      <Container className="flex justify-center pb-20 md:pb-28">
        <ButtonLink href="/joyas" variant="primary" size="lg">
          Ver todas las joyas
        </ButtonLink>
      </Container>

      <MoreGuides current={guide.slug} />
    </>
  );
}
