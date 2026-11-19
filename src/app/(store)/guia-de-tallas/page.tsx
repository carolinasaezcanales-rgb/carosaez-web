import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Sparkle } from "@/components/brand/sparkle";
import { HelpFooter } from "@/components/content/help-footer";
import { NecklaceGuide, type NecklaceLength } from "@/components/content/necklace-guide";
import { pageMetadata } from "@/components/content/page-metadata";
import { SectionNav } from "@/components/content/section-nav";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { productHref, type Product } from "@/lib/catalog";
import { getProducts } from "@/lib/data";
import { photos } from "@/lib/images";

export const metadata = pageMetadata({
  title: "Guía de largos de collar y tamaño de aros",
  description:
    "Mira dónde cae cada largo de collar, con su cadena extensora, y el tamaño aproximado de cada par de aros: topos, botones y argollas.",
  path: "/guia-de-tallas",
  image: photos.categoryCollares,
  imageAlt: "Collares Caro Sáez con baño de oro 18k",
});

/**
 * Posiciones de la silueta. Cada collar se ubica según el largo de su cadena sin extensora (`from`–`to`, en cm),
 * leído del detalle «Tamaño» de su ficha.
 */
const necklacePositions = [
  {
    value: "40 cm",
    from: 38,
    to: 42,
    name: "Al cuello",
    text: "Se apoya en la base del cuello, sobre las clavículas. Ideal para escotes altos y dijes pequeños que quieres lucir cerca.",
  },
  {
    value: "45 cm",
    from: 43,
    to: 47,
    name: "Bajo las clavículas",
    text: "Cae justo bajo las clavículas y deja el dije más a la vista. Llegas a este largo abriendo la extensora de un collar de 40 cm o con una cadena más larga.",
  },
];

/** Largo de cadena y extensora del detalle «Tamaño»: «Cadena de aprox. 40 + 5 cm…» o «Cadenas de aprox. 40 y 45 cm + 5 cm…». */
function chainLengths(product: Product) {
  const size = product.details.find((detail) => detail.label === "Tamaño")?.value ?? "";
  const match = /cadenas? de aprox\.\s*(\d+)(?:\s*y\s*(\d+))?\s*(?:cm\s*)?\+\s*(\d+)\s*cm/i.exec(size);
  if (!match) return null;
  const chains = [match[1], match[2]].filter((value): value is string => Boolean(value)).map(Number);
  return { chains, label: chains.length > 1 ? `${chains.join(" y ")} cm + ${match[3]} cm` : `${chains[0]} + ${match[3]} cm` };
}

function sizeOf(product: Product) {
  return product.details.find((detail) => detail.label === "Tamaño")?.value;
}

/** Argollas: lo dice el diseño o el cierre de la ficha. */
function isHoop(product: Product) {
  return product.details.some((detail) => (detail.label === "Diseño" || detail.label === "Cierre") && /argolla/i.test(detail.value));
}

type Chain = NonNullable<ReturnType<typeof chainLengths>>;

