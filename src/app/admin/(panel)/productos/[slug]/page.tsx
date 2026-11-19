import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { ProductEditor } from "@/components/admin/catalog/product-editor";
import { formFromProduct } from "@/components/admin/catalog/product-form";
import { editorSupport } from "@/components/admin/catalog/server/editor-data";
import { resolveImageUrl } from "@/components/admin/catalog/server/image-urls";
import { audit } from "@/server/repos/audit";
import { requireAdmin } from "@/server/auth/admin";
import { getProduct } from "@/server/repos/products";
import { HistoryList } from "@/components/admin/catalog/history-list";

export const metadata: Metadata = { title: "Editar producto" };

export default function EditProductPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<TableSkeleton rows={4} />}>
      <EditProduct params={params} />
    </Suspense>
  );
}

async function EditProduct({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const { slug } = await params;
  const [product, support, history] = await Promise.all([
    getProduct(slug),
    editorSupport(),
    audit.listByEntity("product", slug, { limit: 15 }).catch(() => ({ items: [] })),
  ]);
  if (!product) notFound();
  return (
    <div className="space-y-8">
      <ProductEditor
        mode="update"
        initial={formFromProduct(product, resolveImageUrl)}
        meta={{ id: product.id, updatedAt: product.updatedAt }}
        {...support}
      />
      <HistoryList title="Historial de cambios" entries={history.items} empty="Aún no hay cambios registrados para este producto." />
    </div>
  );
}
