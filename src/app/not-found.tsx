import type { Metadata } from "next";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { MobileMenu } from "@/components/layout/mobile-menu";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SearchDialog } from "@/components/search/search-dialog";
import { NotFoundContent } from "@/components/system/not-found-content";

export const metadata: Metadata = {
  title: "Página no encontrada",
  description: "La página que buscas no existe o cambió de lugar. Descubre nuestras joyas en plata 925 y acero quirúrgico.",
  robots: { index: false, follow: true },
};

/**
 * 404 global (URLs que no coinciden con ninguna ruta). Se renderiza solo dentro del layout raíz,
 * así que monta la misma estructura de la tienda para verse como el resto del sitio.
 */
export default function NotFound() {
  return (
    <>
      <a
        href="#contenido"
        className="eyebrow sr-only z-[70] bg-ink px-4 py-3 text-cream focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Saltar al contenido
      </a>
      <AnnouncementBar />
      <SiteHeader />
      <main id="contenido">
        <NotFoundContent />
      </main>
      <SiteFooter />
      <MobileMenu />
      <CartDrawer />
      <SearchDialog />
    </>
  );
}
