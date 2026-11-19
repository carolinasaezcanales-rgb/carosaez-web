import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { btn } from "@/components/admin/catalog/kit-styles";
import { CampaignsTable, type CampaignRow } from "@/components/admin/marketing/campaigns-table";
import { NewsletterTabs } from "@/components/admin/marketing/newsletter-tabs";
import { PageHeader } from "@/components/admin/ui/page-header";
import { StatCard } from "@/components/admin/ui/stat-card";
import { requireAdmin } from "@/server/auth/admin";
import { campaigns } from "@/server/repos/campaigns";
import { countSubscribers } from "@/server/repos/subscribers";

export const metadata: Metadata = { title: "Newsletter" };

export default function NewsletterPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Marketing"
        title="Newsletter"
        description="Campañas por correo con tu estética: bloques, vista previa en vivo, prueba y envío a la lista."
        actions={
          <Link href="/admin/newsletter/campanas/nueva" className={btn("primary")}>
            <Plus aria-hidden /> Nueva campaña
          </Link>
        }
      />
      <Suspense fallback={<TableSkeleton />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await requireAdmin();
  const [{ items }, subscribed, unsubscribed] = await Promise.all([
    campaigns.list({ limit: 100 }),
    countSubscribers("subscribed"),
    countSubscribers("unsubscribed"),
  ]);
  const rows: CampaignRow[] = items.map((c) => ({
    id: c.id,
    subject: c.subject,
    status: c.status,
    scheduledAt: (c as { scheduledAt?: string }).scheduledAt,
    createdAt: c.createdAt,
    sentAt: c.sentAt,
    stats: c.stats,
  }));
  const sent = items.filter((c) => c.status === "sent");
  const totalSent = sent.reduce((a, c) => a + (c.stats?.sent ?? 0), 0);
  const totalFailed = items.reduce((a, c) => a + (c.stats?.failed ?? 0), 0);
  return (
    <>
      <NewsletterTabs campaigns={items.length} subscribers={subscribed} />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Suscripciones activas" value={String(subscribed)} hint={`${unsubscribed} de baja`} />
        <StatCard label="Campañas enviadas" value={String(sent.length)} hint={`${items.length - sent.length} en borrador o programadas`} />
        <StatCard label="Correos enviados" value={totalSent.toLocaleString("es-CL")} hint="Suma de campañas" />
        <StatCard label="Fallidos" value={String(totalFailed)} hint={totalFailed ? "Revisa Correos > Historial" : "Sin fallas"} />
      </div>
      <CampaignsTable rows={rows} />
    </>
  );
}
