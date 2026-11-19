import { ArrowRight, ArrowUpRight, Clock, Mail, MapPin } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Sparkle } from "@/components/brand/sparkle";
import { ContactForm } from "@/components/content/contact-form";
import { HelpFooter } from "@/components/content/help-footer";
import { InstagramIcon, WhatsAppIcon } from "@/components/icons/social";
import { JsonLd } from "@/components/content/json-ld";
import { pageMetadata } from "@/components/content/page-metadata";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { buttonStyles } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { getFaqItem, policy } from "@/lib/faq";
import { photos } from "@/lib/images";
import { site, whatsappLink } from "@/lib/site";

const description =
  "Escríbenos por WhatsApp, correo o Instagram. Te ayudamos con tus joyas, tu pedido, cambios o regalos corporativos. Santiago, con envíos a todo Chile.";

export const metadata = pageMetadata({
  title: "Contacto y atención por WhatsApp",
  description,
  path: "/contacto",
  image: photos.editorialSpotlight,
  imageAlt: "Joyas Caro Sáez en una composición editorial",
});

const whatsappText = "Hola Caro Sáez ✨ Tengo una consulta sobre";

const channels = [
  {
    icon: Mail,
    label: "Correo",
    value: site.email,
    note: `Te respondemos dentro de ${policy.responseTime}.`,
    href: `mailto:${site.email}`,
    external: false,
  },
  {
    icon: InstagramIcon,
    label: "Instagram",
    value: site.instagramHandle,
    note: "Novedades, lanzamientos y mensajes directos.",
    href: site.instagram,
    external: true,
  },
  {
    icon: Clock,
    label: "Horario de atención",
    value: site.hours,
    note: "Los mensajes del fin de semana los respondemos el lunes.",
  },
  {
    icon: MapPin,
    label: "Dónde estamos",
    value: `${site.location} · envíos a todo el país`,
    note: "Atención online y por WhatsApp.",
  },
] as const;

const teaserIds = ["seguimiento-del-pedido", "plazo-de-cambio", "envio-gratis", "tarjeta-con-mensaje"];

