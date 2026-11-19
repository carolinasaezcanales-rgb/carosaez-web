import { Download } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PeriodPicker } from "@/components/admin/analytics/period-picker";
import { toRange, VisitsBody } from "@/components/admin/analytics/visits-body";
import { PageHeader } from "@/components/admin/ui/page-header";
import { Skeleton, SkeletonStat } from "@/components/admin/ui/skeleton";
import { requireAdmin } from "@/server/auth/admin";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export const metadata: Metadata = { title: "Visitas" };


export default function VisitasPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader
        eyebrow="Marketing"
        title="Visitas"
        description="De dónde llegan las personas, desde qué ciudad y dispositivo, y qué páginas miran. Medición propia, sin datos personales."
        actions={
          <Suspense fallback={<Skeleton className="h-9 w-56" />}>
            <Controls searchParams={searchParams} />
          </Suspense>
        }
      />
      <Suspense fallback={<VisitsSkeleton />}>
        <VisitsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Controls({ searchParams }: { searchParams: SP }) {
  await requireAdmin();
  const range = toRange(one((await searchParams).periodo));
  return (
    <>
      <PeriodPicker current={range} />
      <a
        href={`/api/admin/visitas/csv?periodo=${range}`}
        download
        className="inline-flex h-9 items-center gap-1.5 rounded-[2px] border border-line bg-ivory px-3 text-[0.75rem] text-ink transition-colors hover:border-beige hover:bg-sand"
      >
        <Download className="size-3.5" strokeWidth={1.4} aria-hidden /> Descargar CSV
      </a>
    </>
  );
}

function VisitsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <SkeletonStat key={i} />
        ))}
      </div>
      <Skeleton className="h-80" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}

async function VisitsContent({ searchParams }: { searchParams: SP }) {
  await requireAdmin();
  return <VisitsBody periodo={one((await searchParams).periodo)} />;
}
