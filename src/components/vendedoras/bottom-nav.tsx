"use client";

import { CircleHelp, House, Link2, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const base = "/vendedoras/panel";

const tabs = [
  { href: base, label: "Inicio", icon: House, match: [base, `${base}/ventas`, `${base}/perfil`], exact: true },
  { href: `${base}/enlaces`, label: "Mis enlaces", icon: Link2, match: [`${base}/enlaces`, `${base}/catalogo`] },
  { href: `${base}/monedero`, label: "Monedero", icon: Wallet, match: [`${base}/monedero`, `${base}/cuentas`] },
  { href: `${base}/ayuda`, label: "Ayuda", icon: CircleHelp, match: [`${base}/ayuda`] },
] as const;

/** Barra inferior fija de 4 pestañas, siempre visible en el panel. */
export function BottomNav() {
  const pathname = usePathname() ?? "";
  const active = (match: readonly string[]) => match.some((m) => pathname === m || (m !== base && pathname.startsWith(`${m}/`)));
  return (
    <nav aria-label="Secciones del panel" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ivory/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-2xl grid-cols-4">
        {tabs.map((tab) => {
          const on = active(tab.match);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative flex min-h-[4.25rem] flex-col items-center justify-center gap-1 px-1 text-[0.9375rem] leading-none font-medium transition-colors",
                  on ? "text-bronze" : "text-ink/75 hover:text-ink",
                )}
              >
                {on && <span aria-hidden className="absolute inset-x-5 top-0 h-[3px] rounded-b-[2px] bg-gold" />}
                <tab.icon className="size-7" strokeWidth={on ? 1.6 : 1.3} aria-hidden />
                <span>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
