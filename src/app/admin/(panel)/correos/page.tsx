import type { Metadata } from "next";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { MailCenter, type MailLogRow, type TemplateInfo } from "@/components/admin/marketing/mail-center";
import { recentMailLog } from "@/components/admin/marketing/server-data";
import { PageHeader } from "@/components/admin/ui/page-header";
import { mailKinds } from "@/server/mail";
import { requireAdmin } from "@/server/auth/admin";
import { serverEnv } from "@/server/env";

export const metadata: Metadata = { title: "Correos" };

export default function MailPage() {
  return (
    <div>
      <PageHeader eyebrow="Marketing" title="Correos" description="Plantillas transaccionales con vista previa real, prueba de envío e historial de lo que ha enviado la tienda." />
      <Suspense fallback={<TableSkeleton />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await requireAdmin();
  const log: MailLogRow[] = await recentMailLog(300);
  const templates: TemplateInfo[] = mailKinds.map((k) => ({ kind: k.kind, label: k.label, audience: k.audience, description: k.description }));
  return <MailCenter templates={templates} log={log} testRecipient={serverEnv.mail.adminInbox} localOnly={!serverEnv.isProduction} />;
}
