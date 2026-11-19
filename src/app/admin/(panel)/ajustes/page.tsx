import type { Metadata } from "next";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { integrationStatuses } from "@/components/admin/catalog/server/integrations";
import { SettingsForm } from "@/components/admin/catalog/settings-form";
import { PricingPolicyForm } from "@/components/admin/pricing/policy-form";
import type { PricingParams } from "@/lib/pricing";
import { PageHeader } from "@/components/admin/ui/page-header";
import { requireAdmin } from "@/server/auth/admin";
import { getSettings } from "@/server/repos/settings";

export const metadata: Metadata = { title: "Ajustes" };

export default function SettingsPage() {
  return (
    <div>
      <PageHeader eyebrow="Tienda" title="Ajustes" description="Datos de la tienda, envíos, stock, transferencia y estado de las integraciones." />
      <Suspense fallback={<TableSkeleton rows={5} />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await requireAdmin();
  const [settings, integrations] = await Promise.all([getSettings(), integrationStatuses()]);
  return (
    <SettingsForm settings={settings} integrations={integrations}>
      <PricingPolicyForm params={settings.pricing as PricingParams} freeShippingThreshold={settings.freeShippingThreshold} />
    </SettingsForm>
  );
}
