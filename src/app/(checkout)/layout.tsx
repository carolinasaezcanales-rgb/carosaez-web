import { ArrowLeft, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand/logo";
import { Sparkle } from "@/components/brand/sparkle";
import { legalNav, site, whatsappLink } from "@/lib/site";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** Layout sin distracciones para el checkout: sin menú, sin footer de tienda, sin bolsa. */
export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#contenido"
        className="eyebrow sr-only z-[70] bg-ink px-4 py-3 text-cream focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Saltar al contenido
      </a>
      <header className="relative z-20 border-b border-line bg-cream">
        <div className="container-luxe grid h-[4.5rem] grid-cols-[1fr_auto_1fr] items-center md:h-20">
          <Link
            href="/joyas"
            className="group inline-flex items-center gap-2.5 justify-self-start text-taupe transition-colors hover:text-ink"
          >
            <ArrowLeft
              className="size-4 transition-transform duration-500 ease-luxe group-hover:-translate-x-0.5"
              strokeWidth={1.25}
            />
            <span className="eyebrow hidden text-[0.5625rem] sm:inline">Seguir comprando</span>
            <span className="sr-only sm:hidden">Seguir comprando</span>
          </Link>
          <Link href="/" aria-label="Caro Sáez Joyas, ir al inicio">
            <Wordmark className="text-[1.45rem] md:text-[1.8rem]" />
          </Link>
          <p className="flex items-center gap-2 justify-self-end text-taupe">
            <Lock className="size-3.5 text-bronze" strokeWidth={1.3} />
            <span className="eyebrow text-[0.5625rem]">
              <span className="hidden sm:inline">Compra 100% segura</span>
              <span className="sm:hidden">Segura</span>
            </span>
          </p>
        </div>
      </header>

      <main id="contenido" className="flex flex-1 flex-col">
        {children}
      </main>

      <footer className="border-t border-line bg-cream">
        <div className="container-luxe flex flex-col items-center gap-3 py-6 text-center text-[0.6875rem] text-taupe md:flex-row md:justify-between md:text-left">
          <p className="flex items-center gap-2">
            © {site.year} {site.name} <Sparkle className="size-1.5 text-gold" /> Pago protegido y cifrado
          </p>
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2">
            <li>
              <Link href="/envios-y-cambios" className="link-underline hover:text-ink">
                Envíos y cambios
              </Link>
            </li>
            {legalNav.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="link-underline hover:text-ink">
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <a
                href={whatsappLink("Hola Caro Sáez, tengo una consulta sobre mi compra")}
                target="_blank"
                rel="noreferrer"
                className="link-underline hover:text-ink"
              >
                ¿Necesitas ayuda?
              </a>
            </li>
          </ul>
        </div>
      </footer>
    </div>
  );
}
