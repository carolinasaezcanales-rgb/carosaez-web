"use client";

import { Banknote, Check, Copy, Download, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { resolveWithdrawalAction } from "@/app/admin/(panel)/revendedoras/actions";
import { downloadCsv } from "@/components/admin/orders/csv";
import { Badge } from "@/components/admin/ui/badge";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import { DataTable, type Column } from "@/components/admin/ui/data-table";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { FormField, TextArea, TextInput } from "@/components/admin/ui/fields";
import { formatDate } from "@/components/admin/ui/format";
import { DateTime, Money } from "@/components/admin/ui/money";
import { Panel } from "@/components/admin/ui/page-header";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { copyText } from "./copy";
import { accountTypeLabels, withdrawalStatusMeta } from "./labels";
import type { WithdrawalCard, WithdrawalView } from "./types";
import { useSellerAction } from "./use-seller-action";

export function transferText(w: Pick<WithdrawalView, "id" | "amount" | "account">) {
  const a = w.account;
  return [
    `Banco: ${a.bank}`,
    `Tipo de cuenta: ${accountTypeLabels[a.accountType] ?? a.accountType}`,
    `N° de cuenta: ${a.accountNumber}`,
    `Titular: ${a.holderName}`,
    `RUT: ${a.holderRut}`,
    `Correo: ${a.email}`,
    `Monto: ${formatPrice(w.amount)}`,
    `Glosa: Comisión Caro Sáez Joyas ${w.id}`,
  ].join("\n");
}

function PayDialog({ w }: { w: WithdrawalCard }) {
  const run = useSellerAction();
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");
  return (
    <ConfirmDialog
      trigger={
        <Button variant="gold" size="sm">
          <Check /> Marcar como pagado
        </Button>
      }
      title="Marcar retiro como pagado"
      description={`Confirma que ya transferiste ${formatPrice(w.amount)} a ${w.account.holderName}. Se descuenta de su saldo, sus comisiones quedan como pagadas y le avisamos por correo.`}
      confirmLabel="Marcar como pagado"
      onConfirm={async () => {
        const res = await run(() => resolveWithdrawalAction(w.id, "paid", ref, note));
        if (res.ok) {
          setRef("");
          setNote("");
        }
        return res.ok;
      }}
    >
      <div className="space-y-4">
        <FormField label="Referencia o N.° de transferencia (obligatorio)" htmlFor={`ref-${w.id}`}>
          <TextInput id={`ref-${w.id}`} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Ej.: 0123456789" maxLength={80} />
        </FormField>
        <FormField label="Nota (opcional)" htmlFor={`note-${w.id}`}>
          <TextArea id={`note-${w.id}`} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16" maxLength={300} />
        </FormField>
      </div>
    </ConfirmDialog>
  );
}

function RejectDialog({ w }: { w: WithdrawalCard }) {
  const run = useSellerAction();
  const [why, setWhy] = useState("");
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" size="sm">
          <X /> Rechazar
        </Button>
      }
      title="Rechazar retiro"
      destructive
      description="El monto vuelve a su saldo disponible. Escribe el motivo: queda registrado en la auditoría."
      confirmLabel="Rechazar retiro"
      cancelLabel="Volver"
      onConfirm={async () => {
        const res = await run(() => resolveWithdrawalAction(w.id, "rejected", "", why));
        if (res.ok) setWhy("");
        return res.ok;
      }}
    >
      <FormField label="Motivo (obligatorio)" htmlFor={`why-${w.id}`}>
        <TextArea id={`why-${w.id}`} value={why} onChange={(e) => setWhy(e.target.value)} className="min-h-20" maxLength={300} />
      </FormField>
    </ConfirmDialog>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1 text-[0.8125rem]">
      <dt className="shrink-0 text-taupe">{label}</dt>
      <dd className="min-w-0 break-words text-right text-ink">{children}</dd>
    </div>
  );
}

