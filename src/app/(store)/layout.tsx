import { Suspense, type ReactNode } from "react";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { HelpLauncher } from "@/components/help/help-launcher";
import { HelpPanel } from "@/components/help/help-panel";
import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { MobileMenu } from "@/components/layout/mobile-menu";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SearchDialog } from "@/components/search/search-dialog";
import { SiteJsonLd } from "@/components/seo/site-json-ld";
import { WelcomeModal } from "@/components/welcome/welcome-modal";

export default function StoreLayout({ children }: { children: ReactNode }) {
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
      <main id="contenido">{children}</main>
      <SiteFooter />
      <MobileMenu />
      <CartDrawer />
      <SearchDialog />
      <WelcomeModal />
      <HelpPanel />
      {/* usePathname en una ruta dinámica (p. ej. /ayuda/t/[numero]) exige un límite de Suspense al prerenderizar. */}
      <Suspense fallback={null}>
        <HelpLauncher />
      </Suspense>
      <SiteJsonLd />
    </>
  );
}
