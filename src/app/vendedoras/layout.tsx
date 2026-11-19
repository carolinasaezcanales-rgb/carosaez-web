import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: { default: "Vendedoras Caro Sáez", template: "%s · Vendedoras Caro Sáez" },
  description: "Portal privado de las vendedoras de Caro Sáez Joyas.",
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  themeColor: "#faf7f2",
  colorScheme: "light",
  viewportFit: "cover",
};

/** Portal de vendedoras: sin el menú ni el pie de la tienda. Cada grupo de rutas pone su propio marco. */
export default function SellersLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col text-[1.0625rem]">
      <a href="#contenido" className="sr-only z-[70] bg-ink px-5 py-4 text-[1.0625rem] text-cream focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Saltar al contenido
      </a>
      {children}
    </div>
  );
}
