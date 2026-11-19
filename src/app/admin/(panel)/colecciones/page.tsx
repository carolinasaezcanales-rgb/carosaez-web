import type { Metadata } from "next";
import { Suspense } from "react";
import { CollectionsView, type CollectionCard } from "@/components/admin/catalog/collections-view";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { getCollectionOverrides } from "@/components/admin/catalog/server/collection-store";
import { resolveImageUrl } from "@/components/admin/catalog/server/image-urls";
import { mediaConfigured } from "@/components/admin/catalog/server/media-keys";
import { PageHeader } from "@/components/admin/ui/page-header";
import { categories, collections } from "@/lib/catalog";
import { requireAdmin } from "@/server/auth/admin";
import { listProducts } from "@/server/repos/products";

export const metadata: Metadata = { title: "Colecciones" };

export default function CollectionsPage() {
  return (
    <div>
      <PageHeader eyebrow="Catálogo" title="Colecciones" description="Nombre, textos e imagen de las colecciones y categorías que ve tu clienta." />
      <Suspense fallback={<TableSkeleton rows={3} />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await requireAdmin();
  const [overrides, products] = await Promise.all([getCollectionOverrides(), listProducts({ status: "active" })]);
  const items: CollectionCard[] = [
    ...collections.map((c): CollectionCard => {
      const o = overrides.collections[c.slug] ?? {};
      return {
        kind: "collection",
        slug: c.slug,
        name: o.name || c.name,
        eyebrow: o.eyebrow || c.eyebrow,
        tagline: o.tagline || c.tagline,
        description: o.description || c.description,
        story: o.story || c.story,
        imageKey: o.image ?? "",
        imageUrl: o.image ? resolveImageUrl(o.image) : c.image.src,
        edited: Object.keys(o).length > 0,
        products: products.filter((p) => p.collection === c.slug).length,
        original: { name: c.name, eyebrow: c.eyebrow, tagline: c.tagline, description: c.description, story: c.story },
      };
    }),
    ...categories.map((c): CollectionCard => {
      const o = overrides.categories[c.slug] ?? {};
      return {
        kind: "category",
        slug: c.slug,
        name: o.name || c.name,
        description: o.description || c.description,
        imageKey: o.image ?? "",
        imageUrl: o.image ? resolveImageUrl(o.image) : c.image.src,
        edited: Object.keys(o).length > 0,
        products: products.filter((p) => p.category === c.slug).length,
        original: { name: c.name, description: c.description },
      };
    }),
  ];
  return <CollectionsView items={items} mediaReady={mediaConfigured()} />;
}
