import type { Metadata } from "next";
import { Suspense } from "react";
import { CartsTable } from "@/components/admin/carts/carts-table";
import { ErrorNotice } from "@/components/admin/ui/empty-state";
import { formatInt } from "@/components/admin/ui/format";
import { PageHeader } from "@/components/admin/ui/page-header";
import { Skeleton, SkeletonStat, SkeletonTable } from "@/components/admin/ui/skeleton";
import { StatCard } from "@/components/admin/ui/stat-card";
import { formatPrice } from "@/lib/format";
import { loadCartsOverview } from "@/server/admin/carts";
import { requireAdmin } from "@/server/auth/admin";

export const metadata: Metadata = { title: "Carritos" };

const DAYS = 30;

export default function CarritosPage() {
  return (
    <>
      <PageHeader
        eyebrow="Marketing"
        title="Carritos"
        description="Bolsas que las clientas con sesión dejaron a medias. Si aceptaron recibir novedades, les escribimos a las 2 h y a las 48 h (nunca de noche)."
      />
      <Suspense fallback={<CartsSkeleton />}>
        <CartsContent />
      </Suspense>
    </>
  );
}

function CartsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <SkeletonStat key={i} />
        ))}
      </div>
      <Skeleton className="h-4 w-80" />
      <SkeletonTable rows={8} cols={6} />
    </div>
  );
}

async function CartsContent() {
  await requireAdmin();
  let data: Awaited<ReturnType<typeof loadCartsOverview>>;
  try {
    data = await loadCartsOverview(DAYS);
  } catch (error) {
    console.error("[admin/carritos]", error instanceof Error ? error.message : error);
    return <ErrorNotice description="No pudimos leer los carritos." />;
  }
  const { stats, rows } = data;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Carritos abandonados" value={formatInt(stats.abandoned)} hint={`últimos ${DAYS} días · ${formatInt(stats.active)} activos ahora`} />
        <StatCard label="Valor abandonado" value={formatPrice(stats.abandonedValue)} hint="suma de sus bolsas" />
        <StatCard label="Recordatorios enviados" value={formatInt(stats.remindersSent)} hint={`a ${formatInt(stats.reminded)} clienta${stats.reminded === 1 ? "" : "s"}`} />
        <StatCard label="Recuperados" value={formatInt(stats.recovered)} hint={stats.recovered ? formatPrice(stats.recoveredValue) : "pagaron tras un recordatorio"} />
        <StatCard
          label="% de recuperación"
          value={`${stats.recoveryRate.toLocaleString("es-CL", { maximumFractionDigits: 1 })}%`}
          hint={stats.reminded ? "de quienes recibieron un recordatorio" : "aún sin recordatorios"}
        />
      </div>
      <p className="text-[0.75rem] text-taupe">
        Un carrito está <strong className="font-medium text-ink">abandonado</strong> cuando tiene joyas, pasó más de 1 hora sin cambios y no se ha pagado. Solo se siguen las
        bolsas de clientas con sesión iniciada. Los recordatorios solo salen a quienes aceptaron recibir novedades y siguen suscritas.
      </p>
      <CartsTable rows={rows} />
    </div>
  );
}
