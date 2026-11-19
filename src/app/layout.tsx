import type { Metadata, Viewport } from "next";
import { Montserrat, Playfair_Display } from "next/font/google";
import { Suspense } from "react";
import { MarketingTags } from "@/components/analytics/marketing-tags";
import { Tracker } from "@/components/analytics/tracker";
import { CatalogBoundary } from "@/components/catalog-boundary";
import { Providers } from "@/components/providers";
import { site } from "@/lib/site";
import { tracking } from "@/lib/tracking";
import "./globals.css";

const playfair = Playfair_Display({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name} · Plata 925 y acero quirúrgico`,
    template: `%s · ${site.name}`,
  },
  description: site.description,
  applicationName: site.name,
  keywords: [
    "joyas",
    "joyería",
    "plata 925",
    "acero quirúrgico",
    "aros",
    "collares",
    "joyas para regalar",
    "acero quirúrgico hipoalergénico",
    "Chile",
  ],
  openGraph: {
    type: "website",
    locale: site.locale,
    siteName: site.name,
    title: site.name,
    description: site.description,
  },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
  // Verificación de propiedad (Search Console y Bing Webmaster); solo se emiten si hay valor configurado.
  verification: {
    ...(tracking.googleVerification ? { google: tracking.googleVerification } : {}),
    ...(tracking.bingVerification ? { other: { "msvalidate.01": tracking.bingVerification } } : {}),
  },
};

export const viewport: Viewport = {
  themeColor: "#faf7f2",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-CL" className={`${playfair.variable} ${montserrat.variable}`}>
      <body className="grain min-h-dvh bg-cream text-ink antialiased">
        <Providers>
          <Suspense fallback={null}>
            <CatalogBoundary>{children}</CatalogBoundary>
          </Suspense>
          <Suspense fallback={null}>
            <Tracker />
            <MarketingTags />
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}
