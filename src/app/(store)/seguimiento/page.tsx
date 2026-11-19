import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { pageMetadata } from "@/components/content/page-metadata";
import { SeguimientoForm } from "./seguimiento-form";

export const metadata = pageMetadata({
  title: "Seguir mi pedido",
  description: "Revisa en qué va tu pedido de Caro Sáez Joyas con tu N.º de pedido y el correo de compra.",
  path: "/seguimiento",
  noindex: true,
});

export default function SeguimientoPage() {
  return (
    <div className="pb-24">
      <PageHeader
        eyebrow="Seguimiento"
        title="Sigue tu *pedido*"
        description="Escribe tu N.º de pedido y el correo con el que compraste. Te mostramos el estado de tu envío."
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Seguir mi pedido" }]}
      />
      <Container>
        <SeguimientoForm />
      </Container>
    </div>
  );
}
