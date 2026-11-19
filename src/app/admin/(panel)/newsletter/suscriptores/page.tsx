import type { Metadata } from "next";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { NewsletterTabs } from "@/components/admin/marketing/newsletter-tabs";
import { SubscribersView } from "@/components/admin/marketing/subscribers-view";
import { PageHeader } from "@/components/admin/ui/page-header";
import { requireAdmin } from "@/server/auth/admin";
import { countSubscribers, listSubscribers } from "@/server/repos/subscribers";

export const metadata: Metadata = { title: "Suscriptores" };

export default function SubscribersPage() {
  return (
    <div>
      <PageHeader eyebrow="Marketing" title="Suscriptores" description="Quiénes reciben tu newsletter. Puedes agregar, dar de baja y exportar la lista." />
      <Suspense fallback={<TableSkeleton />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await requireAdmin();
  const [list, subscribed, unsubscribed] = await Promise.all([
    listSubscribers({ limit: 1000 }),
    countSubscribers("subscribed"),
    countSubscribers("unsubscribed"),
  ]);
  return (
    <>
      <NewsletterTabs subscribers={subscribed} />
      <SubscribersView items={list.items} total={{ subscribed, unsubscribed }} truncated={Boolean(list.cursor)} />
    </>
  );
}
