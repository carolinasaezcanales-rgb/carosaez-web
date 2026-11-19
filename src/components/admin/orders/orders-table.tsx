"use client";

import { Download, PackageCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { carrierLabel, paymentLabel } from "@/components/admin/status";
import { StatusBadge } from "@/components/admin/ui/badge";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import { DataTable, type Column } from "@/components/admin/ui/data-table";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { formatDate } from "@/components/admin/ui/format";
import { DateTime, Money } from "@/components/admin/ui/money";
import { Package } from "lucide-react";
import { bulkSetPreparing } from "@/server/admin/order-actions";
import { downloadCsv } from "./csv";
import type { OrderRow } from "./types";

const csvHeaders = [
  "Pedido", "Fecha", "Estado", "Cliente", "Correo", "Teléfono", "Región", "Comuna", "Dirección",
  "Productos", "Subtotal", "Descuento", "Envío", "Total", "Pago", "Transportista", "Seguimiento",
];
const csvRow = (r: OrderRow) => [
  r.orderNumber, formatDate(r.createdAt), r.status, r.customerName, r.email, r.phone, r.region, r.comuna,
  r.address, r.itemsText, r.subtotal, r.discount, r.shipping, r.total, paymentLabel[r.payment] ?? r.payment,
  carrierLabel[r.carrier] ?? r.carrier, r.tracking,
];

export function exportOrders(rows: OrderRow[], name = "pedidos") {
  downloadCsv(`${name}-${new Date().toISOString().slice(0, 10)}.csv`, csvHeaders, rows.map(csvRow));
}

const columns: Column<OrderRow>[] = [
  {
    key: "orderNumber",
    header: "Pedido",
    sortValue: (r) => r.orderNumber,
    cell: (r) => (
      <div>
        <Link href={`/admin/pedidos/${r.orderNumber}`} className="font-medium whitespace-nowrap text-ink underline-offset-4 hover:text-bronze hover:underline">
          {r.orderNumber}
        </Link>
        <p className="max-w-28 truncate text-[0.6875rem] text-taupe md:hidden">{r.customerName}</p>
      </div>
    ),
  },
  { key: "createdAt", header: "Fecha", hideBelow: "md", sortValue: (r) => r.createdAt, cell: (r) => <DateTime value={r.createdAt} className="text-taupe" /> },
  {
    key: "customer",
    header: "Cliente",
    hideBelow: "md",
    sortValue: (r) => r.customerName.toLowerCase(),
    cell: (r) => (
      <div className="min-w-0">
        <p className="max-w-40 truncate md:max-w-none">{r.customerName}</p>
        <p className="max-w-40 truncate text-[0.6875rem] text-taupe md:max-w-none">{r.email}</p>
      </div>
    ),
  },
  { key: "status", header: "Estado", sortValue: (r) => r.status, cell: (r) => <StatusBadge status={r.status} /> },
  {
    key: "payment",
    header: "Pago",
    hideBelow: "lg",
    sortValue: (r) => r.payment,
    cell: (r) => <span className="text-taupe">{paymentLabel[r.payment] ?? r.payment}</span>,
  },
  {
    key: "shipping",
    header: "Envío",
    hideBelow: "xl",
    sortValue: (r) => r.carrier,
    cell: (r) => (
      <div>
        <p>{carrierLabel[r.carrier] ?? r.carrier}</p>
        <p className="text-[0.6875rem] text-taupe">{r.tracking || "Sin seguimiento"}</p>
      </div>
    ),
  },
  {
    key: "items",
    header: "Uds.",
    align: "right",
    hideBelow: "md",
    sortValue: (r) => r.items,
    cell: (r) => <span className="tnum">{r.items}</span>,
  },
  { key: "total", header: "Total", align: "right", sortValue: (r) => r.total, cell: (r) => <Money value={r.total} className="font-medium" /> },
];

export function OrdersTable({ rows, filtered }: { rows: OrderRow[]; filtered: boolean }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [confirm, setConfirm] = useState<string[] | null>(null);

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-[0.75rem] text-taupe" aria-live="polite">
          {rows.length} pedido{rows.length === 1 ? "" : "s"}
        </p>
        <Button variant="outline" size="sm" className="h-9" disabled={rows.length === 0} onClick={() => exportOrders(rows)}>
          <Download /> Exportar CSV
        </Button>
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.orderNumber}
        caption="Pedidos"
        rowHref={(r) => `/admin/pedidos/${r.orderNumber}`}
        defaultSort={{ key: "createdAt", dir: "desc" }}
        pageSize={25}
        empty={
          <EmptyState
            icon={Package}
            title={filtered ? "Sin pedidos con estos filtros" : "Aún no hay pedidos"}
            description={filtered ? "Prueba con otro estado, rango de fechas o búsqueda." : "Cuando alguien compre, el pedido aparecerá aquí."}
          />
        }
        bulkActions={(selected) => (
          <>
            <Button
              size="sm"
              variant="outline"
              className="h-9"
              onClick={() => setConfirm(selected.filter((s) => s.status === "paid").map((s) => s.orderNumber))}
              disabled={!selected.some((s) => s.status === "paid")}
            >
              <PackageCheck /> Marcar preparando
            </Button>
            <Button size="sm" variant="outline" className="h-9" onClick={() => exportOrders(selected, "pedidos-seleccion")}>
              <Download /> Exportar selección
            </Button>
          </>
        )}
      />
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Marcar como preparando"
        description={`Se pasarán ${confirm?.length ?? 0} pedido(s) pagados a «Preparando». Los que no estén pagados se omiten.`}
        confirmLabel="Marcar preparando"
        onConfirm={async () => {
          const res = await bulkSetPreparing(confirm ?? []);
          if (res.ok) {
            toast.success(res.message);
            if (res.warning) toast.warning(res.warning);
            start(() => router.refresh());
          } else toast.error(res.error ?? "No se pudo actualizar.");
          return res.ok;
        }}
      />
    </>
  );
}
