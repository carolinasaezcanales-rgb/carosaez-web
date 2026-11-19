import { MessageCircleQuestion } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand/logo";
import { Sparkle } from "@/components/brand/sparkle";
import { site, whatsappLink } from "@/lib/site";

/** Marco de las páginas públicas del portal: marca arriba y pie sencillo con ayuda por WhatsApp. */
export default function PublicSellersLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="border-b border-line bg-cream">
        <div className="container-luxe flex h-20 items-center justify-between">
          <Link href="/vendedoras" aria-label="Vendedoras Caro Sáez, ir al inicio">
            <Wordmark className="text-[1.6rem]" />
          </Link>
          <Link href="/" className="inline-flex min-h-12 items-center px-1 text-[1rem] font-medium text-bronze underline decoration-gold underline-offset-4 hover:text-ink">
            Ver la tienda
          </Link>
        </div>
      </header>
      <main id="contenido" className="flex flex-1 flex-col">
        {children}
      </main>
      <footer className="border-t border-line bg-cream">
        <div className="container-luxe flex flex-col items-center gap-4 py-8 text-center">
          <a href={whatsappLink("Hola Caro, tengo una consulta sobre las vendedoras Caro Sáez")} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center gap-2.5 text-[1.0625rem] font-medium text-bronze underline decoration-gold underline-offset-4 hover:text-ink">
            <MessageCircleQuestion className="size-5" strokeWidth={1.4} aria-hidden /> ¿Necesitas ayuda? Escríbenos por WhatsApp
          </a>
          <p className="flex items-center gap-2 text-[0.9375rem] text-ink/70">
            © {site.year} {site.name} <Sparkle className="size-1.5 text-gold" /> Vendedoras
          </p>
        </div>
      </footer>
    </>
  );
}
