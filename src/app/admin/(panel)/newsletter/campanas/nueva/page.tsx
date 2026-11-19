import type { Metadata } from "next";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { CampaignEditor, type EditorCampaign } from "@/components/admin/marketing/campaign-editor";
import { productChoices } from "@/components/admin/marketing/server-data";
import { requireAdmin } from "@/server/auth/admin";
import { serverEnv } from "@/server/env";

export const metadata: Metadata = { title: "Nueva campaña" };

const blank: EditorCampaign = {
  id: null,
  status: "draft",
  subject: "",
  preheader: "",
  eyebrow: "",
  headline: "",
  blocks: [
    { type: "text", heading: "", body: "", align: "center" },
    { type: "button", label: "Ver las joyas", href: "/joyas", variant: "primary" },
  ],
};

export default function NewCampaignPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={4} />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireAdmin();
  const products = await productChoices();
  return <CampaignEditor initial={blank} products={products} testRecipient={serverEnv.mail.adminInbox} />;
}
