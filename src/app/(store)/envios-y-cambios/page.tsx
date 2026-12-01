import {
  Ban,
  Check,
  CircleCheck,
  Ear,
  Mail,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Truck,
  Zap,
} from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { HelpFooter } from "@/components/content/help-footer";
import { WhatsAppIcon } from "@/components/icons/social";
import { pageMetadata } from "@/components/content/page-metadata";
import { Parallax } from "@/components/content/parallax";
import { RichText } from "@/components/content/rich-text";
import { SectionNav } from "@/components/content/section-nav";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { buttonStyles } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { formatPrice } from "@/lib/format";
import { policy, returnShippingNote } from "@/lib/faq";
import { photos } from "@/lib/images";
import { commerce, site, whatsappLink } from "@/lib/site";
import { cn } from "@/lib/utils";

const freeShipping = formatPrice(commerce.freeShippingThreshold);
const standardDays =
  commerce.shippingMethods
    .find((method) => method.id === "estandar")
    ?.description.match(/(\d+) a (\d+)/)
    ?.slice(1, 3)
    .join("–") ?? "3–5";

export const metadata = pageMetadata({
  title: "Envíos a todo Chile y cambios",
  description: `Envíos a todo Chile, gratis sobre ${freeShipping}. Cambios dentro de ${commerce.returnDays} días (aros, solo por falla), ${policy.withdrawalDays} días de derecho a retracto y ${policy.warrantyMonths} meses de garantía en todas nuestras joyas.`,
  path: "/envios-y-cambios",
  image: photos.editorialPackaging,
  imageAlt: "Pedido Caro Sáez listo para enviar en su caja firma",
});

const methodIcons: Record<string, typeof Truck> = { estandar: Truck, express: Zap };

const journey = [
  { icon: CircleCheck, title: "Confirmación", text: "Recibes un correo con el detalle y el número de tu pedido." },
  { icon: Sparkles, title: "Preparación", text: `Revisamos y empacamos tu joya a mano en ${policy.preparation}.` },
  { icon: Mail, title: "Despacho", text: "Te enviamos el número de seguimiento y el enlace del courier." },
  { icon: PackageCheck, title: "Entrega", text: "Tu joya llega en su caja firma, lista para estrenar o regalar." },
];

const exchangeSteps = [
  `Escríbenos por [WhatsApp o correo](/contacto) dentro de ${commerce.returnDays} días desde que recibiste tu pedido, con tu número de pedido.`,
  "Te enviamos las instrucciones para hacernos llegar la joya, en su empaque original.",
  "Revisamos la pieza y despachamos tu cambio. Si hay diferencia de precio, te la informamos antes.",
];

const conditions = [
  "Joya sin uso, en perfecto estado y con sus etiquetas.",
  "En su caja o bolsita original, con todos sus accesorios.",
  "Con el número de pedido o la boleta de compra.",
];

const covered = ["Cierres, broches o argollas que fallan", "Soldaduras o engastes defectuosos", "Piedras que se sueltan sin golpe ni roce"];
const notCovered = [
  "Desgaste natural del baño por el uso",
  "Golpes, rayas, tirones o deformaciones",
  "Daños por contacto con químicos, cloro o perfume",
];

function SectionTitle({ id, eyebrow, children }: { id: string; eyebrow: string; children: ReactNode }) {
  return (
    <Reveal>
      <p className="eyebrow text-taupe">{eyebrow}</p>
      <h2 id={id} className="mt-5 font-serif text-display-md text-ink">
        {children}
      </h2>
    </Reveal>
  );
}

