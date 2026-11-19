import { ArrowUpRight, CircleHelp, Mail, Ruler, Sparkles, Truck } from "lucide-react";
import Link from "next/link";
import { WhatsAppIcon } from "@/components/icons/social";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { ButtonLink, buttonStyles } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { policy } from "@/lib/faq";
import { whatsappLink } from "@/lib/site";

export const helpLinks = [
  {
    href: "/envios-y-cambios",
    title: "Envíos y cambios",
    description: "Plazos, costos, cambios y garantía.",
    icon: Truck,
  },
  {
    href: "/guia-de-tallas",
    title: "Guía de tallas",
    description: "Largos de collar y tamaño de aros.",
    icon: Ruler,
  },
  {
    href: "/cuidados",
    title: "Cuidado de tus joyas",
    description: "Gestos simples para que brillen por años.",
    icon: Sparkles,
  },
  {
    href: "/preguntas-frecuentes",
    title: "Preguntas frecuentes",
    description: "Respuestas rápidas a las dudas más comunes.",
    icon: CircleHelp,
  },
  {
    href: "/contacto",
    title: "Contacto",
    description: "Escríbenos, estamos para ayudarte.",
    icon: Mail,
  },
] as const;

export type HelpHref = (typeof helpLinks)[number]["href"];

/** Cierre común de las páginas de ayuda: contacto directo + enlaces al resto del centro de ayuda. */
export function HelpFooter({
  current,
  whatsappText = "Hola Caro Sáez, tengo una consulta",
}: {
  current?: HelpHref;
  whatsappText?: string;
}) {
  const links = helpLinks.filter((link) => link.href !== current);

  return (
    <section aria-labelledby="centro-de-ayuda" className="border-t border-line bg-ivory/60 py-20 md:py-28">
      <Container className="grid gap-14 lg:grid-cols-12 lg:gap-10">
        <Reveal className="lg:col-span-5">
          <p className="eyebrow text-taupe">Centro de ayuda</p>
          <h2 id="centro-de-ayuda" className="mt-5 font-serif text-display-md text-ink">
            ¿Necesitas algo <em className="text-bronze">más?</em>
          </h2>
          <p className="mt-6 max-w-md text-[0.9375rem] leading-relaxed text-taupe">
            Escríbenos por WhatsApp o correo. Te respondemos dentro de {policy.responseTime}, con el mismo
            cuidado con el que preparamos cada pedido.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a
              href={whatsappLink(whatsappText)}
              target="_blank"
              rel="noreferrer"
              className={buttonStyles({ variant: "primary" })}
            >
              <WhatsAppIcon />
              Escríbenos por WhatsApp
            </a>
            {current !== "/contacto" && (
              <ButtonLink href="/contacto" variant="outline">
                Ir a contacto
              </ButtonLink>
            )}
          </div>
        </Reveal>

        <nav aria-label="Más ayuda" className="lg:col-span-6 lg:col-start-7">
          <Stagger as="ul" className="border-t border-line">
            {links.map(({ href, title, description, icon: Icon }) => (
              <StaggerItem as="li" key={href} className="border-b border-line">
                <Link href={href} className="group flex items-center gap-5 py-6">
                  <span className="grid size-12 shrink-0 place-items-center rounded-full border border-beige text-bronze transition-colors duration-500 group-hover:border-bronze group-hover:bg-bronze group-hover:text-cream">
                    <Icon className="size-[1.05rem]" strokeWidth={1.2} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-serif text-[1.3rem] leading-tight text-ink transition-colors duration-300 group-hover:text-bronze">
                      {title}
                    </span>
                    <span className="mt-1 block text-[0.8125rem] text-taupe">{description}</span>
                  </span>
                  <ArrowUpRight
                    aria-hidden
                    className="size-4 shrink-0 text-taupe transition-transform duration-500 ease-luxe group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-bronze"
                    strokeWidth={1.2}
                  />
                </Link>
              </StaggerItem>
            ))}
          </Stagger>
        </nav>
      </Container>
    </section>
  );
}
