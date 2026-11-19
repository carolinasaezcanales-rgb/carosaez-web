"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Cambia parámetros de la URL conservando el resto y reiniciando la página. */
export function useQueryParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const set = (updates: Record<string, string | null | undefined>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === undefined || v === "") next.delete(k);
      else next.set(k, v);
    }
    next.delete("page");
    const qs = next.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  return { params, set, pending, pathname, clear: () => start(() => router.replace(pathname, { scroll: false })) };
}

const controlBase =
  "h-10 rounded-[2px] border border-line bg-ivory text-[0.8125rem] text-ink transition-colors hover:border-beige focus:border-gold-deep focus:outline-none";

/** Contenedor de filtros (debe ir dentro de <Suspense>: usa useSearchParams). */
export function FilterBar({ children, className }: { children: ReactNode; className?: string }) {
  const { params, clear, pending } = useQueryParams();
  const active = [...params.keys()].some((k) => k !== "page" && k !== "sort" && k !== "dir");
  return (
    <div
      role="search"
      aria-busy={pending}
      className={cn("mb-4 flex flex-wrap items-end gap-2.5", pending && "opacity-80", className)}
    >
      {children}
      {active && (
        <button
          type="button"
          onClick={clear}
          className="inline-flex h-10 items-center gap-1.5 px-2 text-[0.75rem] text-taupe transition-colors hover:text-ink"
        >
          <X className="size-3.5" strokeWidth={1.4} /> Limpiar
        </button>
      )}
    </div>
  );
}

export function SearchFilter({
  param = "q",
  placeholder = "Buscar…",
  label = "Buscar",
  className,
}: {
  param?: string;
  placeholder?: string;
  label?: string;
  className?: string;
}) {
  const { params, set } = useQueryParams();
  const urlValue = params.get(param) ?? "";
  const [value, setValue] = useState(urlValue);
  const lastUrl = useRef(urlValue);
  useEffect(() => {
    if (urlValue !== lastUrl.current) {
      lastUrl.current = urlValue;
      setValue(urlValue);
    }
  }, [urlValue]);
  useEffect(() => {
    if (value === lastUrl.current) return;
    const t = setTimeout(() => {
      lastUrl.current = value;
      set({ [param]: value.trim() || null });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <label className={cn("relative block min-w-52 flex-1 sm:max-w-sm", className)}>
      <span className="sr-only">{label}</span>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-taupe" strokeWidth={1.3} />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className={cn(controlBase, "w-full pr-3 pl-9 placeholder:text-taupe/60")}
      />
    </label>
  );
}

export function SelectFilter({
  param,
  label,
  options,
  allLabel = "Todos",
}: {
  param: string;
  label: string;
  options: { value: string; label: string }[];
  allLabel?: string;
}) {
  const { params, set } = useQueryParams();
  return (
    <label className="block">
      <span className="eyebrow mb-1 block text-[0.5625rem] text-taupe">{label}</span>
      <select
        value={params.get(param) ?? ""}
        onChange={(e) => set({ [param]: e.target.value || null })}
        className={cn(controlBase, "min-w-36 px-3")}
      >
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function DateRangeFilter({ fromParam = "desde", toParam = "hasta" }: { fromParam?: string; toParam?: string }) {
  const { params, set } = useQueryParams();
  return (
    <div className="flex items-end gap-2">
      <label className="block">
        <span className="eyebrow mb-1 block text-[0.5625rem] text-taupe">Desde</span>
        <input type="date" value={params.get(fromParam) ?? ""} max={params.get(toParam) ?? undefined} onChange={(e) => set({ [fromParam]: e.target.value || null })} className={cn(controlBase, "px-3")} />
      </label>
      <label className="block">
        <span className="eyebrow mb-1 block text-[0.5625rem] text-taupe">Hasta</span>
        <input type="date" value={params.get(toParam) ?? ""} min={params.get(fromParam) ?? undefined} onChange={(e) => set({ [toParam]: e.target.value || null })} className={cn(controlBase, "px-3")} />
      </label>
    </div>
  );
}
