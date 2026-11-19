import type { Metadata } from "next";
import { Suspense } from "react";
import { InventoryView, type StockHistoryItem, type StockRow } from "@/components/admin/catalog/inventory-view";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { PageHeader } from "@/components/admin/ui/page-header";
import { resolveImageUrl } from "@/components/admin/catalog/server/image-urls";
import { requireAdmin } from "@/server/auth/admin";
import { audit } from "@/server/repos/audit";
import { listProducts } from "@/server/repos/products";
import { getSettings } from "@/server/repos/settings";

export const metadata: Metadata = { title: "Inventario" };

export default function InventoryPage() {
  return (
    <div>
      <PageHeader eyebrow="Catálogo" title="Inventario" description="Stock por producto y opción, con ajustes trazables, exportación e importación por CSV." />
      <Suspense fallback={<TableSkeleton />}>
        <InventoryContent />
      </Suspense>
    </div>
  );
}

async function InventoryContent() {
  await requireAdmin();
  const [products, settings, log] = await Promise.all([
    listProducts({ status: "all" }),
    getSettings(),
    audit.listByEntity("product", undefined, { limit: 100 }).catch(() => ({ items: [] })),
  ]);

  const rows: StockRow[] = products.flatMap((p) => {
    const keys = p.option ? p.option.values : ["_"];
    return keys.map((option) => ({
      slug: p.slug,
      name: p.name,
      sku: p.option ? p.variantCodes?.[option]?.sku : p.sku,
      ean: p.option ? p.variantCodes?.[option]?.ean : p.ean,
      supplierCode: p.supplierCode,
      price: p.price,
      weightGrams: p.weightGrams ?? 0,
      image: p.images[0] ? resolveImageUrl(p.images[0]) : "",
      option,
      optionName: p.option?.name,
      stock: p.stockByOption?.[option] ?? 0,
      status: p.status,
    }));
  });

  const names = new Map(products.map((p) => [p.slug, p.name]));
  const history: StockHistoryItem[] = log.items
    .filter((e) => e.action === "stock.adjust")
    .slice(0, 25)
    .map((e) => {
      const m = (e.meta ?? {}) as { option?: string; delta?: number; stock?: number; reason?: string };
      return {
        id: e.id,
        at: e.at,
        actor: e.actor,
        slug: e.entityId,
        name: names.get(e.entityId) ?? e.entityId,
        option: m.option ?? "_",
        delta: m.delta ?? 0,
        stock: m.stock ?? 0,
        reason: m.reason ?? "",
      };
    });

  return <InventoryView rows={rows} threshold={settings.lowStockThreshold} history={history} />;
}
