"use client";

import { Download, Users } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/admin/ui/badge";
import { DataTable, type Column } from "@/components/admin/ui/data-table";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { formatDate } from "@/components/admin/ui/format";
import { DateTime, Money } from "@/components/admin/ui/money";
import { downloadCsv } from "@/components/admin/orders/csv";
import { StatCard } from "@/components/admin/ui/stat-card";
import { cn } from "@/lib/utils";

export type CustomerRow = {
  email: string;
  name: string;
  phone: string;
  orders: number;
  spent: number;
  createdAt: string;
  lastLoginAt?: string;
  marketing: boolean;
  city: string;
  /** Cómo se creó la cuenta (bienvenida = modal con código OTP). */
  source?: "bienvenida" | "checkout" | "registro" | "admin";
};

const sourceLabel: Record<NonNullable<CustomerRow["source"]>, string> = { bienvenida: "Modal de bienvenida", checkout: "Checkout", registro: "Registro", admin: "Admin" };
const filters = [
  { key: "all", label: "Todas" },
  { key: "bienvenida", label: "Modal de bienvenida" },
  { key: "newsletter", label: "Con newsletter" },
  { key: "buyers", label: "Con compra" },
  { key: "nobuy", label: "Sin compra" },
] as const;
type FilterKey = (typeof filters)[number]["key"];
const match = (r: CustomerRow, f: FilterKey) => (f === "all" ? true : f === "bienvenida" ? r.source === "bienvenida" : f === "newsletter" ? r.marketing : f === "buyers" ? r.orders > 0 : r.orders === 0);

const columns: Column<CustomerRow>[] = [
  {
    key: "name",
    header: "Cliente",
    sortValue: (r) => (r.name || r.email).toLowerCase(),
    cell: (r) => (
      <Link href={`/admin/clientes/${encodeURIComponent(r.email)}`} className="block min-w-0">
        <p className="truncate font-medium text-ink hover:text-bronze">{r.name || "Sin nombre"}</p>
        <p className="truncate text-[0.6875rem] text-taupe">{r.email}</p>
      </Link>
    ),
  },
  { key: "phone", header: "Teléfono", hideBelow: "lg", sortValue: (r) => r.phone, cell: (r) => <span className="text-taupe">{r.phone || "—"}</span> },
  { key: "city", header: "Comuna", hideBelow: "xl", sortValue: (r) => r.city, cell: (r) => <span className="text-taupe">{r.city || "—"}</span> },
  { key: "orders", header: "Pedidos", align: "right", hideBelow: "sm", sortValue: (r) => r.orders, cell: (r) => <span className="tnum">{r.orders}</span> },
  { key: "spent", header: "Gasto total", align: "right", sortValue: (r) => r.spent, cell: (r) => <Money value={r.spent} className="font-medium" /> },
  { key: "createdAt", header: "Registro", hideBelow: "md", sortValue: (r) => r.createdAt, cell: (r) => <DateTime value={r.createdAt} variant="date" className="text-taupe" /> },
  {
    key: "source",
    header: "Origen",
    hideBelow: "md",
    sortValue: (r) => r.source ?? "",
    cell: (r) => (r.source ? <Badge tone={r.source === "bienvenida" ? "ok" : "neutral"}>{sourceLabel[r.source]}</Badge> : <span className="text-taupe">—</span>),
  },
  {
    key: "marketing",
    header: "Newsletter",
    hideBelow: "lg",
    sortValue: (r) => Number(r.marketing),
    cell: (r) => (r.marketing ? <Badge tone="ok">Suscrita</Badge> : <Badge tone="neutral">No</Badge>),
  },
];

export function CustomersTable({ rows: all, filtered }: { rows: CustomerRow[]; filtered: boolean }) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const rows = useMemo(() => all.filter((r) => match(r, filter)), [all, filter]);
  const totals = useMemo(() => ({ all: all.length, modal: all.filter((r) => r.source === "bienvenida").length, news: all.filter((r) => r.marketing).length, buyers: all.filter((r) => r.orders > 0).length }), [all]);
  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Cuentas creadas" value={totals.all} hint="Con correo verificado por código" />
        <StatCard label="Desde el modal" value={totals.modal} hint={totals.all ? `${Math.round((totals.modal / totals.all) * 100)} % de las cuentas` : "Aún sin datos"} />
        <StatCard label="Con newsletter" value={totals.news} hint="Suscritas y activas" />
        <StatCard label="Con compra" value={totals.buyers} hint={totals.all ? `${Math.round((totals.buyers / totals.all) * 100)} % de conversión` : "Aún sin datos"} />
      </div>
      <div role="group" aria-label="Filtrar clientes" className="mb-3 flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            aria-pressed={filter === f.key}
            className={cn("h-8 rounded-full border px-3.5 text-[0.75rem] transition-colors", filter === f.key ? "border-ink bg-ink text-cream" : "border-line bg-ivory text-taupe hover:border-ink/40 hover:text-ink")}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-[0.75rem] text-taupe" aria-live="polite">
          {rows.length} cliente{rows.length === 1 ? "" : "s"}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="h-9"
          disabled={rows.length === 0}
          onClick={() =>
            downloadCsv(
              `clientes-${new Date().toISOString().slice(0, 10)}.csv`,
              ["Correo", "Nombre", "Teléfono", "Comuna", "Pedidos", "Gasto total", "Registro", "Origen", "Newsletter"],
              rows.map((r) => [r.email, r.name, r.phone, r.city, r.orders, r.spent, formatDate(r.createdAt, "date"), r.source ? sourceLabel[r.source] : "", r.marketing ? "Sí" : "No"]),
            )
          }
        >
          <Download /> Exportar CSV
        </Button>
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.email}
        caption="Clientes"
        rowHref={(r) => `/admin/clientes/${encodeURIComponent(r.email)}`}
        defaultSort={{ key: "createdAt", dir: "desc" }}
        empty={
          <EmptyState
            icon={Users}
            title={filtered ? "Sin clientes con esa búsqueda" : "Aún no hay clientes"}
            description={filtered ? "Revisa el nombre o el correo." : "Los clientes aparecen al comprar o crear su cuenta."}
          />
        }
      />
    </>
  );
}