export default function ContactPage() {
  const teasers = teaserIds.flatMap((id) => {
    const entry = getFaqItem(id);
    return entry ? [entry] : [];
  });

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ContactPage",
          name: `Contacto · ${site.name}`,
          url: new URL("/contacto", site.url).toString(),
          description,
          mainEntity: {
            "@type": "Organization",
            name: site.name,
            url: site.url,
            email: site.email,
            telephone: site.phone,
            sameAs: [site.instagram],
            address: { "@type": "PostalAddress", addressLocality: "Santiago", addressCountry: "CL" },
            contactPoint: {
              "@type": "ContactPoint",
              contactType: "customer service",
              email: site.email,
              telephone: site.phone,
              areaServed: "CL",
              availableLanguage: ["es"],
              hoursAvailable: {
                "@type": "OpeningHoursSpecification",
                dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
                opens: "10:00",
                closes: "19:00",
              },
            },
          },
        }}
      />

      <PageHeader
        eyebrow="Contacto"
        title="Estamos aquí para *ti.*"
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Contacto" }]}
        description="¿Dudas sobre una joya, tu pedido o un regalo especial? Escríbenos: te responderemos con el mismo cariño con el que preparamos cada pedido."
      />

      <section aria-label="Canales de contacto y formulario" className="pb-24 md:pb-36">
        <Container className="grid gap-x-8 gap-y-16 lg:grid-cols-12">
          {/* ——— Canales ——— */}
          <div className="lg:col-span-5">
            <Reveal>
              <div className="relative overflow-hidden rounded-[3px] bg-ink text-cream">
                <div className="absolute inset-0 opacity-30">
                  <Image
                    src={photos.lifestyle[1]}
                    alt=""
                    fill
                    placeholder="blur"
                    sizes="(min-width: 1024px) 36vw, 92vw"
                    className="object-cover"
                  />
                </div>
                <div className="absolute inset-0 bg-gradient-to-br from-ink/95 via-ink/85 to-ink/60" />
                <div className="relative p-8 md:p-10">
                  <p className="eyebrow flex items-center gap-3 text-[0.625rem] text-gold-light">
                    <Sparkle className="size-2" /> La forma más rápida
                  </p>
                  <h2 className="mt-6 font-serif text-[2rem] leading-[1.1] md:text-[2.4rem]">
                    Escríbenos por <em className="text-gold-light">WhatsApp</em>
                  </h2>
                  <p className="mt-4 max-w-sm text-[0.875rem] leading-relaxed text-cream/75">
                    Te ayudamos a elegir una joya, revisar tu pedido o preparar un regalo. Respondemos dentro
                    del horario de atención.
                  </p>
                  <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
                    <a
                      href={whatsappLink(whatsappText)}
                      target="_blank"
                      rel="noreferrer"
                      className={buttonStyles({ variant: "gold" })}
                    >
                      <WhatsAppIcon />
                      Abrir WhatsApp
                    </a>
                    <span className="text-[0.8125rem] tracking-wide text-cream/80 tabular-nums">{site.phone}</span>
                  </div>
                </div>
              </div>
            </Reveal>

            <Stagger as="ul" className="mt-4 divide-y divide-line border-y border-line lg:mt-10">
              {channels.map((channel) => {
                const Icon = channel.icon;
                const body = (
                  <>
                    <span className="grid size-11 shrink-0 place-items-center rounded-full border border-beige text-bronze transition-colors duration-500 group-hover:border-bronze group-hover:bg-bronze group-hover:text-cream">
                      <Icon aria-hidden className="size-[1.05rem]" strokeWidth={1.2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="eyebrow block text-[0.5625rem] text-taupe">{channel.label}</span>
                      <span className="mt-1.5 block text-[0.9375rem] break-words text-ink transition-colors group-hover:text-bronze">
                        {channel.value}
                      </span>
                      <span className="mt-1 block text-[0.75rem] text-taupe">{channel.note}</span>
                    </span>
                  </>
                );
                return (
                  <StaggerItem as="li" key={channel.label}>
                    {"href" in channel ? (
                      <a
                        href={channel.href}
                        {...(channel.external ? { target: "_blank", rel: "noreferrer" } : {})}
                        className="group flex items-center gap-5 py-6"
                      >
                        {body}
                        <ArrowUpRight
                          aria-hidden
                          className="size-4 shrink-0 text-taupe transition-transform duration-500 ease-luxe group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-bronze"
                          strokeWidth={1.2}
                        />
                      </a>
                    ) : (
                      <div className="flex items-center gap-5 py-6">{body}</div>
                    )}
                  </StaggerItem>
                );
              })}
            </Stagger>
          </div>

          {/* ——— Formulario ——— */}
          <Reveal delay={0.1} className="lg:col-span-7 lg:col-start-6 lg:pl-8 xl:col-span-6 xl:col-start-7 xl:pl-0">
            <div className="rounded-[3px] border border-line bg-ivory p-6 shadow-[0_40px_80px_-60px_rgba(59,50,42,0.35)] sm:p-10 md:p-12">
              <p className="eyebrow text-taupe">Formulario</p>
              <h2 className="mt-4 font-serif text-display-sm text-ink">
                Envíanos un <em className="text-bronze">mensaje</em>
              </h2>
              <p className="mt-3 mb-10 max-w-md text-[0.875rem] leading-relaxed text-taupe">
                Completa tus datos y cuéntanos en qué te ayudamos. Te responderemos por correo dentro de{" "}
                {policy.responseTime}.
              </p>
              <ContactForm />
            </div>
          </Reveal>
        </Container>
      </section>

      {/* ——— Respuestas rápidas ——— */}
      <section aria-labelledby="respuestas-rapidas" className="border-t border-line bg-sand/60 py-20 md:py-28">
        <Container>
          <Reveal className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="eyebrow text-taupe">Quizás ya tenemos tu respuesta</p>
              <h2 id="respuestas-rapidas" className="mt-4 font-serif text-display-md text-ink">
                Respuestas <em className="text-bronze">rápidas</em>
              </h2>
            </div>
            <Link
              href="/preguntas-frecuentes"
              className="eyebrow group inline-flex items-center gap-2 text-[0.625rem] text-ink"
            >
              <span className="link-underline">Ver todas las preguntas</span>
              <ArrowRight
                aria-hidden
                className="size-3.5 transition-transform duration-500 ease-luxe group-hover:translate-x-1"
                strokeWidth={1.25}
              />
            </Link>
          </Reveal>
          <Stagger as="ul" className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {teasers.map(({ group, item }) => (
              <StaggerItem as="li" key={item.id}>
                <Link
                  href={`/preguntas-frecuentes#${item.id}`}
                  className="group flex h-full flex-col rounded-[3px] border border-beige/80 bg-cream/70 p-7 transition-[border-color,background-color] duration-500 hover:border-gold/60 hover:bg-ivory"
                >
                  <span className="eyebrow text-[0.5625rem] text-taupe">{group.title}</span>
                  <span className="mt-5 font-serif text-[1.25rem] leading-snug text-ink">{item.question}</span>
                  <span className="mt-auto flex items-center gap-2 pt-8 text-[0.75rem] text-bronze">
                    Leer respuesta
                    <ArrowRight
                      aria-hidden
                      className="size-3.5 transition-transform duration-500 ease-luxe group-hover:translate-x-1"
                      strokeWidth={1.25}
                    />
                  </span>
                </Link>
              </StaggerItem>
            ))}
          </Stagger>
        </Container>
      </section>

      <HelpFooter current="/contacto" whatsappText={whatsappText} />
    </>
  );
}
