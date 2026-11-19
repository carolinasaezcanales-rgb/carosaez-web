import type { Metadata } from "next";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/admin/catalog/kit";
import { MediaLibrary } from "@/components/admin/catalog/media-library";
import { mediaConfigured } from "@/components/admin/catalog/server/media-keys";
import { PageHeader } from "@/components/admin/ui/page-header";
import { requireAdmin } from "@/server/auth/admin";
import { listMediaAction } from "./actions";

export const metadata: Metadata = { title: "Medios" };

export default function MediaPage() {
  return (
    <div>
      <PageHeader eyebrow="Marketing" title="Medios" description="Biblioteca de imágenes: sube, reutiliza y revisa dónde se usa cada una." />
      <Suspense fallback={<TableSkeleton />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await requireAdmin();
  const res = await listMediaAction();
  return <MediaLibrary initial={res.ok ? res.items : []} configured={mediaConfigured()} />;
}
