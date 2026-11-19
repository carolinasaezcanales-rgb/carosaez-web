"use client";

import { AlertTriangle, CheckCheck, ExternalLink, Loader2, PackageCheck, Printer, Tag, Truck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { carrierLabel } from "@/components/admin/status";
import { useRunner } from "@/components/admin/orders/order-actions";
import { TrackingPanel } from "@/components/admin/orders/tracking-panel";
import { Badge, StatusBadge } from "@/components/admin/ui/badge";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import { DataTable, type Column } from "@/components/admin/ui/data-table";
import { Drawer } from "@/components/admin/ui/drawer";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { Checkbox, FormField, TextInput } from "@/components/admin/ui/fields";
import { DateTime } from "@/components/admin/ui/money";
import { changeOrderStatus, createOrderShipment } from "@/server/admin/order-actions";
import type { OrderStatus } from "@/server/types";
import { generateLabel, labelsPdfHref } from "./api";
import { BatchLabelDialog } from "./batch-dialog";
import { printPdf } from "./shipping-panel";

export type ShipRow = {
  orderNumber: string;
  status: OrderStatus;
  createdAt: string;
  customerName: string;
  comuna: string;
  region: string;
  carrier: string;
  service: string;
  tracking: string;
  trackingUrl?: string;
  labelUrl?: string;
  simulated: boolean;
  shippedAt?: string;
  /** Chilexpress: la etiqueta se genera desde la tienda. */
  chilexpress: boolean;
  /** Estado de la etiqueta: lista, pendiente (falta generarla), con error o no aplica. */
  label: "ready" | "pending" | "error" | "na";
  labelPath?: string;
  labelError?: string;
  incident: boolean;
  certificate?: string;
};

function GenerateLabel({ row }: { row: ShipRow }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="gold"
      size="sm"
      className="h-9 px-4 max-sm:px-3"
      disabled={busy}
      aria-label={`Generar etiqueta ${row.orderNumber}`}
      onClick={async () => {
        setBusy(true);
        const res = await generateLabel(row.orderNumber);
        setBusy(false);
        if (res.ok) {
          toast.success(`Etiqueta de ${row.orderNumber} lista.`);
          router.refresh();
        } else toast.error(res.error, { duration: 9000 });
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Tag />} <span className="max-sm:sr-only">{busy ? "Generando…" : "Generar etiqueta"}</span>
    </Button>
  );
}

function CreateShipment({ row }: { row: ShipRow }) {
  const run = useRunner();
  const own = row.carrier === "retiro" || row.carrier === "propio";
  const hasLabel = row.label === "ready";
  const [tracking, setTracking] = useState("");
  const [markShipped, setMarkShipped] = useState(true);
  return (
    <ConfirmDialog
      trigger={
        <Button variant="gold" size="sm" className="h-9 px-4 max-sm:px-3" aria-label={`Crear envío ${row.orderNumber}`}>
          <Truck /> <span className="max-sm:sr-only">{own ? "Despachar" : hasLabel ? "Marcar enviado" : "Crear envío"}</span>
        </Button>
      }
      title={`${own ? "Registrar despacho" : "Crear envío"} · ${row.orderNumber}`}
      description={
        own
          ? `${carrierLabel[row.carrier]}: no se usa transportista externo.`
          : hasLabel
            ? "La etiqueta ya está generada. Se marca como enviado y se avisa a la clienta."
            : `${carrierLabel[row.carrier] ?? row.carrier} · ${row.service}. Sin credenciales del transportista se crea un envío simulado.`
      }
      confirmLabel={markShipped ? "Crear y marcar enviado" : "Crear envío"}
      onConfirm={() => run(() => createOrderShipment(row.orderNumber, { manualTracking: tracking, markShipped }))}
    >
      <div className="space-y-4">
        {!own && !hasLabel && (
          <FormField label="N.º de seguimiento manual (opcional)" htmlFor={`trk-${row.orderNumber}`} hint="Si ya hiciste la etiqueta en el sitio del transportista.">
            <TextInput id={`trk-${row.orderNumber}`} value={tracking} onChange={(e) => setTracking(e.target.value)} />
          </FormField>
        )}
        <Checkbox label="Marcar como enviado y avisar a la clienta" checked={markShipped} onChange={(e) => setMarkShipped(e.target.checked)} />
      </div>
    </ConfirmDialog>
  );
}

function Delivered({ row }: { row: ShipRow }) {
  const run = useRunner();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" size="sm" className="h-9 px-4 max-sm:px-3" aria-label={`Marcar ${row.orderNumber} entregado`}>
          <CheckCheck /> <span className="max-sm:sr-only">Entregado</span>
        </Button>
      }
      title={`Marcar ${row.orderNumber} como entregado`}
      description="Se enviará a la clienta el aviso de entrega."
      confirmLabel="Marcar entregado"
      onConfirm={() => run(() => changeOrderStatus(row.orderNumber, "delivered"))}
    />
  );
}

