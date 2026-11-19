"use client";

import { Ban, Banknote, History, MousePointerClick, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { voidCommissionAction } from "@/app/admin/(panel)/revendedoras/actions";
import { Badge } from "@/components/admin/ui/badge";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import { DataTable, type Column } from "@/components/admin/ui/data-table";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { FormField, TextArea } from "@/components/admin/ui/fields";
import { DateTime, Money } from "@/components/admin/ui/money";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/admin/ui/tabs";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { accountTypeLabels, commissionStatusMeta, deviceLabels, withdrawalStatusMeta } from "./labels";
import type { AuditView, ClickView, CommissionView, WithdrawalView } from "./types";
import { useSellerAction } from "./use-seller-action";

function VoidButton({ c }: { c: CommissionView }) {
  const run = useSellerAction();
  const [reason, setReason] = useState("");
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" size="sm" className="h-8 px-3">
          <Ban /> Anular
        </Button>
      }
      title={`Anular comisión de ${c.orderNumber}`}
      destructive
      description={`Se anulará la comisión de ${formatPrice(c.amount)} y dejará de contar en el saldo de la vendedora. No se puede deshacer.`}
      confirmLabel="Anular comisión"
      cancelLabel="Volver"
      onConfirm={async () => {
        const res = await run(() => voidCommissionAction(c.orderNumber, reason));
        if (res.ok) setReason("");
        return res.ok;
      }}
    >
      <FormField label="Motivo (obligatorio)" htmlFor={`void-${c.id}`} hint="Queda registrado en la auditoría.">
        <TextArea id={`void-${c.id}`} value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-20" maxLength={300} />
      </FormField>
    </ConfirmDialog>
  );
}

const salesColumns: Column<CommissionView>[] = [
  {
    key: "order",
    header: "Pedido",
    sortValue: (r) => r.orderNumber,
    cell: (r) => (
      <Link href={`/admin/pedidos/${r.orderNumber}`} className="font-mono text-[0.75rem] text-ink hover:text-bronze">
        {r.orderNumber}
      </Link>
    ),
  },
  { key: "date", header: "Fecha", sortValue: (r) => r.createdAt, cell: (r) => <DateTime value={r.createdAt} variant="date" className="text-taupe" /> },
  { key: "base", header: "Base", align: "right", hideBelow: "sm", sortValue: (r) => r.base, cell: (r) => <Money value={r.base} /> },
  {
    key: "amount",
    header: "Comisión",
    align: "right",
    sortValue: (r) => r.amount,
    cell: (r) => (
      <span>
        <Money value={r.amount} className="font-medium" />
        <span className="block text-[0.6875rem] text-taupe">{(r.rate * 100).toLocaleString("es-CL", { maximumFractionDigits: 2 })} %</span>
      </span>
    ),
  },
  {
    key: "status",
    header: "Estado",
    sortValue: (r) => r.status,
    cell: (r) => {
      const m = commissionStatusMeta[r.status];
      return (
        <div className="flex min-w-0 flex-col items-start gap-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge tone={m.tone}>{m.label}</Badge>
            {r.flag === "autoventa" && <Badge tone="bad" dot={false}>Autoventa</Badge>}
          </span>
          {r.voidReason && <span className="max-w-56 text-[0.6875rem] leading-snug text-taupe">{r.voidReason}</span>}
        </div>
      );
    },
  },
  { key: "origin", header: "Ciudad de origen", hideBelow: "md", sortValue: (r) => r.originCity, cell: (r) => <span className="text-taupe">{r.originPlace}</span> },
  {
    key: "matched",
    header: "Atribución",
    hideBelow: "lg",
    cell: (r) => <span className="text-taupe">{r.matchedBy === "cookie" ? "Cookie" : "Misma IP"}</span>,
  },
  {
    key: "actions",
    header: <span className="sr-only">Acciones</span>,
    cell: (r) => (r.status === "pending" || r.status === "available" ? <VoidButton c={r} /> : null),
  },
];

