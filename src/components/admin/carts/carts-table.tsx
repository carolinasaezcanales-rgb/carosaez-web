"use client";

import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/admin/ui/badge";
import { DataTable, type Column } from "@/components/admin/ui/data-table";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { formatDate } from "@/components/admin/ui/format";
import { DateTime, Money } from "@/components/admin/ui/money";
import type { Tone } from "@/components/admin/status";
import type { CartStatus } from "@/server/carts/rules";
import type { CartRow } from "@/server/admin/carts";

const statusMeta: Record<CartStatus, { label: string; tone: Tone }> = {
  active: { label: "Activo", tone: "neutral" },
  abandoned: { label: "Abandonado", tone: "warn" },
  reminded1: { label: "Recordado 1", tone: "info" },
  reminded2: { label: "Recordado 2", tone: "info" },
  recovered: { label: "Recuperado", tone: "ok" },
};

const columns: Column<CartRow>[] = [
  {
    key: "customer",
    header: "Clienta",
    sortValue: (r) => (r.name || r.email).toLowerCase(),
    cell: (r) => (
      <Link href={`/admin/clientes/${encodeURIComponent(r.email)}`} className="block min-w-0">
        <p className="truncate font-medium text-ink hover:text-bronze">{r.name || "Sin nombre"}</p>
        <p className="truncate text-[0.6875rem] text-taupe">{r.email}</p>
      </Link>
    ),
  },
  {
    key: "items",
    header: "Productos",
    hideBelow: "md",
    cell: (r) => (
      <div className="flex items-center gap-2">
        <ul className="flex -space-x-1.5" aria-label={r.items.map((i) => `${i.name} x${i.quantity}`).join(", ")}>
          {r.items.slice(0, 4).map((i, idx) => (
            <li key={idx} title={`${i.name}${i.option ? ` (${i.option})` : ""} × ${i.quantity}`} className="size-9 overflow-hidden rounded-[2px] border border-ivory bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {i.thumb ? <img src={i.thumb} alt="" loading="lazy" className="size-full object-cover" /> : <span className="flex size-full items-center justify-center text-[0.625rem] text-taupe">{i.name.slice(0, 1)}</span>}
            </li>
          ))}
        </ul>
        <span className="min-w-0 text-[0.75rem] text-taupe">
          <span className="line-clamp-1 text-ink">{r.items[0]?.name}</span>
          {r.items.length > 1 ? `y ${r.items.length - 1} más` : `${r.itemCount} unidad${r.itemCount === 1 ? "" : "es"}`}
        </span>
      </div>
    ),
  },
  { key: "total", header: "Total", align: "right", sortValue: (r) => r.total, cell: (r) => <Money value={r.total} className="font-medium" /> },
  {
    key: "updatedAt",
    header: "Última actividad",
    sortValue: (r) => r.updatedAt,
    cell: (r) => (
      <span className="block">
        <span className="text-ink">{r.ago}</span>
        <DateTime value={r.updatedAt} className="block text-[0.6875rem] text-taupe" />
      </span>
    ),
  },
  {
    key: "reminders",
    header: "Recordatorios",
    align: "right",
    hideBelow: "sm",
    sortValue: (r) => r.reminders.length,
    cell: (r) =>
      r.reminders.length ? (
        <span className="tnum" title={r.reminders.map((d) => formatDate(d)).join(" · ")}>
          {r.reminders.length} de 2
        </span>
      ) : (
        <span className="text-taupe">{r.marketing ? "—" : "Sin consentimiento"}</span>
      ),
  },
  {
    key: "status",
    header: "Estado",
    sortValue: (r) => r.status,
    cell: (r) => <Badge tone={statusMeta[r.status].tone}>{statusMeta[r.status].label}</Badge>,
  },
];

export function CartsTable({ rows }: { rows: CartRow[] }) {
  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(r) => r.email}
      caption="Carritos de clientas con sesión"
      defaultSort={{ key: "updatedAt", dir: "desc" }}
      empty={
        <EmptyState
          icon={ShoppingBag}
          title="Aún no hay carritos guardados"
          description="Cuando una clienta con sesión iniciada deje joyas en su bolsa, la verás aquí y le escribiremos para recordárselo."
        />
      }
    />
  );
}