function TrackingDrawer({ row }: { row: ShipRow }) {
  const [open, setOpen] = useState(false);
  return (
    <Drawer
      open={open}
      onOpenChange={setOpen}
      title={`Seguimiento ${row.tracking}`}
      description={`${carrierLabel[row.carrier] ?? row.carrier} · ${row.orderNumber}`}
      trigger={
        <Button variant="ghost" size="sm" className="h-9 px-3">
          Seguimiento
        </Button>
      }
    >
      <div className="space-y-4 p-5">
        {row.trackingUrl && !row.simulated && (
          <a href={row.trackingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[0.8125rem] text-bronze underline-offset-4 hover:underline">
            Abrir en el sitio del transportista <ExternalLink className="size-3.5" strokeWidth={1.4} />
          </a>
        )}
        <TrackingPanel orderNumber={row.orderNumber} />
      </div>
    </Drawer>
  );
}

function LabelCell({ row }: { row: ShipRow }) {
  if (row.label === "na") return <span className="text-taupe">—</span>;
  if (row.label === "ready") {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <Badge tone="gold">Lista</Badge>
        {row.certificate && <span className="tnum text-[0.6875rem] text-taupe" title={`Retiro N° ${row.certificate}`}>Retiro ·{row.certificate.slice(-4)}</span>}
      </span>
    );
  }
  if (row.label === "error") {
    return (
      <span className="inline-flex items-center gap-1.5" title={row.labelError}>
        <Badge tone="bad">
          <AlertTriangle className="size-3" strokeWidth={1.6} /> Error
        </Badge>
      </span>
    );
  }
  return <Badge tone="warn">Pendiente</Badge>;
}

const columns: Column<ShipRow>[] = [
  {
    key: "orderNumber",
    header: "Pedido",
    sortValue: (r) => r.orderNumber,
    cell: (r) => (
      <div>
        <Link href={`/admin/pedidos/${r.orderNumber}`} className="font-medium whitespace-nowrap text-ink underline-offset-4 hover:text-bronze hover:underline">
          {r.orderNumber}
        </Link>
        <p className="max-w-28 truncate text-[0.6875rem] text-taupe md:hidden">{r.comuna}</p>
      </div>
    ),
  },
  { key: "createdAt", header: "Pedido el", hideBelow: "xl", sortValue: (r) => r.createdAt, cell: (r) => <DateTime value={r.createdAt} variant="dateShort" className="text-taupe" /> },
  {
    key: "destino",
    header: "Destino",
    hideBelow: "md",
    sortValue: (r) => r.comuna,
    cell: (r) => (
      <div className="min-w-0">
        <p className="truncate">{r.customerName}</p>
        <p className="truncate text-[0.6875rem] text-taupe">{r.comuna}, {r.region}{!r.chilexpress && ` · ${carrierLabel[r.carrier] ?? r.carrier}`}</p>
      </div>
    ),
  },
  {
    key: "label",
    header: "Etiqueta",
    sortValue: (r) => r.label,
    cell: (r) => <LabelCell row={r} />,
  },
  {
    key: "status",
    header: "Estado",
    sortValue: (r) => r.status,
    cell: (r) => (
      <div className="flex flex-col items-start gap-1">
        <StatusBadge status={r.status} />
        {r.incident && <Badge tone="bad">Incidencia</Badge>}
      </div>
    ),
  },
  {
    key: "tracking",
    header: "Seguimiento",
    hideBelow: "xl",
    sortValue: (r) => r.tracking,
    cell: (r) =>
      r.tracking ? (
        <span className="inline-flex items-center gap-2">
          <span className="tnum">{r.tracking}</span>
          {r.simulated && <Badge tone="warn" dot={false}>Simulado</Badge>}
        </span>
      ) : (
        <span className="text-taupe">—</span>
      ),
  },
  {
    key: "actions",
    header: "Acciones",
    srHeader: "",
    align: "right",
    cell: (r) => (
      <div className="flex items-center justify-end gap-1.5">
        {(r.labelPath ?? r.labelUrl) && (
          <>
            <a href={r.labelPath ?? r.labelUrl} target="_blank" rel="noreferrer" aria-label={`Abrir etiqueta de ${r.orderNumber}`} title="Abrir etiqueta" className="inline-flex size-9 items-center justify-center rounded-[2px] text-bronze transition-colors hover:bg-sand">
              <Tag className="size-4" strokeWidth={1.3} />
            </a>
            {r.labelPath && (
              <button type="button" onClick={() => printPdf(r.labelPath!)} aria-label={`Imprimir etiqueta de ${r.orderNumber}`} title="Imprimir etiqueta" className="inline-flex size-9 items-center justify-center rounded-[2px] text-bronze transition-colors hover:bg-sand">
                <Printer className="size-4" strokeWidth={1.3} />
              </button>
            )}
          </>
        )}
        {(r.status === "paid" || r.status === "preparing") && r.chilexpress && r.label !== "ready" && <GenerateLabel row={r} />}
        {(r.status === "paid" || r.status === "preparing") && (!r.chilexpress || r.label === "ready") && <CreateShipment row={r} />}
        {r.status === "shipped" && r.tracking && <TrackingDrawer row={r} />}
        {r.status === "shipped" && <Delivered row={r} />}
      </div>
    ),
  },
];