const clickColumns: Column<ClickView>[] = [
  { key: "at", header: "Fecha", sortValue: (r) => r.sk, cell: (r) => <DateTime value={r.at} className="text-ink" /> },
  { key: "place", header: "Lugar", sortValue: (r) => r.place, cell: (r) => <span className="text-ink">{r.place}</span> },
  { key: "device", header: "Dispositivo", hideBelow: "sm", sortValue: (r) => r.device, cell: (r) => <span className="text-taupe">{deviceLabels[r.device] ?? r.device}</span> },
  { key: "product", header: "Producto", hideBelow: "md", sortValue: (r) => r.product, cell: (r) => <span className="text-taupe">{r.product || "Tienda"}</span> },
  { key: "ip", header: "IP", hideBelow: "lg", cell: (r) => <span className="tnum font-mono text-[0.75rem] text-taupe">{r.ipMasked}</span> },
  { key: "ref", header: "Origen", hideBelow: "lg", cell: (r) => <span className="block max-w-56 truncate text-taupe" title={r.referer}>{r.referer ? r.referer.replace(/^https?:\/\//, "") : "Directo"}</span> },
];

const withdrawalColumns: Column<WithdrawalView>[] = [
  { key: "id", header: "Retiro", cell: (r) => <span className="font-mono text-[0.75rem]">{r.id}</span> },
  { key: "amount", header: "Monto", align: "right", sortValue: (r) => r.amount, cell: (r) => <Money value={r.amount} className="font-medium" /> },
  { key: "status", header: "Estado", cell: (r) => <Badge tone={withdrawalStatusMeta[r.status].tone}>{withdrawalStatusMeta[r.status].label}</Badge> },
  { key: "req", header: "Solicitado", sortValue: (r) => r.requestedAt, cell: (r) => <DateTime value={r.requestedAt} variant="date" className="text-taupe" /> },
  { key: "res", header: "Resuelto", hideBelow: "md", sortValue: (r) => r.resolvedAt ?? "", cell: (r) => <DateTime value={r.resolvedAt} variant="date" className="text-taupe" /> },
  { key: "acc", header: "Cuenta", hideBelow: "lg", cell: (r) => <span className="text-taupe">{r.account.bank} · {accountTypeLabels[r.account.accountType] ?? r.account.accountType} ••{r.account.accountNumber.slice(-4)}</span> },
  { key: "ref", header: "Referencia / motivo", hideBelow: "md", cell: (r) => <span className="text-taupe">{r.transferRef || r.note || "—"}</span> },
];

export function DetailTabs({
  commissions,
  clicks,
  withdrawals,
  audit,
}: {
  commissions: CommissionView[];
  clicks: ClickView[];
  withdrawals: WithdrawalView[];
  audit: AuditView[];
}) {
  return (
    <Tabs defaultValue="ventas">
      <TabsList aria-label="Detalle de la vendedora">
        <TabsTrigger value="ventas">
          <ShoppingBag className="size-3.5" strokeWidth={1.3} aria-hidden /> Ventas <span className="tnum rounded-[2px] bg-sand px-1.5 text-[0.6875rem] text-taupe">{commissions.length}</span>
        </TabsTrigger>
        <TabsTrigger value="clics">
          <MousePointerClick className="size-3.5" strokeWidth={1.3} aria-hidden /> Clics <span className="tnum rounded-[2px] bg-sand px-1.5 text-[0.6875rem] text-taupe">{clicks.length}</span>
        </TabsTrigger>
        <TabsTrigger value="retiros">
          <Banknote className="size-3.5" strokeWidth={1.3} aria-hidden /> Retiros <span className="tnum rounded-[2px] bg-sand px-1.5 text-[0.6875rem] text-taupe">{withdrawals.length}</span>
        </TabsTrigger>
        <TabsTrigger value="auditoria">
          <History className="size-3.5" strokeWidth={1.3} aria-hidden /> Auditoría
        </TabsTrigger>
      </TabsList>

      <TabsContent value="ventas">
        <DataTable
          columns={salesColumns}
          rows={commissions}
          rowKey={(r) => r.id}
          caption="Ventas atribuidas"
          pageSize={15}
          defaultSort={{ key: "date", dir: "desc" }}
          empty={<EmptyState icon={ShoppingBag} title="Aún no hay ventas atribuidas" description="Aparecen cuando un pedido pagado llega por su enlace." />}
        />
      </TabsContent>
      <TabsContent value="clics">
        <DataTable
          columns={clickColumns}
          rows={clicks}
          rowKey={(r) => r.sk}
          caption="Clics en su enlace"
          pageSize={15}
          defaultSort={{ key: "at", dir: "desc" }}
          empty={<EmptyState icon={MousePointerClick} title="Aún no hay clics" description="Cada vez que alguien abra su enlace lo verás aquí con su ubicación aproximada." />}
        />
        {clicks.length >= 300 && <p className="mt-2 text-[0.75rem] text-taupe">Se muestran los 300 clics más recientes.</p>}
      </TabsContent>
      <TabsContent value="retiros">
        <DataTable
          columns={withdrawalColumns}
          rows={withdrawals}
          rowKey={(r) => r.id}
          caption="Retiros"
          pageSize={15}
          defaultSort={{ key: "req", dir: "desc" }}
          empty={<EmptyState icon={Banknote} title="Sin retiros" description="Todavía no ha pedido retirar su saldo." />}
        />
      </TabsContent>
      <TabsContent value="auditoria">
        {audit.length === 0 ? (
          <div className="rounded-[3px] border border-line bg-ivory">
            <EmptyState icon={History} title="Sin movimientos registrados" description="Los cambios de estado, comisiones y retiros quedan aquí." />
          </div>
        ) : (
          <ul className="divide-y divide-line/60 rounded-[3px] border border-line bg-ivory">
            {audit.map((a) => (
              <li key={a.id} className="px-5 py-3 text-[0.8125rem]">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-ink">{a.label}</span>
                  <DateTime value={a.at} className="text-[0.75rem] text-taupe" />
                </div>
                <p className="mt-0.5 text-[0.75rem] text-taupe">
                  {a.actor}
                  {a.detail && ` · ${a.detail}`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  );
}
