"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef } from "react";

/** Busca un pedido por número (CS-XXXXXX); si no parece número, filtra la lista de pedidos. */
export function OrderSearch() {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  return (
    <form
      role="search"
      className="relative w-full max-w-sm"
      onSubmit={(e) => {
        e.preventDefault();
        const raw = (ref.current?.value ?? "").trim();
        if (!raw) return;
        const compact = raw.toUpperCase().replace(/\s/g, "");
        const m = compact.match(/^(?:CS-?)?([0-9A-Z]{4,8})$/);
        if (m && (compact.startsWith("CS") || /\d/.test(compact))) {
          router.push(`/admin/pedidos/CS-${m[1]}`);
        } else {
          router.push(`/admin/pedidos?q=${encodeURIComponent(raw)}`);
        }
        if (ref.current) ref.current.value = "";
        ref.current?.blur();
      }}
    >
      <label className="sr-only" htmlFor="adm-order-search">
        Buscar pedido por número
      </label>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-taupe" strokeWidth={1.3} />
      <input
        id="adm-order-search"
        ref={ref}
        type="search"
        placeholder="Buscar pedido · CS-00001A"
        autoComplete="off"
        className="h-10 w-full rounded-[2px] border border-line bg-cream/60 pr-3 pl-9 text-[0.8125rem] text-ink transition-colors placeholder:text-taupe/60 hover:border-beige focus:border-gold-deep focus:bg-ivory focus:outline-none"
      />
    </form>
  );
}
