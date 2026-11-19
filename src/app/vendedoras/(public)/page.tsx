import { Gift, Landmark, MessageCircle, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import { Sparkle, StarDivider } from "@/components/brand/sparkle";
import { Reveal } from "@/components/motion/reveal";
import { Faq } from "@/components/vendedoras/faq";
import { AuthCta } from "@/components/vendedoras/auth-cta";
import { BigAnchor, Card, SectionTitle } from "@/components/vendedoras/ui";
import { formatPrice } from "@/lib/format";
import { whatsappLink } from "@/lib/site";
import { getPublicProgram } from "@/server/sellers/public-settings";

export const metadata: Metadata = {
  title: "Vende joyas Caro Sáez y gana 5 %",
  description: "Comparte tu enlace de Caro Sáez Joyas por WhatsApp y gana el 5 % de cada venta entregada.",
  // La portada se indexa para captar vendedoras; el resto de /vendedoras (panel, enlaces de invitación) sigue noindex.
  robots: { index: true, follow: true },
  alternates: { canonical: "/vendedoras" },
};

const faqs = (min: string, days: number) =>
  [
    {
      q: "¿Cómo sé cuánto he ganado?",
      a: "En tu panel, en “Tu dinero”, ves tres cifras siempre al día: lo que está por abonar, lo que ya puedes retirar y lo que ya te depositamos. También ves cada venta con su estado.",
    },
    {
      q: "¿Cuándo gano mi comisión?",
      a: "Cuando tu clienta compra, tu ganancia queda “por abonar”. Cuando ella recibe su pedido, pasa a “disponible” y ya puedes retirarla.",
    },
    {
      q: "¿Cómo retiro mi dinero?",
      a: `Guardas tu cuenta bancaria una sola vez y, desde ${min}, apretas “Retirar mi dinero”. Necesitas haber tenido al menos una venta entregada. Revisamos tu solicitud y te avisamos por correo cuando esté depositado.`,
    },
    {
      q: "¿Y si mi clienta compra más tarde?",
      a: `Tu enlace recuerda a tu clienta por ${days} días. Si compra dentro de ese plazo, la venta es tuya. Si entra por el enlace de otra vendedora después, gana la última.`,
    },
    {
      q: "¿Mis propias compras suman?",
      a: "No. Las compras que hagas tú misma, o con tu mismo correo, no generan comisión.",
    },
    {
      q: "¿Qué pasa si se cancela un pedido?",
      a: "Si el pedido se cancela o se devuelve, esa ganancia se anula, porque la venta no se completó.",
    },
    {
      q: "¿Necesito saber de computación?",
      a: "No. Todo se hace desde el celular: copias tu enlace, lo mandas por WhatsApp y listo. Si te enredas, en “Ayuda” hay una guía paso a paso y un botón para escribirnos.",
    },
    {
      q: "¿Cómo me registro?",
      a: "Con un enlace privado que te enviamos nosotras. Si aún no lo tienes, pídelo por WhatsApp.",
    },
  ] as const;

const steps = (percent: string) => [
  { icon: UserPlus, title: "Te registras con tu correo", text: "Con el enlace privado que te enviamos. Te toma menos de dos minutos y no hay contraseñas." },
  { icon: MessageCircle, title: "Compartes tu enlace", text: "Mandas tu enlace personal, o tu catálogo en PDF, por WhatsApp a quien quieras." },
  { icon: Gift, title: "Tu clienta compra", text: `Cuando ella compra y recibe su pedido, tú ganas el ${percent} % de la venta.` },
  { icon: Landmark, title: "Retiras tu dinero", text: "Lo recibes en tu cuenta bancaria, cuando tú quieras, desde el mínimo." },
];

export default async function SellersLandingPage() {
  const program = await getPublicProgram();
  const min = formatPrice(program.minWithdrawal);
  const percent = String(program.ratePercent).replace(".", ",");

  const rules = [
    `Ganas el ${percent} % del valor de las joyas de cada venta. El envío no cuenta.`,
    "Tu ganancia queda “por abonar” cuando tu clienta paga, y pasa a “disponible” cuando ella recibe su pedido.",
    `Puedes retirar desde ${min}, siempre que ya tengas al menos una venta entregada.`,
    `Tu enlace recuerda a tu clienta por ${program.cookieDays} días.`,
    "Tus propias compras no suman.",
    "Si un pedido se cancela o se devuelve, esa ganancia se anula.",
  ];

  return (
    <>
      <section className="container-luxe pt-12 pb-14 text-center md:pt-20 md:pb-20">
        <Reveal y={10}>
          <p className="eyebrow text-[0.8125rem] text-bronze">Vendedoras Caro Sáez</p>
        </Reveal>
        <Reveal y={16} delay={0.08}>
          <h1 className="mx-auto mt-5 max-w-3xl font-serif text-[2.5rem] leading-[1.08] text-ink md:text-[4rem]">
            Vende joyas Caro Sáez y <em className="text-bronze">gana {percent} %</em>
          </h1>
        </Reveal>
        <Reveal y={12} delay={0.18} className="mt-7 flex flex-col items-center">
          <StarDivider className="w-32" />
          <p className="mt-6 max-w-xl text-[1.1875rem] leading-relaxed text-ink/85">
            Compartes tu enlace por WhatsApp. Cuando tu clienta compra y recibe su joya, una parte de la venta es tuya.
          </p>
        </Reveal>
        <Reveal y={14} delay={0.28} className="mx-auto mt-9 w-full max-w-sm">
          <AuthCta />
          <p className="mt-4 text-[1rem] text-ink/70">Si ya eres vendedora, entra con tu correo.</p>
        </Reveal>
      </section>

      <section className="border-y border-line bg-sand/50 py-14 md:py-20" aria-labelledby="como-funciona">
        <div className="container-luxe">
          <SectionTitle className="text-center text-[2rem] md:text-[2.5rem]">
            <span id="como-funciona">
              Así de <em>simple</em>
            </span>
          </SectionTitle>
          <ol className="mx-auto mt-10 grid max-w-5xl gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {steps(percent).map((step, index) => (
              <li key={step.title}>
                <Reveal y={16} delay={index * 0.08} className="h-full">
                  <Card className="flex h-full flex-col items-start gap-4">
                    <span className="flex w-full items-center justify-between">
                      <span className="flex size-16 items-center justify-center rounded-full bg-gold-light/50 text-bronze">
                        <step.icon className="size-8" strokeWidth={1.2} aria-hidden />
                      </span>
                      <span className="font-serif text-[2.5rem] leading-none text-gold-deep/70 lining-nums" aria-hidden>
                        {index + 1}
                      </span>
                    </span>
                    <h3 className="font-serif text-[1.375rem] leading-snug text-ink">
                      <span className="sr-only">Paso {index + 1}: </span>
                      {step.title}
                    </h3>
                    <p className="text-[1.0625rem] leading-relaxed text-ink/80">{step.text}</p>
                  </Card>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="reglas" className="container-luxe scroll-mt-6 py-14 md:py-20" aria-labelledby="reglas-titulo">
        <div className="mx-auto max-w-2xl">
          <SectionTitle className="text-[2rem] md:text-[2.5rem]">
            <span id="reglas-titulo">
              Las reglas, <em>claras</em>
            </span>
          </SectionTitle>
          <ul className="mt-8 space-y-5">
            {rules.map((rule) => (
              <li key={rule} className="flex items-start gap-4 text-[1.125rem] leading-relaxed text-ink">
                <Sparkle className="mt-2.5 size-3 text-gold" />
                {rule}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-line bg-ivory/60 py-14 md:py-20" aria-labelledby="preguntas">
        <div className="container-luxe">
          <div className="mx-auto max-w-2xl">
            <SectionTitle className="text-[2rem] md:text-[2.5rem]">
              <span id="preguntas">
                Preguntas <em>frecuentes</em>
              </span>
            </SectionTitle>
            <div className="mt-8">
              <Faq items={faqs(min, program.cookieDays)} />
            </div>
          </div>
        </div>
      </section>

      <section className="container-luxe py-14 text-center md:py-20">
        <SectionTitle className="text-[2rem] md:text-[2.5rem]">
          ¿Lista para <em>empezar</em>?
        </SectionTitle>
        <div className="mx-auto mt-8 flex w-full max-w-sm flex-col gap-4">
          <AuthCta />
          <BigAnchor variant="outline" href={whatsappLink("Hola Caro, quiero ser vendedora Caro Sáez. ¿Me envías el enlace para registrarme?")} target="_blank" rel="noreferrer">
            Pedir mi enlace de registro
          </BigAnchor>
        </div>
      </section>
    </>
  );
}
