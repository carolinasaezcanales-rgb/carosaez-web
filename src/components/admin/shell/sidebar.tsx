"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Monogram } from "@/components/brand/logo";
import { adminNav, isActive } from "@/components/admin/nav";
import { cn } from "@/lib/utils";

/** Lista de navegación (barra lateral de escritorio y cajón móvil). */
export function NavList({
  collapsed = false,
  onNavigate,
  badges,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
  badges?: Record<string, number>;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label="Administración" className="adm-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4" data-lenis-prevent>
      {adminNav.map((group) => (
        <div key={group.label} className="mb-5 last:mb-0">
          <p
            className={cn(
              "eyebrow mb-1.5 px-2.5 text-[0.5625rem] text-taupe/80",
              collapsed && "sr-only",
            )}
          >
            {group.label}
          </p>
          {collapsed && <div aria-hidden className="mx-2 mb-2 border-t border-line first:hidden" />}
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActive(item, pathname);
              const count = badges?.[item.href];
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "group relative flex h-10 items-center gap-3 rounded-[2px] px-2.5 text-[0.8125rem] transition-colors",
                      collapsed && "justify-center px-0",
                      active
                        ? "bg-sand text-ink before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-gold-deep"
                        : "text-taupe hover:bg-sand/60 hover:text-ink",
                    )}
                  >
                    <item.icon className={cn("size-[1.0625rem] shrink-0", active ? "text-bronze" : "text-taupe group-hover:text-bronze")} strokeWidth={1.25} />
                    <span className={cn("truncate", collapsed && "sr-only")}>{item.label}</span>
                    {count ? (
                      <span
                        className={cn(
                          "tnum ml-auto rounded-full bg-gold px-1.5 text-[0.625rem] font-medium text-ink",
                          collapsed && "absolute top-1 right-1.5 ml-0 min-w-4 px-1 text-center",
                        )}
                      >
                        <span className="sr-only">Pendientes: </span>
                        {count}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function SidebarBrand({ collapsed }: { collapsed?: boolean }) {
  return (
    <Link href="/admin" className="flex h-16 shrink-0 items-center gap-3 border-b border-line px-5" aria-label="Panel de administración">
      <Monogram className="text-[1.6rem]" />
      {!collapsed && (
        <span className="leading-tight">
          <span className="block font-serif text-[1.0625rem] text-ink">Caro Sáez</span>
          <span className="eyebrow block text-[0.5rem] text-taupe">Administración</span>
        </span>
      )}
    </Link>
  );
}

export function SidebarFooter({ collapsed }: { collapsed?: boolean }) {
  return (
    <a
      href="/"
      target="_blank"
      rel="noreferrer"
      className={cn(
        "m-3 flex h-10 items-center gap-3 rounded-[2px] border border-line px-2.5 text-[0.8125rem] text-taupe transition-colors hover:border-beige hover:text-ink",
        collapsed && "justify-center px-0",
      )}
      title="Ver la tienda"
    >
      <ExternalLink className="size-4 shrink-0" strokeWidth={1.25} />
      <span className={cn(collapsed && "sr-only")}>Ver la tienda</span>
    </a>
  );
}
