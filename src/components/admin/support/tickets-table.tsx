"use client";

import { Badge, DataTable, DateTime, type Column } from "@/components/admin/ui";
import { businessHoursBetween, RESPONSE_SLA_HOURS, ticketStatusMeta, ticketTopics } from "@/lib/support";
import type { Ticket } from "@/server/support/types";

function Waiting({ ticket }: { ticket: Ticket }) {
  if (ticket.status !== "abierta") return <span className="text-taupe">—</span>;
  const hours = businessHoursBetween(ticket.lastCustomerAt ?? ticket.createdAt);
  const late = hours > RESPONSE_SLA_HOURS;
  return <span className={late ? "font-medium text-(--adm-bad)" : "text-ink"}>{hours < 1 ? "menos de 1 h" : `${Math.round(hours)} h hábiles`}</span>;
}

const columns: Column<Ticket>[] = [
  {
    key: "number",
    header: "Consulta",
    sortValue: (t) => t.number,
    cell: (t) => (
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-medium text-ink tabular-nums">
          {t.number}
          {t.unreadAgent > 0 && <span aria-label={`${t.unreadAgent} sin leer`} className="size-1.5 rounded-full bg-(--adm-bad)" />}
        </p>
        <p className="mt-0.5 max-w-[26rem] truncate text-[0.75rem] text-taupe">{t.subject}</p>
      </div>
    ),
  },
  {
    key: "customer",
    header: "Clienta",
    sortValue: (t) => t.customerName,
    hideBelow: "md",
    cell: (t) => (
      <div className="min-w-0">
        <p className="truncate text-ink">{t.customerName}</p>
        <p className="truncate text-[0.75rem] text-taupe">{t.customerEmail}</p>
      </div>
    ),
  },
  { key: "topic", header: "Tema", hideBelow: "lg", sortValue: (t) => t.topic, cell: (t) => <span className="text-ink">{ticketTopics[t.topic]}</span> },
  {
    key: "status",
    header: "Estado",
    sortValue: (t) => t.status,
    cell: (t) => (
      <Badge tone={ticketStatusMeta[t.status].tone} dot>
        {ticketStatusMeta[t.status].label}
      </Badge>
    ),
  },
  { key: "waiting", header: "Espera", hideBelow: "sm", sortValue: (t) => (t.status === "abierta" ? businessHoursBetween(t.lastCustomerAt ?? t.createdAt) : -1), cell: (t) => <Waiting ticket={t} /> },
  { key: "updated", header: "Actualizado", hideBelow: "sm", sortValue: (t) => t.updatedAt, cell: (t) => <DateTime value={t.updatedAt} /> },
];

export function TicketsTable({ rows }: { rows: Ticket[] }) {
  return (
    <DataTable
      caption="Consultas del centro de ayuda"
      columns={columns}
      rows={rows}
      rowKey={(t) => t.number}
      rowHref={(t) => `/admin/soporte/${t.number}`}
      pageSize={25}
      defaultSort={{ key: "updated", dir: "desc" }}
      empty="Sin consultas en esta vista."
    />
  );
}