export default async function SizeGuidePage() {
  const products = await getProducts();

  const necklaces = products
    .filter((product) => product.category === "collares")
    .map((product) => ({ product, chain: chainLengths(product) }))
    .filter((entry): entry is { product: Product; chain: Chain } => Boolean(entry.chain));

  const lengths: NecklaceLength[] = necklacePositions.map(({ from, to, ...copy }) => ({
    ...copy,
    products: necklaces
      .filter(({ chain }) => chain.chains.some((cm) => cm >= from && cm <= to))
      .map(({ product, chain }) => ({ name: product.name, href: productHref(product), size: chain.label })),
  }));

  const sized = (list: Product[]) =>
    list
      .map((product) => ({ product, size: sizeOf(product) }))
      .filter((entry): entry is { product: Product; size: string } => Boolean(entry.size));

  const earrings = products.filter((product) => product.category === "aros");
  const earringGroups = [
    { title: "Topos y botones", items: sized(earrings.filter((product) => !isHoop(product))) },
    { title: "Argollas", items: sized(earrings.filter(isHoop)) },
    { title: "Kits de tres pares de topos", items: sized(products.filter((product) => product.category === "sets")) },
  ].filter((group) => group.items.length > 0);

  return (
    <>
      <PageHeader
        eyebrow="Guía de tallas"
        title="Encuentra tu medida *perfecta*"
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Guía de tallas" }]}
        description="Revisa dónde cae cada largo de collar y cuánto mide cada par de aros. Y si te quedan dudas, te ayudamos por WhatsApp."
      >
        <SectionNav
          items={[{ id: "collares", label: "Collares" }, ...(earringGroups.length > 0 ? [{ id: "aros", label: "Aros" }] : [])]}
          label="Tipos de joya"
          variant="chips"
          className="mx-auto max-w-full"
        />
      </PageHeader>

      {/* ——— Collares ——— */}
      <section id="collares" tabIndex={-1} aria-labelledby="collares-titulo" className="scroll-mt-28 border-t border-line py-24 focus:outline-none md:py-32">
        <Container>
          <Reveal className="max-w-2xl">
            <p className="eyebrow text-taupe">01 · Collares</p>
            <h2 id="collares-titulo" className="mt-5 font-serif text-display-md text-ink">
              El largo que te <em className="text-bronze">favorece</em>
            </h2>
            <p className="mt-6 text-[0.9375rem] leading-relaxed text-taupe">
              Elige un largo para ver dónde cae sobre el cuello. Junto a cada collar verás el largo de su cadena más el
              de la extensora, que te deja ajustarlo unos centímetros.
            </p>
          </Reveal>
          <div className="mt-14">
            <NecklaceGuide lengths={lengths} />
          </div>
        </Container>
      </section>

      {/* ——— Aros ——— */}
      {earringGroups.length > 0 && (
        <section id="aros" tabIndex={-1} aria-labelledby="aros-titulo" className="scroll-mt-28 bg-sand/60 py-24 focus:outline-none md:py-32">
          <Container className="grid gap-x-12 gap-y-14 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Reveal>
                <p className="eyebrow text-taupe">02 · Aros</p>
                <h2 id="aros-titulo" className="mt-5 font-serif text-display-md text-ink">
                  El tamaño de tus <em className="text-bronze">aros</em>
                </h2>
                <p className="mt-6 text-[0.9375rem] leading-relaxed text-taupe">
                  Estas son las medidas aproximadas de cada par, tal como aparecen en su ficha. Si dudas entre dos,
                  escríbenos por WhatsApp y te ayudamos a elegir.
                </p>
              </Reveal>
              <Reveal delay={0.1} className="mt-10 border-t border-line pt-8">
                <p className="flex gap-3 text-[0.8125rem] leading-relaxed text-taupe">
                  <Sparkle className="mt-1.5 size-2.5 shrink-0 text-gold" />
                  Por higiene, los aros solo se cambian si presentan una falla: revisa bien la medida antes de comprar.
                </p>
              </Reveal>
            </div>

            <div className="space-y-12 lg:col-span-6 lg:col-start-7">
              {earringGroups.map((group, index) => (
                <Reveal key={group.title} delay={index * 0.05}>
                  <p className="eyebrow text-[0.5625rem] text-ink">{group.title}</p>
                  <Stagger as="ul" className="mt-5 divide-y divide-line border-y border-line">
                    {group.items.map(({ product, size }) => (
                      <StaggerItem as="li" key={product.slug}>
                        <Link href={productHref(product)} className="group flex items-center justify-between gap-6 py-4">
                          <span className="font-serif text-[1.1rem] text-ink transition-colors group-hover:text-bronze">
                            {product.name}
                          </span>
                          <span className="flex items-center gap-3 text-right text-[0.8125rem] text-taupe">
                            {size}
                            <ArrowRight
                              aria-hidden
                              className="size-3.5 shrink-0 transition-transform duration-500 ease-luxe group-hover:translate-x-1"
                              strokeWidth={1.25}
                            />
                          </span>
                        </Link>
                      </StaggerItem>
                    ))}
                  </Stagger>
                </Reveal>
              ))}
            </div>
          </Container>
        </section>
      )}

      <HelpFooter
        current="/guia-de-tallas"
        whatsappText="Hola Caro Sáez, necesito ayuda con el largo de un collar o el tamaño de unos aros"
      />
    </>
  );
}
