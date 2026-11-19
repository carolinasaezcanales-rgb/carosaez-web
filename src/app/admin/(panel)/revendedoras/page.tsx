import type { Metadata } from "next";
import { Suspense } from "react";
import {
  CatalogView,
  OverviewView,
  SellersView,
  SettingsView,
  WithdrawalsView,
} from "@/components/admin/sellers/views";
import { PageHeader } from "@/components/admin/ui/page-header";
import { Skeleton, SkeletonPage, SkeletonStat, SkeletonTable } from "@/components/admin/ui/skeleton";
import { TabNav } from "@/components/admin/ui/tabs";
import { countRequestedWithdrawals } from "@/server/admin/sellers-data";
import { requireAdmin } from "@/server/auth/admin";

export const metadata: Metadata = { title: "Revendedoras" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const VIEWS = ["resumen", "vendedoras", "retiros", "configuracion", "catalogo"] as const;
type View = (typeof VIEWS)[number];

export default function RevendedorasPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader
        eyebrow="Marketing"
        title="Revendedoras"
        description="El programa Vendedoras Caro Sáez: quiénes se registraron, cuántos enlaces se abren, ventas atribuidas y retiros por pagar."
      />
      <Suspense fallback={<SkeletonPage />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: SP }) {
  await requireAdmin();
  const sp = await searchParams;
  const raw = one(sp.vista);
  const view: View = (VIEWS as readonly string[]).includes(raw ?? "") ? (raw as View) : "resumen";
  const requested = await countRequestedWithdrawals();
  const href = (v: View) => (v === "resumen" ? "/admin/revendedoras" : `/admin/revendedoras?vista=${v}`);

  return (
    <>
      <TabNav
        current={view}
        items={[
          { value: "resumen", label: "Resumen", href: href("resumen") },
          { value: "vendedoras", label: "Vendedoras", href: href("vendedoras") },
          { value: "retiros", label: "Retiros", href: href("retiros"), count: requested || undefined },
          { value: "configuracion", label: "Configuración", href: href("configuracion") },
          { value: "catalogo", label: "Catálogo", href: href("catalogo") },
        ]}
      />
      {view === "resumen" && (
        <Suspense fallback={<OverviewSkeleton />}>
          <OverviewView />
        </Suspense>
      )}
      {view === "vendedoras" && (
        <Suspense fallback={<SkeletonTable rows={8} cols={7} />}>
          <SellersView q={one(sp.q)?.trim() ?? ""} estado={["active", "pending", "suspended"].includes(one(sp.estado) ?? "") ? (one(sp.estado) as string) : ""} />
        </Suspense>
      )}
      {view === "retiros" && (
        <Suspense fallback={<Skeleton className="h-96" />}>
          <WithdrawalsView />
        </Suspense>
      )}
      {view === "configuracion" && (
        <Suspense fallback={<Skeleton className="h-96" />}>
          <SettingsView />
        </Suspense>
      )}
      {view === "catalogo" && (
        <Suspense fallback={<Skeleton className="h-96" />}>
          <CatalogView />
        </Suspense>
      )}
    </>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-20" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonStat key={i} />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
