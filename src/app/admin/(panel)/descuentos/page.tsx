import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscountsView } from "@/components/admin/catalog/discounts-view";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { PageHeader } from "@/components/admin/ui/page-header";
import { requireAdmin } from "@/server/auth/admin";
import { listDiscounts } from "@/server/repos/discounts";

export const metadata: Metadata = { title: "Descuentos" };

export default function DiscountsPage() {
  return (
    <div>
      <PageHeader eyebrow="Marketing" title="Descuentos" description="Códigos de porcentaje o monto fijo, con vigencia, mínimo de compra y límite de usos." />
      <Suspense fallback={<TableSkeleton />}>
        <DiscountsContent />
      </Suspense>
    </div>
  );
}

/** Lectura de datos + instante de referencia (fuera del render para que el componente sea puro). */
async function load() {
  await requireAdmin();
  const discounts = await listDiscounts();
  return { discounts, nowMs: Date.now() };
}

async function DiscountsContent() {
  const { discounts, nowMs } = await load();
  return <DiscountsView discounts={discounts} nowMs={nowMs} />;
}
