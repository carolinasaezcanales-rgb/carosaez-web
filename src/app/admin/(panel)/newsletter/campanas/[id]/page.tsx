import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { CampaignEditor } from "@/components/admin/marketing/campaign-editor";
import { getCampaign, productChoices, toEditorCampaign } from "@/components/admin/marketing/server-data";
import { requireAdmin } from "@/server/auth/admin";
import { serverEnv } from "@/server/env";

export const metadata: Metadata = { title: "Campaña" };

export default function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<TableSkeleton rows={4} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const [campaign, products] = await Promise.all([getCampaign(id), productChoices()]);
  if (!campaign) notFound();
  return <CampaignEditor key={`${campaign.id}:${campaign.updatedAt}`} initial={toEditorCampaign(campaign)} products={products} testRecipient={serverEnv.mail.adminInbox} />;
}
