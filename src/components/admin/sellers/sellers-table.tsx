"use client";

import { Download, Handshake, X } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/admin/ui/badge";
import { DataTable, type Column } from "@/components/admin/ui/data-table";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { SearchFilter, SelectFilter, useQueryParams } from "@/components/admin/ui/filter-bar";
import { formatDate, formatInt } from "@/components/admin/ui/format";
import { DateTime, Money } from "@/components/admin/ui/money";
import { downloadCsv } from "@/components/admin/orders/csv";
import { Button } from "@/components/ui/button";
import { sellerStatusMeta } from "./labels";
import { SellerActions } from "./seller-actions";
import type { SellerRow } from "./types";

const columns: Column<SellerRow>[] = [
  {
    key: "name",
    header: "Vendedora",
    sortValue: (r) => r.name.toLowerCase(),
    cell: (r) => (
      <Link href={`/admin/revendedoras/${r.slug}`} className="block min-w-0">
        <p className="truncate font-medium text-ink hover:text-bronze">
          {r.name}
          {r.isTest && <span className="ml-2 rounded-[2px] bg-sand px-1.5 py-0.5 text-[0.625rem] font-normal text-taupe">Prueba</span>}
        </p>
        <p className="truncate text-[0.6875rem] text-taupe">{r.email}</p>
      </Link>
    ),
  },
  { key: "phone", header: "Celular", className: "max-2xl:hidden", sortValue: (r) => r.phone, cell: (r) => <span className="tnum whitespace-nowrap text-taupe">{r.phone || "—"}</span> },
  {
    key: "city",
    header: "Ciudad",
    hideBelow: "lg",
    sortValue: (r) => r.city.toLowerCase(),
    cell: (r) => (
      <span className="text-taupe">
        {r.city || "—"}
        {r.region && <span className="block text-[0.6875rem] text-taupe/80">{r.region}</span>}
      </span>
    ),
  },
  {
    key: "link",
    header: "Enlace",
    className: "max-2xl:hidden",
    cell: (r) => <span className="font-mono text-[0.6875rem] text-taupe">/r/{r.slug}</span>,
  },
  { key: "clicks", header: "Clics 30 d", align: "right", hideBelow: "md", sortValue: (r) => r.clicks30, cell: (r) => <span className="tnum">{formatInt(r.clicks30)}</span> },
  { key: "sales", header: "Ventas", align: "right", hideBelow: "sm", sortValue: (r) => r.sales, cell: (r) => <span className="tnum">{formatInt(r.sales)}</span> },
  { key: "available", header: "Disponible", align: "right", sortValue: (r) => r.available, cell: (r) => <Money value={r.available} className="font-medium" /> },
  {
    key: "activity",
    header: "Última actividad",
    className: "max-2xl:hidden",
    sortValue: (r) => r.lastActivityAt ?? "",
    cell: (r) => <DateTime value={r.lastActivityAt} variant="date" className="text-taupe" />,
  },
  {
    key: "status",
    header: "Estado",
    sortValue: (r) => r.status,
    cell: (r) => {
      const m = sellerStatusMeta[r.status];
      return <Badge tone={m.tone}>{m.label}</Badge>;
    },
  },
  {
    key: "actions",
    header: <span className="sr-only">Acciones</span>,
    cell: (r) => <SellerActions seller={r} />,
  },
];

const statusOptions = [
  { value: "active", label: "Activas" },
  { value: "pending", label: "En proceso" },
  { value: "suspended", label: "Suspendidas" },
];

/** Filtros propios de la sección: "Limpiar" solo quita búsqueda y estado (conserva la pestaña `vista`). */
export function SellerFilters() {
  const { params, set } = useQueryParams();
  const active = params.has("q") || params.has("estado");
  return (
    <div role="search" className="mb-4 flex flex-wrap items-end gap-2.5">
      <SearchFilter placeholder="Nombre, correo, celular o ciudad…" label="Buscar vendedoras" />
      <SelectFilter param="estado" label="Estado" options={statusOptions} allLabel="Todas" />
      {active && (
        <button
          type="button"
          onClick={() => set({ q: null, estado: null })}
          className="inline-flex h-10 items-center gap-1.5 px-2 text-[0.75rem] text-taupe transition-colors hover:text-ink"
        >
          <X className="size-3.5" strokeWidth={1.4} /> Limpiar
        </button>
      )}
    </div>
  );
}

export function SellersTable({ rows, filtered, total }: { rows: SellerRow[]; filtered: boolean; total: number }) {
  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-[0.75rem] text-taupe" aria-live="polite">
          {filtered ? `${rows.length} de ${total}` : rows.length} vendedora{rows.length === 1 ? "" : "s"}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="h-9"
          disabled={rows.length === 0}
          onClick={() =>
            downloadCsv(
              "vendedoras.csv",
              ["Nombre", "Correo", "Celular", "Ciudad", "Región", "Enlace", "Estado", "Clics 30 días", "Ventas", "Comisión disponible", "Por abonar", "Registro", "Última actividad"],
              rows.map((r) => [
                r.name,
                r.email,
                r.phone,
                r.city,
                r.region,
                r.link,
                sellerStatusMeta[r.status].label,
                r.clicks30,
                r.sales,
                r.available,
                r.pending,
                formatDate(r.createdAt, "date"),
                formatDate(r.lastActivityAt, "date"),
              ]),
            )
          }
        >
          <Download /> Exportar CSV
        </Button>
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.slug}
        caption="Vendedoras"
        rowHref={(r) => `/admin/revendedoras/${r.slug}`}
        defaultSort={{ key: "activity", dir: "desc" }}
        empty={
          <EmptyState
            icon={Handshake}
            title={filtered ? "Sin vendedoras con esos filtros" : "Aún no hay vendedoras"}
            description={filtered ? "Prueba con otro nombre o cambia el estado." : "Comparte el enlace privado de registro (pestaña Configuración) para invitar a las primeras."}
          />
        }
      />
    </>
  );
}
