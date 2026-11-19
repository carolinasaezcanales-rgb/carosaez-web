import { CheckCircle2, Copy, Landmark, Send, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { WhatsAppIcon } from "@/components/icons/social";
import { Faq } from "@/components/vendedoras/faq";
import { BigAnchor, BigLink, Card, PageTitle, SectionTitle } from "@/components/vendedoras/ui";
import { formatPrice } from "@/lib/format";
import { whatsappLink } from "@/lib/site";
import { PanelPage } from "@/components/vendedoras/panel-shell";
import { requireSeller } from "@/server/auth/seller";
import { getProgramSettings } from "@/server/repos/sellers";

export const metadata: Metadata = { title: "Ayuda" };

/** Mini ilustraciones de cada paso (decorativas: el texto ya lo explica todo). */
function Mock({ children }: { children: React.ReactNode }) {
  return (
    <div aria-hidden className="mt-4 flex min-h-20 items-center justify-center rounded-[3px] border border-dashed border-beige bg-cream p-4">
      {children}
    </div>
  );
}

async function HelpPageContent() {
  const seller = await requireSeller();
  const settings = await getProgramSettings();
  const min = formatPrice(settings.minWithdrawal);
  const pct = String(Math.round(settings.rate * 1000) / 10).replace(".", ",");

  const steps = [
    {
      icon: Copy,
      title: "Copia tu enlace",
      text: "En “Inicio” o en “Mis enlaces” está tu enlace personal. Aprieta “Copiar mi enlace”.",
      mock: (
        <span className="flex w-full max-w-xs items-center justify-between gap-3 rounded-[2px] border border-line bg-ivory px-3 py-2.5 text-[0.9375rem] text-ink">
          carosaez.cl/r/{seller.slug.slice(0, 10)}… <span className="rounded-[2px] bg-bronze px-2.5 py-1 text-ivory">Copiar</span>
        </span>
      ),
    },
    {
      icon: Send,
      title: "Envíalo por WhatsApp",
      text: "Aprieta el botón verde “Compartir por WhatsApp”, elige a tu amiga o clienta y envía el mensaje que ya viene escrito.",
      mock: (
        <span className="inline-flex items-center gap-2 rounded-[3px] bg-[#1b7a48] px-5 py-3 text-[1.0625rem] font-medium text-white">
          <WhatsAppIcon className="size-5" /> Compartir por WhatsApp
        </span>
      ),
    },
    {
      icon: CheckCircle2,
      title: "Tu clienta compra",
      text: `Cuando ella compra, tu ganancia (${pct} %) queda “por abonar”. Cuando recibe su pedido, pasa a “disponible”.`,
      mock: (
        <span className="flex items-center gap-3 text-[0.9375rem] text-ink">
          <span className="rounded-[2px] bg-gold-light/60 px-2.5 py-1.5">Por abonar</span>
          <span>→</span>
          <span className="rounded-[2px] bg-[#dcefe3] px-2.5 py-1.5 text-[#14633a]">Disponible</span>
        </span>
      ),
    },
    {
      icon: Landmark,
      title: "Agrega tu cuenta bancaria",
      text: "Una sola vez, en “Monedero” > “Mis cuentas bancarias”. Revisa bien el número y el RUT.",
      mock: <span className="rounded-[2px] border border-line bg-ivory px-4 py-2.5 text-[0.9375rem] text-ink">Banco · Tipo de cuenta · Número</span>,
    },
    {
      icon: Wallet,
      title: "Retira tu dinero",
      text: `En “Monedero”, aprieta “Retirar mi dinero”. Puedes retirar desde ${min}, cuando tengas al menos una venta entregada. Te avisamos por correo cuando lo depositemos.`,
      mock: <span className="rounded-[3px] bg-bronze px-5 py-3 text-[1.0625rem] font-medium text-ivory">Retirar mi dinero</span>,
    },
  ];

  const faqs = [
    { q: "No me llegó el código a mi correo", a: "Revisa la carpeta de spam o correo no deseado. Espera un minuto y aprieta “Reenviar el código”. Si usas otro correo, verifica que esté bien escrito. El código dura 10 minutos." },
    { q: "¿Por qué no puedo retirar?", a: `Necesitas tener al menos una venta entregada y llegar al mínimo de ${min}. En “Monedero”, el botón te explica qué falta.` },
    { q: "Mi clienta compró y no veo la venta", a: "La venta aparece cuando tu clienta termina de pagar. Si entró por el enlace de otra persona después del tuyo, la venta puede quedar a nombre de ella. Si crees que hay un error, escríbenos." },
    { q: "¿Qué significa “Por abonar”?", a: "Es tu ganancia de ventas ya pagadas, pero que tu clienta aún no recibe. Cuando reciba su pedido, pasa a “Disponible”." },
    { q: "¿Puedo cambiar mi cuenta bancaria?", a: "Sí. En “Monedero” > “Mis cuentas bancarias” puedes editar, agregar (hasta 3) o eliminar cuentas." },
    { q: "Quiero cambiar mi correo", a: "Escríbenos por WhatsApp y lo cambiamos juntas." },
  ];

  return (
    <div className="space-y-9">
      <PageTitle eyebrow="Ayuda" lead="Una guía corta, paso a paso. Y si algo no queda claro, aquí estamos.">
        ¿Cómo <em>funciona</em>?
      </PageTitle>

      <BigAnchor variant="whatsapp" huge href={whatsappLink(`Hola Caro, soy ${seller.name} (vendedora). Necesito ayuda con mi cuenta.`)} target="_blank" rel="noreferrer">
        <WhatsAppIcon aria-hidden /> Escribirnos por WhatsApp
      </BigAnchor>

      <ol className="space-y-4">
        {steps.map((step, index) => (
          <li key={step.title}>
            <Card>
              <div className="flex items-start gap-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-gold-light/50 font-serif text-[1.5rem] text-bronze lining-nums" aria-hidden>
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h2 className="font-serif text-[1.375rem] leading-snug text-ink">
                    <span className="sr-only">Paso {index + 1}: </span>
                    {step.title}
                  </h2>
                  <p className="mt-1.5 text-[1.0625rem] leading-relaxed text-ink/85">{step.text}</p>
                </div>
              </div>
              <Mock>{step.mock}</Mock>
            </Card>
          </li>
        ))}
      </ol>

      <section aria-labelledby="preguntas">
        <SectionTitle className="mb-4">
          <span id="preguntas">
            Preguntas <em>frecuentes</em>
          </span>
        </SectionTitle>
        <Faq items={faqs} />
      </section>

      <div className="space-y-3 border-t border-line pt-7">
        <BigLink variant="outline" href="/vendedoras/panel/perfil">
          Mis datos y cerrar sesión
        </BigLink>
        <p className="text-center text-[1rem] text-ink/70">
          Las reglas completas están en la{" "}
          <Link href="/vendedoras#reglas" className="font-medium text-bronze underline decoration-gold underline-offset-4">
            página del programa
          </Link>
          .
        </p>
      </div>
    </div>
  );
}

export default function HelpPage() {
  return (
    <PanelPage>
      <HelpPageContent  />
    </PanelPage>
  );
}