export default function ShippingPage() {
  const highlights = [
    { value: freeShipping, label: "Envío gratis", detail: "En compras sobre este monto" },
    { value: standardDays, label: "Días hábiles", detail: "Envío estándar, en la mayor parte de Chile" },
    { value: String(commerce.returnDays), label: "Días para cambios", detail: "Aros, solo por falla" },
    { value: String(policy.warrantyMonths), label: "Meses de garantía", detail: "Ante defectos de fabricación" },
  ];

  const navItems = [
    { id: "envios", label: "Envíos" },
    { id: "seguimiento", label: "Seguimiento" },
    { id: "cambios", label: "Cambios" },
    { id: "devoluciones", label: "Devoluciones" },
    { id: "garantia", label: "Garantía" },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Ayuda"
        title="Envíos, cambios y *garantía*"
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Envíos y cambios" }]}
        description="Preparamos cada pedido a mano y lo enviamos a todo Chile. Y si algo no es como esperabas, lo resolvemos contigo."
      >
        <SectionNav items={navItems} label="Secciones de la página" variant="chips" className="mx-auto max-w-full" />
      </PageHeader>

      {/* ——— Cifras clave ——— */}
      <section aria-label="Resumen" className="border-y border-line bg-ivory/60">
        <Container>
          <Stagger as="ul" className="grid grid-cols-2 lg:grid-cols-4">
            {highlights.map((item, index) => (
              <StaggerItem
                as="li"
                key={item.label}
                className={cn(
                  "flex flex-col items-center px-3 py-10 text-center md:py-14",
                  index % 2 === 1 && "border-l border-line",
                  index >= 2 && "border-t border-line lg:border-t-0",
                  index === 2 && "lg:border-l",
                )}
              >
                <span className="font-serif text-[2.4rem] leading-none text-ink tabular-nums md:text-[3.25rem]">
                  {item.value}
                </span>
                <span className="eyebrow mt-4 text-[0.5625rem] text-bronze">{item.label}</span>
                <span className="mt-2 text-[0.75rem] text-taupe">{item.detail}</span>
              </StaggerItem>
            ))}
          </Stagger>
        </Container>
      </section>

      {/* ——— Envíos ——— */}
      <section id="envios" tabIndex={-1} aria-labelledby="envios-titulo" className="scroll-mt-28 py-24 focus:outline-none md:py-32">
        <Container className="grid gap-x-8 gap-y-14 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <SectionTitle id="envios-titulo" eyebrow="Envíos">
              A todo <em className="text-bronze">Chile</em>, con cariño
            </SectionTitle>
            <Reveal delay={0.1}>
              <p className="mt-6 max-w-md text-[0.9375rem] leading-relaxed text-taupe">
                Cada pedido se prepara a mano en {policy.preparation} y viaja en nuestra caja firma. Elige el método
                que más te acomode al finalizar tu compra.
              </p>
            </Reveal>
            <Reveal delay={0.15} blur={false} y={36} className="mt-10">
              <Parallax strength={6} className="aspect-[4/3] rounded-[3px] bg-sand">
                <Image
                  src={photos.editorialPackaging}
                  alt="Caja firma Caro Sáez, funda marfil con el logo en dorado, lista para el envío"
                  fill
                  placeholder="blur"
                  sizes="(min-width: 1472px) 560px, (min-width: 1024px) 38vw, 92vw"
                  className="object-cover object-[75%_50%]"
                />
              </Parallax>
            </Reveal>
          </div>

          <div className="lg:col-span-6 lg:col-start-7">
            <Stagger as="ul" className="space-y-4">
              {commerce.shippingMethods.map((method) => {
                const Icon = methodIcons[method.id] ?? Truck;
                // El express se cotiza según el destino: nunca se publica un precio fijo.
                const quoted = method.id === "express";
                const price: number = method.price;
                // "Sin costo" ya se muestra como precio: no se repite en la descripción.
                const [time, area] = method.description.split(" · ").filter((part) => part !== "Sin costo").concat("");
                return (
                  <StaggerItem
                    as="li"
                    key={method.id}
                    className="flex items-start gap-5 rounded-[3px] border border-line bg-ivory/70 p-6 md:gap-7 md:p-8"
                  >
                    <span className="grid size-12 shrink-0 place-items-center rounded-full border border-beige text-bronze">
                      <Icon aria-hidden className="size-[1.1rem]" strokeWidth={1.2} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                        <h3 className="font-serif text-[1.35rem] leading-tight text-ink">{method.name}</h3>
                        <p className="font-serif text-[1.25rem] text-ink tabular-nums">
                          {quoted ? "Según destino" : price === 0 ? "Sin costo" : formatPrice(price)}
                        </p>
                      </div>
                      <p className="mt-2 text-[0.875rem] text-taupe">
                        {time}
                        {area && <span className="text-taupe/80"> · {area}</span>}
                      </p>
                      {quoted && (
                        <p className="mt-1 text-[0.8125rem] text-taupe/80">
                          Su precio depende de tu dirección: lo ves al pagar, antes de confirmar tu compra.
                        </p>
                      )}
                      {method.freeEligible && (
                        <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-gold/15 px-3 py-1.5 text-[0.6875rem] text-gold-deep">
                          <Sparkle className="size-2" /> Gratis en compras sobre {freeShipping}
                        </p>
                      )}
                    </div>
                  </StaggerItem>
                );
              })}
            </Stagger>
            <Reveal delay={0.1} className="mt-8 border-l border-gold/60 pl-5 text-[0.8125rem] leading-relaxed text-taupe">
              Los plazos corren desde el despacho y son días hábiles. En fechas especiales, como Navidad o el Día de
              la Madre, pueden extenderse un poco: te recomendamos comprar con anticipación.
            </Reveal>
          </div>
        </Container>
      </section>

      {/* ——— Seguimiento ——— */}
      <section
        id="seguimiento"
        tabIndex={-1}
        aria-labelledby="seguimiento-titulo"
        className="scroll-mt-28 border-t border-line bg-sand/60 py-24 focus:outline-none md:py-32"
      >
        <Container>
          <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
            <SectionTitle id="seguimiento-titulo" eyebrow="Seguimiento">
              Así viaja tu <em className="text-bronze">pedido</em>
            </SectionTitle>
            <Reveal delay={0.1}>
              <a
                href={whatsappLink("Hola Caro Sáez, quiero saber el estado de mi pedido N°")}
                target="_blank"
                rel="noreferrer"
                className={buttonStyles({ variant: "outline" })}
              >
                <WhatsAppIcon />
                ¿Dónde está mi pedido?
              </a>
            </Reveal>
          </div>
          <Stagger as="ol" className="relative mt-16 grid gap-10 md:grid-cols-4 md:gap-6">
            <span aria-hidden className="absolute top-6 right-[12%] left-[12%] hidden h-px bg-beige md:block" />
            {journey.map(({ icon: Icon, title, text }, index) => (
              <StaggerItem as="li" key={title} className="relative flex gap-5 md:flex-col md:items-center md:text-center">
                <span className="relative z-10 grid size-12 shrink-0 place-items-center rounded-full border border-beige bg-cream text-bronze">
                  <Icon aria-hidden className="size-[1.1rem]" strokeWidth={1.2} />
                </span>
                <div className="md:mt-6">
                  <p className="eyebrow text-[0.5625rem] text-taupe">Paso {index + 1}</p>
                  <h3 className="mt-2 font-serif text-[1.3rem] leading-tight text-ink">{title}</h3>
                  <p className="mt-2 text-[0.875rem] leading-relaxed text-taupe md:mx-auto md:max-w-[15rem]">{text}</p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        </Container>
      </section>

      {/* ——— Cambios ——— */}
      <section id="cambios" tabIndex={-1} aria-labelledby="cambios-titulo" className="scroll-mt-28 py-24 focus:outline-none md:py-32">
        <Container className="grid gap-x-8 gap-y-14 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <SectionTitle id="cambios-titulo" eyebrow="Cambios">
              {commerce.returnDays} días para cambiarla por <em className="text-bronze">otra joya</em>
            </SectionTitle>
            <Reveal delay={0.1}>
              <p className="mt-6 max-w-lg text-[0.9375rem] leading-relaxed text-taupe">
                ¿Prefieres otro largo o te enamoraste de otra pieza? Puedes cambiar tu joya por otra dentro de{" "}
                {commerce.returnDays} días desde que la recibes.{" "}
                <strong className="font-medium text-ink">
                  La excepción son los aros: por higiene, solo se cambian si presentan un defecto de fabricación.
                </strong>
              </p>
            </Reveal>
            <Stagger as="ol" className="mt-12 space-y-8">
              {exchangeSteps.map((step, index) => (
                <StaggerItem as="li" key={step} className="grid grid-cols-[3rem_1fr] items-start gap-4">
                  <span aria-hidden className="font-serif text-[2.2rem] leading-none text-bronze italic">
                    {index + 1}
                  </span>
                  <p className="pt-1.5 text-[0.9375rem] leading-relaxed text-ink/85">
                    <RichText text={step} />
                  </p>
                </StaggerItem>
              ))}
            </Stagger>
          </div>

          <div className="space-y-4 lg:col-span-5 lg:col-start-8">
            <Reveal className="rounded-[3px] border border-line bg-ivory/70 p-7 md:p-9">
              <p className="eyebrow flex items-center gap-3 text-[0.5625rem] text-ink">
                <RotateCcw aria-hidden className="size-4 text-bronze" strokeWidth={1.2} /> Condiciones
              </p>
              <ul className="mt-6 space-y-4">
                {conditions.map((condition) => (
                  <li key={condition} className="flex gap-3 text-[0.875rem] leading-relaxed text-ink/85">
                    <Check aria-hidden className="mt-1 size-3.5 shrink-0 text-gold-deep" strokeWidth={1.6} />
                    {condition}
                  </li>
                ))}
              </ul>
            </Reveal>
            <Reveal delay={0.1} className="rounded-[3px] bg-blush/70 p-7 md:p-9">
              <p className="eyebrow flex items-center gap-3 text-[0.5625rem] text-ink">
                <Ear aria-hidden className="size-4 text-bronze" strokeWidth={1.2} /> Aros
              </p>
              <p className="mt-5 font-serif text-[1.25rem] leading-snug text-ink">
                Por higiene, los aros solo se cambian por defectos de fabricación.
              </p>
              <p className="mt-3 text-[0.8125rem] leading-relaxed text-taupe">
                ¿Dudas con el tamaño? Escríbenos antes de comprar y te ayudamos a elegir.
              </p>
            </Reveal>
          </div>
        </Container>
      </section>

      {/* ——— Devoluciones ——— */}
      <section
        id="devoluciones"
        tabIndex={-1}
        aria-labelledby="devoluciones-titulo"
        className="scroll-mt-28 border-t border-line py-24 focus:outline-none md:py-32"
      >
        <Container className="grid gap-x-8 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <SectionTitle id="devoluciones-titulo" eyebrow="Devoluciones">
              Derecho a <em className="text-bronze">retracto</em>
            </SectionTitle>
          </div>
          <Reveal delay={0.1} className="space-y-5 text-[0.9375rem] leading-relaxed text-taupe lg:col-span-6 lg:col-start-7">
            <p>
              Si prefieres no quedarte con tu compra, puedes devolverla dentro de{" "}
              <strong className="font-medium text-ink">{policy.withdrawalDays} días</strong> desde que la recibes,
              como establece la Ley 19.496 de protección de los derechos de los consumidores. La joya debe estar sin
              uso y en su empaque original.
            </p>
            <p>
              Una vez que la recibimos y revisamos, reembolsamos el monto pagado al mismo medio de pago en{" "}
              {policy.refundTime}. Los aros, por higiene, solo se reciben si presentan un defecto de fabricación.{" "}
              {returnShippingNote}
            </p>
            <p>
              Para iniciar una devolución escríbenos a{" "}
              <a href={`mailto:${site.email}`} className="text-ink underline decoration-gold/70 underline-offset-4 hover:text-bronze">
                {site.email}
              </a>{" "}
              con tu número de pedido.
            </p>
          </Reveal>
        </Container>
      </section>

      {/* ——— Garantía ——— */}
      <section id="garantia" tabIndex={-1} aria-labelledby="garantia-titulo" className="scroll-mt-28 pb-24 focus:outline-none md:pb-32">
        <Container>
          <Reveal className="overflow-hidden rounded-[3px] bg-ink text-cream">
            <div className="grid lg:grid-cols-12">
              <div className="flex flex-col justify-between gap-10 p-8 md:p-12 lg:col-span-5 lg:border-r lg:border-cream/10">
                <div>
                  <p className="eyebrow flex items-center gap-3 text-[0.625rem] text-gold-light">
                    <ShieldCheck aria-hidden className="size-4" strokeWidth={1.2} /> Garantía
                  </p>
                  <h2 id="garantia-titulo" className="mt-6 font-serif text-display-md">
                    <span className="text-gold-light">{policy.warrantyMonths} meses</span> de garantía
                  </h2>
                </div>
                <p className="max-w-sm text-[0.875rem] leading-relaxed text-cream/70">
                  Todas nuestras joyas tienen garantía legal ante defectos de fabricación. Puedes elegir entre la
                  reparación, el cambio o la devolución de tu dinero.
                </p>
              </div>
              <div className="grid gap-px bg-cream/10 sm:grid-cols-2 lg:col-span-7">
                {[
                  { title: "Cubre", items: covered, icon: Check },
                  { title: "No cubre", items: notCovered, icon: Ban },
                ].map(({ title, items, icon: Icon }) => (
                  <div key={title} className="bg-ink p-8 md:p-12">
                    <p className="eyebrow text-[0.5625rem] text-cream/60">{title}</p>
                    <ul className="mt-6 space-y-4">
                      {items.map((item) => (
                        <li key={item} className="flex gap-3 text-[0.875rem] leading-relaxed text-cream/90">
                          <Icon
                            aria-hidden
                            className={cn("mt-1 size-3.5 shrink-0", title === "Cubre" ? "text-gold-light" : "text-cream/40")}
                            strokeWidth={1.5}
                          />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
          <Reveal delay={0.1} className="mt-6 flex items-start gap-3 text-[0.8125rem] leading-relaxed text-taupe">
            <Sparkle className="mt-1.5 size-2.5 text-gold" />
            <p>
              Para hacer efectiva la garantía, escríbenos con tu número de pedido y una foto de la joya. Revisamos
              cada caso con cariño y te respondemos dentro de {policy.responseTime}.
            </p>
          </Reveal>
        </Container>
      </section>

      <HelpFooter current="/envios-y-cambios" whatsappText="Hola Caro Sáez, tengo una consulta sobre mi envío" />
    </>
  );
}
