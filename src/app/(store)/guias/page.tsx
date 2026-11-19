import { pageMetadata } from "@/components/content/page-metadata";
import { GuideCard } from "@/components/guides/guide-parts";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { guides } from "@/lib/guides";
import { photos } from "@/lib/images";

export const metadata = pageMetadata({
  title: "Guías de regalo y compra",
  description:
    "Guías para elegir y regalar joyas: regalos hasta $25.000, cómo elegir aros de acero quirúrgico y acero o plata 925, con joyas reales de la tienda.",
  path: "/guias",
  image: photos.categorySets,
  imageAlt: "Kit de tres pares de topos de cristal Caro Sáez en su caja de regalo",
});

export default function GuidesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Guías"
        title="Elige con *calma*"
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Guías" }]}
        description="Lo que conviene saber antes de elegir o regalar una joya, con piezas reales de la tienda."
      />
      <section aria-label="Guías" className="pb-24 md:pb-32">
        <Container>
          <Stagger as="ul" className="grid gap-x-8 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
            {guides.map((guide, index) => (
              <StaggerItem as="li" key={guide.slug}>
                <GuideCard guide={guide} priority={index === 0} />
              </StaggerItem>
            ))}
          </Stagger>
        </Container>
      </section>
    </>
  );
}
