import { Lock } from "lucide-react";
import Link from "next/link";
import { LumaAdvisor } from "@/components/luma/luma-advisor";
import { pageMetadata } from "@/components/content/page-metadata";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = pageMetadata({
  title: "Luma · Asesora de joyas con IA | Caro Sáez",
  description:
    "Luma, asesora de joyas con IA de Caro Sáez: cuéntale para quién es, tu presupuesto y tu estilo, y te recomienda piezas reales en plata 925 y acero.",
  path: "/luma",
});

export default function LumaPage() {
  return (
    <>
      <PageHeader
        eyebrow="Asesora de joyas con IA"
        title="Luma, tu asesora de *joyas*"
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Luma" }]}
        description="Cuéntale a Luma para quién es la joya, tu presupuesto y tu estilo. Si quieres, súmale una foto. Ella elige entre nuestras piezas reales las que mejor te van y te explica por qué."
      />
      <section className="pb-24 md:pb-36">
        <Container>
          <LumaAdvisor />
          <p className="mx-auto mt-14 flex max-w-xl items-start justify-center gap-2.5 text-center text-[0.8125rem] leading-relaxed text-taupe">
            <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.3} />
            <span>
              Tu foto no se guarda: se usa solo mientras Luma prepara la respuesta. Luma es una inteligencia artificial
              y puede equivocarse; mira siempre la ficha de cada joya.{" "}
              <Link href="/privacidad" className="link-underline text-bronze">
                Más sobre privacidad
              </Link>
            </span>
          </p>
        </Container>
      </section>
    </>
  );
}
