import type { Metadata } from "next";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { resolveImageUrl } from "@/components/admin/catalog/server/image-urls";
import { catalogChoices } from "@/components/admin/catalog/server/choices";
import { PricingView, type PricingRow } from "@/components/admin/pricing/pricing-view";
import { PageHeader } from "@/components/admin/ui/page-header";
import type { PricingParams } from "@/lib/pricing";
import { requireAdmin } from "@/server/auth/admin";
import { listProducts } from "@/server/repos/products";
import { getSettings } from "@/server/repos/settings";

export const metadata: Metadata = { title: "Precios" };

export default function PricingPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Catálogo"
        title="Precios"
        description="Costo, margen y precio sugerido de cada joya. Nada se aplica solo: tú revisas y confirmas cada cambio."
      />
      <Suspense fallback={<TableSkeleton />}>
        <PricingContent />
      </Suspense>
    </div>
  );
}

async function PricingContent() {
  await requireAdmin();
  const [products, settings, choices] = await Promise.all([listProducts({ status: "all" }), getSettings(), catalogChoices()]);
  const rows: PricingRow[] = products.map((p) => ({
    slug: p.slug,
    name: p.name,
    image: p.images[0] ? resolveImageUrl(p.images[0]) : "",
    category: p.category,
    material: p.material,
    status: p.status,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    costPrice: p.costPrice,
    weightGrams: p.weightGrams,
  }));
  return (
    <PricingView
      rows={rows}
      params={settings.pricing as PricingParams}
      categories={choices.categories}
      materials={choices.materials}
    />
  );
}