function BulkBar({ selected }: { selected: ShipRow[] }) {
  const withLabel = selected.filter((r) => r.labelPath);
  const missing = selected.filter((r) => r.chilexpress && r.label !== "ready" && (r.status === "paid" || r.status === "preparing"));
  const withoutLabel = selected.length - withLabel.length;
  return (
    <>
      <a
        href={withLabel.length ? labelsPdfHref(withLabel.map((r) => r.orderNumber)) : undefined}
        target="_blank"
        rel="noreferrer"
        aria-disabled={withLabel.length === 0}
        onClick={(e) => {
          if (withLabel.length === 0) e.preventDefault();
        }}
        className={`inline-flex h-9 items-center gap-2 rounded-[2px] bg-ink px-4 text-[0.625rem] font-medium tracking-[0.2em] text-cream uppercase transition-colors hover:bg-bronze ${withLabel.length === 0 ? "pointer-events-none opacity-45" : ""}`}
      >
        <Printer className="size-3.5" /> Imprimir etiquetas seleccionadas ({withLabel.length})
      </a>
      {missing.length > 0 && (
        <BatchLabelDialog
          orders={missing.map((r) => r.orderNumber)}
          trigger={
            <Button variant="gold" size="sm" className="h-9">
              <PackageCheck /> Generar las {missing.length} que faltan
            </Button>
          }
        />
      )}
      {withoutLabel > 0 && <span className="text-[0.75rem] text-taupe">{withoutLabel} sin etiqueta no se incluye{withoutLabel === 1 ? "" : "n"} en el PDF.</span>}
    </>
  );
}

const emptyText: Record<string, { title: string; description?: string }> = {
  "por-generar": { title: "No hay etiquetas por generar", description: "Los pedidos pagados con Chilexpress aparecerán aquí hasta que se genere su etiqueta." },
  listas: { title: "No hay etiquetas listas para despachar", description: "Aquí quedan los pedidos con etiqueta, esperando que el conductor los retire." },
  "en-camino": { title: "No hay envíos en camino" },
  entregados: { title: "Sin entregas recientes" },
  incidencias: { title: "Sin incidencias", description: "Si Chilexpress informa un problema con un paquete, lo verás aquí." },
  otros: { title: "No hay otros pedidos por despachar", description: "Retiro coordinado, Blue Express y reparto propio." },
};

export function ShipmentsTable({ rows, view }: { rows: ShipRow[]; view: string }) {
  const e = emptyText[view] ?? { title: "Sin envíos" };
  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(r) => r.orderNumber}
      caption="Envíos"
      pageSize={20}
      bulkActions={(selected) => <BulkBar selected={selected} />}
      defaultSort={{ key: "createdAt", dir: view === "por-generar" || view === "listas" || view === "otros" ? "asc" : "desc" }}
      empty={<EmptyState icon={Truck} title={e.title} description={e.description} />}
    />
  );
}
