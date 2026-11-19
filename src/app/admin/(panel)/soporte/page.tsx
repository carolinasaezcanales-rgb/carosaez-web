import type { Metadata } from "next";
import { Suspense } from "react";
import { TicketsTable } from "@/components/admin/support/tickets-table";
import { ErrorNotice } from "@/components/admin/ui/empty-state";
import { formatInt } from "@/components/admin/ui/format";
import { PageHeader } from "@/components/admin/ui/page-header";
import { Skeleton, SkeletonStat, SkeletonTable } from "@/components/admin/ui/skeleton";
import { StatCard } from "@/components/admin/ui/stat-card";
import { TabNav } from "@/components/admin/ui/tabs";
import { RESPONSE_SLA_HOURS, ticketStatuses, type TicketStatus } from "@/lib/support";
import { loadSupportOverview } from "@/server/admin/support";
import { requireAdmin } from "@/server/auth/admin";

export const metadata: Metadata = { title: "Soporte" };

type Props = { searchParams: Promise<{ estado?: string }> };

export default function SoportePage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        eyebrow="Operación"
        title="Soporte"
        description={`Consultas del centro de ayuda. Compromiso público: responder dentro de ${RESPONSE_SLA_HOURS} horas hábiles. Cada respuesta le llega a la clienta por correo con el enlace a su hilo.`}
      />
      <Suspense fallback={<SupportSkeleton />}>
        <SupportContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function SupportSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <SkeletonStat key={i} />
        ))}
      </div>
      <Skeleton className="h-10 w-96" />
      <SkeletonTable rows={8} cols={6} />
    </div>
  );
}

async function SupportContent({ searchParams }: Props) {
  await requireAdmin();
  const { estado } = await searchParams;
  const status = (ticketStatuses as readonly string[]).includes(estado ?? "") ? (estado as TicketStatus) : undefined;
  let data: Awaited<ReturnType<typeof loadSupportOverview>>;
  try {
    data = await loadSupportOverview(status);
  } catch (error) {
    console.error("[admin/soporte]", error instanceof Error ? error.message : error);
    return <ErrorNotice description={error instanceof Error ? error.message : "No pudimos leer las consultas."} />;
  }
  const { stats, rows, counts } = data;
  const tabs = [
    { value: "todas", label: "Todas", href: "/admin/soporte", count: counts.abierta + counts.esperando + counts.resuelta },
    { value: "abierta", label: "Por responder", href: "/admin/soporte?estado=abierta", count: counts.abierta },
    { value: "esperando", label: "Esperando a la clienta", href: "/admin/soporte?estado=esperando", count: counts.esperando },
    { value: "resuelta", label: "Resueltas", href: "/admin/soporte?estado=resuelta", count: counts.resuelta },
  ];
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Por responder" value={formatInt(stats.open)} hint={stats.overdue ? `${formatInt(stats.overdue)} fuera de plazo` : "todas dentro del plazo"} />
        <StatCard label="Esperando a la clienta" value={formatInt(stats.waiting)} hint="ya respondidas" />
        <StatCard label="Resueltas" value={formatInt(stats.resolved30)} hint="últimos 30 días" />
        <StatCard
          label="Primera respuesta"
          value={stats.firstResponseMedian == null ? "—" : `${stats.firstResponseMedian < 1 ? "<1" : Math.round(stats.firstResponseMedian)} h`}
          hint="mediana en horas hábiles · 30 días"
        />
        <StatCard label="Calificación" value={stats.rating == null ? "—" : `${stats.rating.toFixed(1)} / 5`} hint={stats.ratings ? `${formatInt(stats.ratings)} opiniones · 30 días` : "sin opiniones aún"} />
      </div>
      <TabNav items={tabs} current={status ?? "todas"} />
      <TicketsTable rows={rows} />
    </div>
  );
}
