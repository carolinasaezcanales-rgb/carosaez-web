import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { btn } from "@/components/admin/catalog/kit-styles";
import { PageHeader } from "@/components/admin/ui/page-header";
import { ProductsTable, type ProductRow } from "@/components/admin/catalog/products-table";
import { catalogChoices } from "@/components/admin/catalog/server/choices";
import { resolveImageUrl } from "@/components/admin/catalog/server/image-urls";
import { requireAdmin } from "@/server/auth/admin";
import { listProducts } from "@/server/repos/products";
import { getSettings } from "@/server/repos/settings";
import { suggestFor, toComparables } from "@/server/admin/pricing";
import type { PricingParams } from "@/lib/pricing";

export const metadata: Metadata = { title: "Productos" };

export default function ProductsPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Catálogo"
        title="Productos"
        description="Fichas, precios, stock y estado de cada joya."
        actions={
          <Link href="/admin/productos/nuevo" className={btn("primary")}>
            <Plus aria-hidden /> Nuevo producto
          </Link>
        }
      />
      <Suspense fallback={<TableSkeleton />}>
        <ProductsContent />
      </Suspense>
    </div>
  );
}

async function ProductsContent() {
  await requireAdmin();
  const [products, settings, choices] = await Promise.all([listProducts({ status: "all" }), getSettings(), catalogChoices()]);
  const params = settings.pricing as PricingParams;
  const comparables = toComparables(products);
  const rows: ProductRow[] = products.map((p) => {
    const s = suggestFor(p, params, comparables);
    return {
    slug: p.slug,
    name: p.name,
    sku: p.sku,
    codes: [p.sku, p.ean, p.supplierCode, ...Object.values(p.variantCodes ?? {}).flatMap((v) => [v.sku, v.ean])].filter(Boolean).join(" "),
    image: p.images[0] ? resolveImageUrl(p.images[0]) : "",
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    status: p.status,
    category: p.category,
    collection: p.collection,
    material: p.material,
    hasOption: Boolean(p.option),
    stock: Object.values(p.stockByOption ?? {}).reduce((a, b) => a + b, 0),
    featured: Boolean(p.featured),
    updatedAt: p.updatedAt ?? "",
    suggested: s.suggested || undefined,
    suggestedLowConfidence: s.mode === "referencia",
    };
  });
  return (
    <ProductsTable
      rows={rows}
      categories={choices.categories}
      collections={choices.collections}
      materials={choices.materials}
      lowStockThreshold={settings.lowStockThreshold}
    />
  );
}
