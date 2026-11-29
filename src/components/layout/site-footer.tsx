import { Gift, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Monogram } from "@/components/brand/logo";
import { Sparkle } from "@/components/brand/sparkle";
import { InstagramIcon, WhatsAppIcon } from "@/components/icons/social";
import { NewsletterForm } from "@/components/layout/newsletter-form";
import { OfferedPaymentNames } from "@/components/layout/offered-payments";
import { getProducts } from "@/lib/data";
import { formatPrice } from "@/lib/format";
import { commerce, footerNav, legalNav, site, whatsappLink } from "@/lib/site";

const assurances: { icon: typeof Truck; title: string; text: ReactNode }[] = [
  { icon: Truck, title: "Envíos a todo Chile", text: `Gratis sobre ${formatPrice(commerce.freeShippingThreshold)}` },
  { icon: RotateCcw, title: `Cambios en ${commerce.returnDays} días`, text: "Aros, solo por falla" },
  // La pasarela que se nombra es la que el servidor ofrece hoy (Webpay Plus, Mercado Pago o ambas).
  { icon: ShieldCheck, title: "Pago 100% seguro", text: <OfferedPaymentNames prefix="Con " fallback="Con tarjetas de débito o crédito" /> },
  { icon: Gift, title: "Lista para regalar", text: "Caja firma en cada pedido" },
];

/** Enlace a una página de categoría (`/joyas/categoria/<slug>`). */
const categoryLink = /^\/joyas\/categoria\/([a-z-]+)$/;

export async function SiteFooter() {
  // Las categorías sin joyas activas no se enlazan: sus páginas responden noindex hasta que tengan piezas.
  const stocked = new Set<string>((await getProducts()).map((product) => product.category));
  const groups = footerNav.map((group) => ({
    ...group,
    links: group.links.filter((link) => {
      const slug = categoryLink.exec(link.href)?.[1];
      return !slug || stocked.has(slug);
    }),
  }));

  return (
    <footer className="relative overflow-hidden bg-sand text-ink">
      <div className="border-b border-line">
        <ul className="container-luxe grid grid-cols-2 gap-y-8 py-10 lg:grid-cols-4">
          {assurances.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-center gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-full border border-beige text-bronze">
                <Icon className="size-[1.05rem]" strokeWidth={1.1} />
              </span>
              <span>
                <span className="eyebrow block text-[0.5625rem] text-ink">{title}</span>
                <span className="mt-1 block text-[0.75rem] text-taupe">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="container-luxe grid gap-16 pt-20 pb-16 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Monogram className="text-[2.6rem]" />
          <p className="mt-8 max-w-md font-serif text-display-sm text-ink">
            Joyas hechas para <em className="text-bronze">acompañarte</em> en cada momento que importa.
          </p>
          <div className="mt-12 max-w-md">
            <p className="eyebrow text-[0.625rem] text-ink">Únete a nuestra comunidad</p>
            <p className="mt-3 text-[0.8125rem] leading-relaxed text-taupe">
              Lanzamientos y un 10% de descuento en tu primera compra.
            </p>
            <NewsletterForm className="mt-5" />
          </div>
        </div>

        <nav aria-label="Pie de página" className="grid grid-cols-2 gap-10 sm:grid-cols-3 lg:col-span-6 lg:col-start-7">
          {groups.map((group) => (
            <div key={group.title}>
              <p className="eyebrow text-[0.625rem] text-taupe">{group.title}</p>
              <ul className="mt-6 space-y-3">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="text-[0.8125rem] text-ink/85 transition-colors link-underline hover:text-bronze">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="col-span-2 sm:col-span-3">
            <p className="eyebrow text-[0.625rem] text-taupe">Conversemos</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-3 text-[0.8125rem] text-ink/85">
              <a href={`mailto:${site.email}`} className="link-underline hover:text-bronze">
                {site.email}
              </a>
              <span className="text-taupe">{site.hours}</span>
            </div>
            <div className="mt-6 flex gap-2.5">
              {[
                { href: site.instagram, label: "Instagram", Icon: InstagramIcon },
                { href: whatsappLink(), label: "WhatsApp", Icon: WhatsAppIcon },
              ].map(({ href, label, Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={label}
                  className="grid size-10 place-items-center rounded-full border border-beige text-ink transition-colors hover:border-bronze hover:bg-bronze hover:text-cream"
                >
                  <Icon className="size-4" />
                </a>
              ))}
            </div>
          </div>
        </nav>
      </div>

      <div
        aria-hidden
        className="pointer-events-none -mb-[0.16em] bg-gradient-to-b from-beige via-beige/70 to-sand bg-clip-text text-center font-serif text-[20.5vw] leading-[0.82] tracking-[-0.045em] whitespace-nowrap text-transparent select-none"
      >
        Caro Sáez
      </div>

      <div className="relative border-t border-line bg-sand">
        <div className="container-luxe flex flex-col gap-4 py-6 text-[0.6875rem] text-taupe md:flex-row md:items-center md:justify-between">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            © {site.year} {site.name} <Sparkle className="size-1.5 text-gold" /> Carolina Sáez · RUT 18.147.047-K{" "}
            <Sparkle className="size-1.5 text-gold" /> {site.location}
          </p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {legalNav.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="link-underline hover:text-ink">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="tracking-[0.18em] uppercase">
            Pago seguro
            <OfferedPaymentNames prefix=" con " />
          </p>
        </div>
      </div>
    </footer>
  );
}
