import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { ThemeSync } from "@/components/admin/shell/theme";
import "./admin.css";

export const metadata: Metadata = {
  title: { default: "Administración", template: "%s · Admin Caro Sáez" },
  robots: { index: false, follow: false, nocache: true },
};

const THEME_SCRIPT = `try{var t=localStorage.getItem("cs_admin_theme");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";var e=document.currentScript&&document.currentScript.parentElement;if(e)e.setAttribute("data-theme",t)}catch(e){}`;

export const viewport: Viewport = { themeColor: "#faf7f2" };

/** Raíz del admin: sin cabecera ni pie de la tienda. Sesión y navegación viven en (panel). */
export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return (
    <div data-admin suppressHydrationWarning className="min-h-dvh bg-cream text-ink">
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      <ThemeSync />
      {children}
    </div>
  );
}
