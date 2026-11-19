import { ArrowLeft, Banknote, Hourglass, Landmark, PiggyBank, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { DetailTabs } from "@/components/admin/sellers/detail-tabs";
import { CopyField } from "@/components/admin/sellers/copy-field";
import { accountTypeLabels, sellerStatusMeta } from "@/components/admin/sellers/labels";
import { NotesEditor } from "@/components/admin/sellers/notes-editor";
import { SellerActions } from "@/components/admin/sellers/seller-actions";
import { Badge } from "@/components/admin/ui/badge";
import { ErrorNotice } from "@/components/admin/ui/empty-state";
import { formatInt } from "@/components/admin/ui/format";
import { DateTime, Money } from "@/components/admin/ui/money";
import { PageHeader, Panel } from "@/components/admin/ui/page-header";
import { SkeletonPage } from "@/components/admin/ui/skeleton";
import { StatCard } from "@/components/admin/ui/stat-card";
import { formatPrice } from "@/lib/format";
import { loadSellerDetail } from "@/server/admin/sellers-data";
import { requireAdmin } from "@/server/auth/admin";

export const metadata: Metadata = { title: "Vendedora" };

export default function VendedoraPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <>
      <Link href="/admin/revendedoras?vista=vendedoras" className="mb-5 inline-flex items-center gap-2 text-[0.75rem] text-taupe transition-colors hover:text-ink">
        <ArrowLeft className="size-3.5" strokeWidth={1.4} /> Revendedoras
      </Link>
      <Suspense fallback={<SkeletonPage />}>
        <Detail params={params} />
      </Suspense>
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-[0.8125rem]">
      <dt className="shrink-0 text-taupe">{label}</dt>
      <dd className="min-w-0 text-right text-ink">{children}</dd>
    </div>
  );
}

async function Detail({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const { slug } = await params;
  let data: Awaited<ReturnType<typeof loadSellerDetail>>;
  try {
    data = await loadSellerDetail(decodeURIComponent(slug).toLowerCase());
  } catch (error) {
    console.error("[admin/revendedoras/detalle]", error instanceof Error ? error.message : error);
    return <ErrorNotice description="No pudimos leer los datos de la vendedora." />;
  }
  if (!data) notFound();
  const { seller, wallet, stats } = data;
  const status = sellerStatusMeta[seller.status];

  return (
    <>
      <PageHeader
        eyebrow="Vendedora"
        title={seller.name}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Badge tone={status.tone}>{status.label}</Badge>
            {seller.isTest && <Badge tone="neutral" dot={false}>Datos de prueba</Badge>}
            <span>{seller.email}</span>
            {seller.city && <span>{[seller.city, seller.region].filter(Boolean).join(", ")}</span>}
          </span>
        }
        actions={<SellerActions seller={seller} variant="header" />}
      />

      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Por abonar" value={<Money value={wallet.pending} />} icon={<Hourglass className="size-4" strokeWidth={1.3} />} hint="Ventas pagadas, aún sin entregar" />
          <StatCard
            label="Disponible"
            value={<Money value={wallet.available} />}
            icon={<PiggyBank className="size-4" strokeWidth={1.3} />}
            hint={wallet.requested > 0 ? `${formatPrice(wallet.requested)} en retiro solicitado` : wallet.available > 0 ? "Puede pedir retiro" : "Sin saldo para retirar"}
          />
          <StatCard label="Retirado" value={<Money value={wallet.withdrawn} />} icon={<Banknote className="size-4" strokeWidth={1.3} />} hint="Retiros ya transferidos" />
          <StatCard label="Total ganado" value={<Money value={wallet.lifetime} />} icon={<Sparkles className="size-4" strokeWidth={1.3} />} hint={`${formatInt(stats.sales)} venta${stats.sales === 1 ? "" : "s"} · base ${formatPrice(stats.base)}`} />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Panel title="Ficha" className="min-w-0 lg:col-span-1">
            <dl className="divide-y divide-line/60">
              <Row label="Celular">{seller.phone || "—"}</Row>
              <Row label="Correo">
                <span className="break-all">{seller.email}</span>
              </Row>
              <Row label="Ciudad">{seller.city || "—"}</Row>
              <Row label="Región">{seller.region || "—"}</Row>
              <Row label="RUT">{seller.rut || "—"}</Row>
              <Row label="Enlace personal">
                <CopyField value={seller.link} label="enlace" mono />
              </Row>
              <Row label="Se registró">
                <DateTime value={seller.createdAt} />
              </Row>
              <Row label="Activó su cuenta">
                <DateTime value={seller.activatedAt} />
              </Row>
              <Row label="Último ingreso">
                <DateTime value={seller.lastLoginAt} />
              </Row>
              <Row label="Clics">
                <span className="tnum">
                  {formatInt(stats.clicks7)} (7 d) · {formatInt(stats.clicks30)} (30 d) · {formatInt(stats.total)} total
                </span>
              </Row>
              <Row label="Visitantes únicos (30 d)">
                <span className="tnum">≈ {formatInt(stats.unique30)}</span>
              </Row>
            </dl>
          </Panel>

          <Panel title="Cuentas bancarias" description="Donde le transferimos sus retiros." className="min-w-0 lg:col-span-1">
            {seller.bankAccounts.length === 0 ? (
              <div className="flex flex-col items-center py-6 text-center">
                <Landmark className="mb-2 size-6 text-taupe" strokeWidth={1.2} aria-hidden />
                <p className="text-[0.8125rem] text-ink">Aún no registra una cuenta bancaria.</p>
                <p className="mt-1 text-[0.75rem] text-taupe">Sin cuenta no puede pedir retiros.</p>
              </div>
            ) : (
              <ul className="space-y-3">
                {seller.bankAccounts.map((a) => (
                  <li key={a.id} className="rounded-[2px] border border-line bg-cream/60 p-3.5 text-[0.8125rem]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium text-ink">{a.bank}</p>
                      {a.isDefault && <Badge tone="gold">Predeterminada</Badge>}
                    </div>
                    <p className="mt-0.5 text-taupe">{accountTypeLabels[a.accountType] ?? a.accountType}</p>
                    <dl className="mt-2 space-y-0.5">
                      <Row label="N° de cuenta">
                        <CopyField value={a.accountNumber} label="número de cuenta" />
                      </Row>
                      <Row label="Titular">{a.holderName}</Row>
                      <Row label="RUT">
                        <CopyField value={a.holderRut} label="RUT" />
                      </Row>
                      <Row label="Correo">
                        <span className="break-all">{a.email}</span>
                      </Row>
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Notas internas" className="min-w-0 lg:col-span-1">
            <NotesEditor email={seller.email} initial={seller.notes ?? ""} />
          </Panel>
        </div>

        <DetailTabs commissions={data.commissions} clicks={data.clicks} withdrawals={data.withdrawals} audit={data.audit} />
      </div>
    </>
  );
}
