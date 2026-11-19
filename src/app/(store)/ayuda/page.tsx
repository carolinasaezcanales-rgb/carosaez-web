import { Clock, Mail } from "lucide-react";
import Link from "next/link";
import { JsonLd } from "@/components/content/json-ld";
import { FaqExplorer } from "@/components/content/faq-explorer";
import { pageMetadata } from "@/components/content/page-metadata";
import { WhatsAppIcon } from "@/components/icons/social";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeading } from "@/components/ui/section-heading";
import { absoluteUrl } from "@/lib/seo";
import { site, whatsappLink } from "@/lib/site";
import { RESPONSE_SLA_HOURS } from "@/lib/support";
import { HelpEntryCards } from "./help-entry-cards";
import { ResendLinkForm } from "./resend-link-form";

export const metadata = pageMetadata({
  title: "Centro de ayuda",
  description: "Resuelve tus dudas al instante con Luma, revisa el estado de tu pedido o escríbele a Caro. Respondemos dentro de 24 horas hábiles.",
  path: "/ayuda",
});

const channels = [
  { icon: WhatsAppIcon, title: "WhatsApp", text: site.phone, href: whatsappLink("Hola Caro Sáez, tengo una consulta"), external: true },
  { icon: Mail, title: "Correo", text: site.email, href: `mailto:${site.email}` },
  { icon: Clock, title: "Horario", text: site.hours },
];

export default function AyudaPage() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ContactPage",
          name: "Centro de ayuda · Caro Sáez Joyas",
          url: absoluteUrl("/ayuda"),
          inLanguage: "es-CL",
          about: { "@id": absoluteUrl("/#organizacion") },
        }}
      />
      <PageHeader
        eyebrow="Centro de ayuda"
        title="Estamos para *ayudarte*"
        description={`Respuestas al instante con Luma, el estado de tu pedido en un clic y, cuando hace falta, Caro te responde personalmente dentro de ${RESPONSE_SLA_HOURS} horas hábiles.`}
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Ayuda" }]}
      />

      <section aria-label="Cómo quieres que te ayudemos" className="pb-20 md:pb-28">
        <Container>
          <HelpEntryCards />
        </Container>
      </section>

      <section aria-labelledby="canales" className="border-y border-line bg-sand/50 py-16 md:py-20">
        <Container className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <SectionHeading eyebrow="También puedes" title="Hablar con nosotros" align="left" as="h2" description={`Lunes a viernes de 10 a 19. Las consultas escritas se responden dentro de ${RESPONSE_SLA_HOURS} horas hábiles.`} />
            <span id="canales" className="sr-only">
              Canales de atención
            </span>
          </div>
          <ul className="grid gap-4 sm:grid-cols-3 lg:col-span-7">
            {channels.map(({ icon: Icon, title, text, href, external }) => {
              const inner = (
                <>
                  <span className="grid size-10 place-items-center rounded-full border border-beige bg-cream text-bronze">
                    <Icon className="size-4" strokeWidth={1.2} />
                  </span>
                  <span className="eyebrow mt-5 block text-[0.5625rem] text-taupe">{title}</span>
                  <span className="mt-2 block text-[0.9rem] text-ink">{text}</span>
                </>
              );
              return (
                <li key={title} className="rounded-[3px] border border-line bg-ivory p-6">
                  {href ? (
                    <a href={href} {...(external ? { target: "_blank", rel: "noreferrer" } : {})} className="block transition-colors hover:text-bronze">
                      {inner}
                    </a>
                  ) : (
                    inner
                  )}
                </li>
              );
            })}
          </ul>
        </Container>
      </section>

      <section aria-labelledby="enlace-consulta" className="py-16 md:py-20">
        <Container className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <SectionHeading eyebrow="¿Ya tienes una consulta?" title="Recupera tu enlace" align="left" as="h2" description="Cada consulta tiene un enlace para seguirla y responder sin contraseña. Si no lo encuentras, te lo reenviamos." />
            <span id="enlace-consulta" className="sr-only">
              Reenviar enlace de una consulta
            </span>
          </div>
          <div className="lg:col-span-7">
            <ResendLinkForm />
          </div>
        </Container>
      </section>

      <section aria-labelledby="faq-ayuda" className="border-t border-line py-20 md:py-28">
        <Container>
          <SectionHeading eyebrow="Preguntas frecuentes" title={<span id="faq-ayuda">Lo que más nos *preguntan*</span>} description="Envíos, cambios, materiales y cuidados. Si no encuentras tu respuesta, Luma o Caro te ayudan." ornament />
          <div className="mt-14">
            <FaqExplorer />
          </div>
          <p className="mt-12 text-center text-[0.875rem] text-taupe">
            También te pueden servir la{" "}
            <Link href="/guia-de-tallas" className="text-ink underline decoration-gold/70 underline-offset-4 hover:text-bronze">
              guía de tallas
            </Link>
            , la página de{" "}
            <Link href="/envios-y-cambios" className="text-ink underline decoration-gold/70 underline-offset-4 hover:text-bronze">
              envíos y cambios
            </Link>{" "}
            y los{" "}
            <Link href="/cuidados" className="text-ink underline decoration-gold/70 underline-offset-4 hover:text-bronze">
              cuidados de tus joyas
            </Link>
            .
          </p>
        </Container>
      </section>
    </>
  );
}
