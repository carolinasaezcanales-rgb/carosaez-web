import { FaqExplorer } from "@/components/content/faq-explorer";
import { HelpFooter } from "@/components/content/help-footer";
import { JsonLd } from "@/components/content/json-ld";
import { pageMetadata } from "@/components/content/page-metadata";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { faqGroups, plainAnswer } from "@/lib/faq";
import { photos } from "@/lib/images";

export const metadata = pageMetadata({
  title: "Preguntas frecuentes sobre tus compras",
  description:
    "Resolvemos tus dudas sobre pedidos, medios de pago, envíos a todo Chile, cambios y devoluciones, materiales, cuidados y regalos.",
  path: "/preguntas-frecuentes",
  image: photos.editorialPackaging,
  imageAlt: "Caja Caro Sáez: funda marfil con el logo en dorado y sobre de gamuza",
});

export default function FaqPage() {
  const questionCount = faqGroups.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqGroups.flatMap((group) =>
            group.items.map((item) => ({
              "@type": "Question",
              name: item.question,
              acceptedAnswer: { "@type": "Answer", text: plainAnswer(item) },
            })),
          ),
        }}
      />

      <PageHeader
        eyebrow="Centro de ayuda"
        title="Preguntas *frecuentes*"
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Preguntas frecuentes" }]}
        description={`${questionCount} respuestas sobre pedidos, envíos, cambios, materiales y regalos. Si no encuentras la tuya, escríbenos: estamos para ayudarte.`}
      />

      <section aria-label="Preguntas por tema" className="pb-24 md:pb-36">
        <Container>
          <FaqExplorer />
        </Container>
      </section>

      <HelpFooter current="/preguntas-frecuentes" whatsappText="Hola Caro Sáez, tengo una pregunta" />
    </>
  );
}
