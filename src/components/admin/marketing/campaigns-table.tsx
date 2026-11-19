"use client";

import { Megaphone, Plus } from "lucide-react";
import Link from "next/link";
import { btn } from "@/components/admin/catalog/kit-styles";
import { Badge } from "@/components/admin/ui/badge";
import { DataTable, type Column } from "@/components/admin/ui/data-table";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { formatDate } from "@/components/admin/ui/format";

export type CampaignRow = {
  id: string;
  subject: string;
  status: "draft" | "sending" | "sent" | "failed";
  scheduledAt?: string;
  createdAt: string;
  sentAt?: string;
  stats?: { sent: number; failed: number };
};

const meta = (r: CampaignRow) =>
  r.status === "sent"
    ? { label: "Enviada", tone: "ok" as const }
    : r.status === "sending"
      ? { label: "Enviando", tone: "gold" as const }
      : r.status === "failed"
        ? { label: "Con errores", tone: "bad" as const }
        : r.scheduledAt
          ? { label: "Programada", tone: "info" as const }
          : { label: "Borrador", tone: "warn" as const };

export function CampaignsTable({ rows }: { rows: CampaignRow[] }) {
  const columns: Column<CampaignRow>[] = [
    {
      key: "subject",
      header: "Asunto",
      sortValue: (r) => r.subject,
      cell: (r) => (
        <Link href={`/admin/newsletter/campanas/${r.id}`} className="block min-w-0 font-medium text-ink hover:text-bronze">
          <span className="block truncate">{r.subject}</span>
        </Link>
      ),
    },
    { key: "status", header: "Estado", sortValue: (r) => meta(r).label, cell: (r) => <Badge tone={meta(r).tone}>{meta(r).label}</Badge> },
    {
      key: "date",
      header: "Fecha",
      hideBelow: "sm",
      sortValue: (r) => r.sentAt ?? r.scheduledAt ?? r.createdAt,
      cell: (r) => (
        <span className="text-taupe">
          {r.sentAt ? `Enviada ${formatDate(r.sentAt, "dateTime")}` : r.scheduledAt && r.status === "draft" ? `Para el ${formatDate(r.scheduledAt, "dateTime")}` : `Creada ${formatDate(r.createdAt, "date")}`}
        </span>
      ),
    },
    {
      key: "stats",
      header: "Enviados / fallidos",
      hideBelow: "md",
      align: "right",
      sortValue: (r) => r.stats?.sent ?? -1,
      cell: (r) => (r.stats ? <span className="tabular-nums">{r.stats.sent} <span className="text-taupe">/ {r.stats.failed}</span></span> : <span className="text-taupe">—</span>),
    },
  ];
  return (
    <div className="rounded-[3px] border border-line bg-ivory">
      <DataTable
        caption="Campañas de newsletter"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        rowHref={(r) => `/admin/newsletter/campanas/${r.id}`}
        pageSize={20}
        defaultSort={{ key: "date", dir: "desc" }}
        empty={
          <EmptyState
            icon={Megaphone}
            title="Aún no hay campañas"
            description="Arma tu primer correo con bloques de texto, imágenes, botones y productos."
            action={<Link href="/admin/newsletter/campanas/nueva" className={btn("primary")}><Plus aria-hidden /> Nueva campaña</Link>}
          />
        }
      />
    </div>
  );
}
