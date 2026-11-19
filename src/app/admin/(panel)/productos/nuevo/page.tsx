import type { Metadata } from "next";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { ProductEditor } from "@/components/admin/catalog/product-editor";
import { emptyForm } from "@/components/admin/catalog/product-form";
import { editorSupport } from "@/components/admin/catalog/server/editor-data";
import { santiagoDay } from "@/components/admin/ui/format";
import { requireAdmin } from "@/server/auth/admin";

export const metadata: Metadata = { title: "Nuevo producto" };

export default function NewProductPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={4} />}>
      <NewProduct />
    </Suspense>
  );
}

async function NewProduct() {
  await requireAdmin();
  const support = await editorSupport();
  const initial = emptyForm({
    releasedAt: santiagoDay(new Date()),
    category: support.categories[0]?.value ?? "",
    collection: support.collections[0]?.value ?? "",
    material: support.materials[0]?.value ?? "",
  });
  return <ProductEditor mode="create" initial={initial} {...support} />;
}
