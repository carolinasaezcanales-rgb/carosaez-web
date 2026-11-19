"use client";

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorNotice } from "./empty-state";
import { SkeletonTable } from "./skeleton";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Valor con el que se ordena; si falta la columna no es ordenable. */
  sortValue?: (row: T) => string | number;
  align?: "left" | "right";
  /** Oculta la columna bajo ese ancho (tablet/móvil). */
  hideBelow?: "sm" | "md" | "lg" | "xl";
  className?: string;
  /** Texto accesible si `header` es un icono. */
  srHeader?: string;
};

const hide = { sm: "max-sm:hidden", md: "max-md:hidden", lg: "max-lg:hidden", xl: "max-xl:hidden" } as const;

export type DataTableProps<T> = {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  caption: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  empty?: ReactNode;
  pageSize?: number;
  defaultSort?: { key: string; dir: "asc" | "desc" };
  /** Activa casillas de selección; recibe los elegidos para pintar acciones masivas. */
  bulkActions?: (selected: T[], clear: () => void) => ReactNode;
  rowHref?: (row: T) => string;
  rowClassName?: (row: T) => string | undefined;
  className?: string;
  /** Pie opcional (totales). */
  footer?: ReactNode;
};

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  loading,
  error,
  onRetry,
  empty,
  pageSize = 25,
  defaultSort,
  bulkActions,
  rowHref,
  rowClassName,
  className,
  footer,
}: DataTableProps<T>) {
  const router = useRouter();
  const [sort, setSort] = useState(defaultSort ?? null);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    const get = col.sortValue;
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).localeCompare(String(vb), "es", { numeric: true }) * dir;
    });
  }, [rows, columns, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages - 1);
  const slice = sorted.slice(current * pageSize, current * pageSize + pageSize);
  const selectable = Boolean(bulkActions);
  const keys = slice.map(rowKey);
  const allOnPage = keys.length > 0 && keys.every((k) => selected.has(k));
  const chosen = rows.filter((r) => selected.has(rowKey(r)));

  if (loading) return <SkeletonTable rows={Math.min(pageSize, 8)} cols={Math.min(columns.length, 6)} />;
  if (error)
    return (
      <ErrorNotice
        description={error}
        action={
          onRetry && (
            <button type="button" onClick={onRetry} className="eyebrow shrink-0 text-[0.625rem] text-bronze hover:text-ink">
              Reintentar
            </button>
          )
        }
      />
    );

  const toggleSort = (key: string) =>
    setSort((s) => (s?.key === key ? (s.dir === "asc" ? { key, dir: "desc" } : null) : { key, dir: "asc" }));

  return (
    <div className={cn("overflow-hidden rounded-[3px] border border-line bg-ivory", className)}>
      {selectable && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-sand px-4 py-2.5" role="region" aria-label="Acciones masivas">
          <p className="text-[0.8125rem] text-ink">
            <strong className="font-medium">{selected.size}</strong> seleccionado{selected.size === 1 ? "" : "s"}
          </p>
          {bulkActions!(chosen, () => setSelected(new Set()))}
          <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-[0.75rem] text-taupe underline-offset-2 hover:text-ink hover:underline">
            Quitar selección
          </button>
        </div>
      )}
      {sorted.length === 0 ? (
        (empty ?? <EmptyState title="Sin resultados" description="No hay registros que mostrar." />)
      ) : (
        <div className="adm-scroll relative overflow-x-auto">
          <table className="w-full min-w-full border-collapse text-left text-[0.8125rem]">
            <caption className="sr-only">{caption}</caption>
            <thead className="bg-cream/60">
              <tr className="border-b border-line">
                {selectable && (
                  <th scope="col" className="w-8 py-2.5 pl-3 md:w-10 md:pl-4">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todos de esta página"
                      checked={allOnPage}
                      onChange={(e) =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          keys.forEach((k) => (e.target.checked ? next.add(k) : next.delete(k)));
                          return next;
                        })
                      }
                      className="size-4 accent-[var(--color-bronze)]"
                    />
                  </th>
                )}
                {columns.map((c) => {
                  const isSorted = sort?.key === c.key;
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      aria-sort={isSorted ? (sort!.dir === "asc" ? "ascending" : "descending") : c.sortValue ? "none" : undefined}
                      className={cn(
                        "px-2.5 py-2.5 text-[0.625rem] font-medium md:px-4 tracking-[0.18em] whitespace-nowrap text-taupe uppercase",
                        c.align === "right" && "text-right",
                        c.hideBelow && hide[c.hideBelow],
                        c.className,
                      )}
                    >
                      {c.sortValue ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(c.key)}
                          className={cn(
                            "-mx-1 inline-flex items-center gap-1 rounded-[2px] px-1 uppercase tracking-[0.18em] transition-colors hover:text-ink",
                            c.align === "right" && "flex-row-reverse",
                            isSorted && "text-ink",
                          )}
                        >
                          {c.header}
                          {isSorted ? (
                            sort!.dir === "asc" ? <ArrowUp className="size-3" strokeWidth={1.6} /> : <ArrowDown className="size-3" strokeWidth={1.6} />
                          ) : (
                            <ChevronsUpDown className="size-3 opacity-50" strokeWidth={1.4} />
                          )}
                        </button>
                      ) : (
                        <>
                          {c.header}
                          {c.srHeader && <span className="sr-only">{c.srHeader}</span>}
                        </>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {slice.map((row) => {
                const key = rowKey(row);
                const href = rowHref?.(row);
                return (
                  <tr
                    key={key}
                    data-selected={selected.has(key) || undefined}
                    onClick={
                      href
                        ? (e) => {
                            if ((e.target as HTMLElement).closest("a,button,input,label,select,textarea")) return;
                            if (window.getSelection()?.toString()) return;
                            router.push(href);
                          }
                        : undefined
                    }
                    className={cn(
                      "border-b border-line/70 transition-colors last:border-0 hover:bg-cream/70 data-[selected]:bg-sand/70",
                      href && "cursor-pointer",
                      rowClassName?.(row),
                    )}
                  >
                    {selectable && (
                      <td className="w-8 py-3 pl-3 md:w-10 md:pl-4">
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar ${key}`}
                          checked={selected.has(key)}
                          onChange={(e) =>
                            setSelected((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(key);
                              else next.delete(key);
                              return next;
                            })
                          }
                          className="size-4 accent-[var(--color-bronze)]"
                        />
                      </td>
                    )}
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={cn(
                          "px-2.5 py-3 align-middle text-ink md:px-4",
                          c.align === "right" && "text-right",
                          c.hideBelow && hide[c.hideBelow],
                          c.className,
                        )}
                      >
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
            {footer}
          </table>
        </div>
      )}
      {sorted.length > pageSize && (
        <nav aria-label="Paginación" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[0.75rem] text-taupe">
          <p className="tnum">
            {current * pageSize + 1}–{Math.min(sorted.length, (current + 1) * pageSize)} de {sorted.length}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage(Math.max(0, current - 1))}
              disabled={current === 0}
              aria-label="Página anterior"
              className="inline-flex size-8 items-center justify-center rounded-[2px] border border-line text-ink transition-colors hover:bg-sand disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <ChevronLeft className="size-4" strokeWidth={1.4} />
            </button>
            <span className="tnum px-2">
              {current + 1} / {pages}
            </span>
            <button
              type="button"
              onClick={() => setPage(Math.min(pages - 1, current + 1))}
              disabled={current >= pages - 1}
              aria-label="Página siguiente"
              className="inline-flex size-8 items-center justify-center rounded-[2px] border border-line text-ink transition-colors hover:bg-sand disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <ChevronRight className="size-4" strokeWidth={1.4} />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
