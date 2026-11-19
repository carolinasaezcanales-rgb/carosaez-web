"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSignOut } from "@/components/account/use-sign-out";
import { cn } from "@/lib/utils";

const items = [
  { href: "/cuenta", label: "Resumen" },
  { href: "/cuenta/pedidos", label: "Pedidos" },
  { href: "/cuenta/direcciones", label: "Direcciones" },
  { href: "/cuenta/datos", label: "Mis datos" },
];

export function AccountNav() {
  const pathname = usePathname();
  const { signOut, pending } = useSignOut();
  const active = (href: string) => (href === "/cuenta" ? pathname === "/cuenta" : pathname.startsWith(href));

  return (
    <div className="flex items-end justify-between gap-6 border-b border-line">
      <nav aria-label="Mi cuenta" className="no-scrollbar -mb-px flex gap-5 sm:gap-7 overflow-x-auto">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active(item.href) ? "page" : undefined}
            className={cn(
              "eyebrow border-b py-4 text-[0.6875rem] whitespace-nowrap transition-colors",
              active(item.href) ? "border-gold text-ink" : "border-transparent text-taupe hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <button
        type="button"
        onClick={signOut}
        disabled={pending}
        className="eyebrow hidden shrink-0 pb-4 text-[0.625rem] text-taupe transition-colors hover:text-bronze disabled:opacity-50 sm:block"
      >
        {pending ? "Saliendo…" : "Salir"}
      </button>
    </div>
  );
}
