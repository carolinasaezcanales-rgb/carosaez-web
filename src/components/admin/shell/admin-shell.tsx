"use client";

import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Suspense, useState, useSyncExternalStore, type ReactNode } from "react";
import { Drawer } from "@/components/admin/ui/drawer";
import { cn } from "@/lib/utils";
import { OrderSearch } from "./order-search";
import { NavList, SidebarBrand, SidebarFooter } from "./sidebar";
import { ThemeToggle } from "./theme";

const KEY = "cs_admin_sidebar";
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const readCollapsed = () => {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * Marco del panel: barra lateral colapsable (escritorio), cajón (móvil) y cabecera.
 * El scroll vive en <main> (el documento no se desplaza) para no depender de Lenis.
 */
export function AdminShell({
  user,
  badges,
  children,
}: {
  user: ReactNode;
  badges?: ReactNode;
  children: ReactNode;
}) {
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggle = () => {
    try {
      window.localStorage.setItem(KEY, collapsed ? "0" : "1");
    } catch {}
    listeners.forEach((l) => l());
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-cream">
      <a
        href="#contenido-admin"
        className="eyebrow sr-only z-[100] bg-ink px-4 py-3 text-cream focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Saltar al contenido
      </a>

      <aside
        className={cn(
          "no-print hidden shrink-0 flex-col border-r border-line bg-ivory transition-[width] duration-300 ease-luxe lg:flex",
          collapsed ? "w-[4.5rem]" : "w-64",
        )}
      >
        <SidebarBrand collapsed={collapsed} />
        <Suspense fallback={<div className="flex-1" />}>
          <NavList collapsed={collapsed} />
        </Suspense>
        <SidebarFooter collapsed={collapsed} />
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "Expandir barra lateral" : "Contraer barra lateral"}
          aria-expanded={!collapsed}
          className={cn(
            "mx-3 mb-3 flex h-9 items-center gap-3 rounded-[2px] px-2.5 text-[0.75rem] text-taupe transition-colors hover:bg-sand/60 hover:text-ink",
            collapsed && "justify-center px-0",
          )}
        >
          {collapsed ? <PanelLeftOpen className="size-4" strokeWidth={1.25} /> : <PanelLeftClose className="size-4" strokeWidth={1.25} />}
          <span className={cn(collapsed && "sr-only")}>Contraer</span>
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex h-16 shrink-0 items-center gap-3 border-b border-line bg-ivory/90 px-4 backdrop-blur md:px-6">
          <Drawer
            side="left"
            open={mobileOpen}
            onOpenChange={setMobileOpen}
            title="Menú de administración"
            hideHeader
            className="w-[min(86vw,18rem)]"
            trigger={
              <button
                type="button"
                aria-label="Abrir menú"
                className="-ml-1.5 inline-flex size-10 items-center justify-center rounded-[2px] text-ink transition-colors hover:bg-sand lg:hidden"
              >
                <Menu className="size-5" strokeWidth={1.3} />
              </button>
            }
          >
            <div className="flex h-full flex-col">
              <SidebarBrand />
              <Suspense fallback={<div className="flex-1" />}>
                <NavList onNavigate={() => setMobileOpen(false)} />
              </Suspense>
              <SidebarFooter />
            </div>
          </Drawer>
          <div className="min-w-0 flex-1">
            <OrderSearch />
          </div>
          <div className="flex items-center gap-1">
            {badges}
            <ThemeToggle className="inline-flex size-10 items-center justify-center rounded-[2px] text-taupe transition-colors hover:bg-sand hover:text-ink" />
            {user}
          </div>
        </header>
        <main
          id="contenido-admin"
          tabIndex={-1}
          data-lenis-prevent
          className="adm-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain focus:outline-none"
        >
          <div className="mx-auto w-full max-w-[96rem] px-4 py-6 md:px-8 md:py-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