function RequestCard({ w }: { w: WithdrawalCard }) {
  const a = w.account;
  return (
    <Panel
      title={w.sellerName}
      description={
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-mono text-[0.6875rem]">{w.id}</span>
          <span>Solicitado el <DateTime value={w.requestedAt} /></span>
          {w.sellerStatus !== "active" && <Badge tone="bad">Cuenta suspendida</Badge>}
        </span>
      }
      action={<Money value={w.amount} className="font-serif text-[1.5rem] text-ink" />}
      bodyClassName="p-0"
    >
      <div className="grid divide-y divide-line lg:grid-cols-3 lg:divide-x lg:divide-y-0">
        <div className="p-5">
          <h3 className="eyebrow mb-2 text-[0.625rem] text-taupe">Cuenta de destino</h3>
          <dl>
            <Detail label="Banco">{a.bank}</Detail>
            <Detail label="Tipo">{accountTypeLabels[a.accountType] ?? a.accountType}</Detail>
            <Detail label="N° de cuenta"><span className="tnum">{a.accountNumber}</span></Detail>
            <Detail label="Titular">{a.holderName}</Detail>
            <Detail label="RUT"><span className="tnum">{a.holderRut}</span></Detail>
            <Detail label="Correo">{a.email}</Detail>
          </dl>
          <Button variant="outline" size="sm" className="mt-3 w-full" onClick={() => copyText(transferText(w), "Datos copiados para transferir.")}>
            <Copy /> Copiar datos para transferir
          </Button>
        </div>
        <div className="p-5">
          <h3 className="eyebrow mb-2 text-[0.625rem] text-taupe">Saldo de la vendedora</h3>
          <dl>
            <Detail label="Disponible tras este retiro"><Money value={w.wallet.available} className="font-medium" /></Detail>
            <Detail label="Solicitado en espera"><Money value={w.wallet.requested} /></Detail>
            <Detail label="Por abonar"><Money value={w.wallet.pending} /></Detail>
            <Detail label="Retirado antes"><Money value={w.wallet.withdrawn} /></Detail>
            <Detail label="Total ganado"><Money value={w.wallet.lifetime} /></Detail>
          </dl>
          <Link href={`/admin/revendedoras/${w.sellerSlug}`} className="mt-3 inline-block text-[0.75rem] text-bronze underline-offset-2 hover:underline">
            Ver ficha de la vendedora
          </Link>
        </div>
        <div className="p-5">
          <h3 className="eyebrow mb-2 text-[0.625rem] text-taupe">Ventas que lo respaldan</h3>
          {w.backing.length === 0 ? (
            <p className="text-[0.8125rem] text-taupe">No hay comisiones disponibles abiertas (revisa la ficha).</p>
          ) : (
            <ul className="max-h-44 divide-y divide-line/60 overflow-y-auto text-[0.8125rem]" data-lenis-prevent>
              {w.backing.map((b) => (
                <li key={b.orderNumber} className="flex items-baseline justify-between gap-3 py-1.5">
                  <Link href={`/admin/pedidos/${b.orderNumber}`} className="font-mono text-[0.75rem] text-ink hover:text-bronze">
                    {b.orderNumber}
                  </Link>
                  <span className="tnum text-taupe">{formatDate(b.availableAt, "dateShort")}</span>
                  <Money value={b.amount} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line bg-cream/50 px-5 py-3">
        <RejectDialog w={w} />
        <PayDialog w={w} />
      </div>
    </Panel>
  );
}

const historyColumns: Column<WithdrawalView>[] = [
  { key: "seller", header: "Vendedora", sortValue: (r) => r.sellerName.toLowerCase(), cell: (r) => <Link href={`/admin/revendedoras/${r.sellerSlug}`} className="text-ink hover:text-bronze">{r.sellerName}</Link> },
  { key: "amount", header: "Monto", align: "right", sortValue: (r) => r.amount, cell: (r) => <Money value={r.amount} className="font-medium" /> },
  { key: "status", header: "Estado", cell: (r) => <Badge tone={withdrawalStatusMeta[r.status].tone}>{withdrawalStatusMeta[r.status].label}</Badge> },
  { key: "ref", header: "Referencia / motivo", hideBelow: "md", cell: (r) => <span className="text-taupe">{r.transferRef || r.note || "—"}</span> },
  { key: "resolved", header: "Resuelto", hideBelow: "sm", sortValue: (r) => r.resolvedAt ?? "", cell: (r) => <DateTime value={r.resolvedAt} variant="date" className="text-taupe" /> },
  { key: "by", header: "Por", hideBelow: "lg", cell: (r) => <span className="text-taupe">{r.resolvedBy ?? "—"}</span> },
];

export function WithdrawalQueue({ queue, history }: { queue: WithdrawalCard[]; history: WithdrawalView[] }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[0.8125rem] text-taupe" aria-live="polite">
          {queue.length === 0
            ? "No hay retiros por pagar."
            : `${queue.length} retiro${queue.length === 1 ? "" : "s"} por pagar · ${formatPrice(queue.reduce((s, w) => s + w.amount, 0))} en total. Los más antiguos van primero.`}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="h-9"
          disabled={queue.length === 0}
          onClick={() =>
            downloadCsv(
              "pagos-pendientes-vendedoras.csv",
              ["Retiro", "Vendedora", "Monto", "Banco", "Tipo de cuenta", "N° de cuenta", "Titular", "RUT titular", "Correo titular", "Solicitado"],
              queue.map((w) => [w.id, w.sellerName, w.amount, w.account.bank, accountTypeLabels[w.account.accountType] ?? w.account.accountType, w.account.accountNumber, w.account.holderName, w.account.holderRut, w.account.email, formatDate(w.requestedAt)]),
            )
          }
        >
          <Download /> Exportar pagos pendientes (CSV)
        </Button>
      </div>

      {queue.length === 0 ? (
        <Panel bodyClassName="p-0">
          <EmptyState icon={Banknote} title="Sin retiros pendientes" description="Cuando una vendedora pida retirar su saldo, aparecerá aquí con los datos para transferirle." />
        </Panel>
      ) : (
        <div className="space-y-5">
          {queue.map((w) => (
            <RequestCard key={w.id} w={w} />
          ))}
        </div>
      )}

      <section aria-labelledby="hist-title">
        <h2 id="hist-title" className="mb-3 font-serif text-[1.0625rem] text-ink">Retiros resueltos</h2>
        <DataTable
          columns={historyColumns}
          rows={history}
          rowKey={(r) => r.id}
          caption="Retiros resueltos"
          pageSize={10}
          defaultSort={{ key: "resolved", dir: "desc" }}
          empty={<EmptyState icon={Banknote} title="Aún no hay retiros resueltos" description="Los pagos y rechazos quedan registrados aquí." />}
        />
      </section>
    </div>
  );
}
