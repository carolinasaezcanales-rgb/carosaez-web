import { ArrowRight, Banknote, Check, Handshake, MapPin, MousePointerClick, ShoppingBag } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { HBars } from "@/components/admin/ui/charts";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { formatInt } from "@/components/admin/ui/format";
import { Panel } from "@/components/admin/ui/page-header";
import { StatCard } from "@/components/admin/ui/stat-card";
import { ButtonLink } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ActivityChart } from "./activity-chart";
import { commissionStatusMeta } from "./labels";
import type { GeoRow, OverviewData, RankRow } from "./types";

const pct = (n: number) => `${(n * 100).toFixed(n > 0 && n < 0.1 ? 1 : 0).replace(".", ",")} %`;

function Kpi({ label, value, icon, children, className }: { label: string; value: ReactNode; icon: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col rounded-[3px] border border-line bg-ivory p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="eyebrow text-[0.625rem] text-taupe">{label}</p>
        <span className="text-bronze">{icon}</span>
      </div>
      <p className="tnum mt-3 font-serif text-[1.875rem] leading-none text-ink">{value}</p>
      <dl className="mt-4 space-y-1.5 border-t border-line pt-3 text-[0.8125rem]">{children}</dl>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-taupe">{label}</dt>
      <dd className={cn("tnum text-right text-ink", strong && "font-medium")}>{value}</dd>
    </div>
  );
}

function Rank({ title, description, rows, unit, unitOne }: { title: string; description: string; rows: RankRow[]; unit: string; unitOne: string }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <Panel title={title} description={description} bodyClassName="p-0">
      {rows.length === 0 ? (
        <EmptyState className="py-8" title="Sin datos aún" description="Aparecerán con las primeras ventas y clics." />
      ) : (
        <ol className="divide-y divide-line/60">
          {rows.map((r, i) => (
            <li key={r.slug} className="px-5 py-3">
              <div className="flex items-baseline justify-between gap-3 text-[0.8125rem]">
                <Link href={`/admin/revendedoras/${r.slug}`} className="min-w-0 truncate text-ink hover:text-bronze">
                  <span className="tnum mr-2 text-taupe">{i + 1}.</span>
                  {r.name}
                </Link>
                <span className="tnum shrink-0 text-ink">
                  {formatInt(r.value)} <span className="text-[0.6875rem] text-taupe">{r.value === 1 ? unitOne : unit}</span>
                </span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-sand" aria-hidden>
                <div className="h-full rounded-full bg-(--adm-chart-1)" style={{ width: `${Math.max(4, (r.value / max) * 100)}%` }} />
              </div>
              <p className="mt-1 text-[0.6875rem] text-taupe">{r.sub}</p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

function Geo({ title, description, rows }: { title: string; description: string; rows: GeoRow[] }) {
  return (
    <Panel title={title} description={description}>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-[0.8125rem] text-taupe">Aún no hay clics con ubicación.</p>
      ) : (
        <HBars items={rows.map((r) => ({ label: r.label, value: r.value, sub: r.sub }))} />
      )}
    </Panel>
  );
}

export function Overview({ data }: { data: OverviewData }) {
  const { sellers, clicks, commissions, withdrawals, alerts } = data;

  if (sellers.total === 0) {
    return (
      <Panel bodyClassName="p-0">
        <EmptyState
          icon={Handshake}
          title="Aún no hay vendedoras"
          description="Cuando alguien se registre con tu enlace privado, aquí verás sus clics, ventas y retiros. Copia el enlace en Configuración y envíaselo por WhatsApp."
          action={
            <ButtonLink href="/admin/revendedoras?vista=configuracion" variant="gold" size="sm">
              Ver enlace de registro
            </ButtonLink>
          }
        />
      </Panel>
    );
  }

  const attention: { key: string; text: string; href: string; tone: "warn" | "bad" | "info" }[] = [];
  if (alerts.requested.count > 0)
    attention.push({
      key: "wd",
      text: `${alerts.requested.count} retiro${alerts.requested.count === 1 ? "" : "s"} por pagar (${formatPrice(alerts.requested.amount)})`,
      href: "/admin/revendedoras?vista=retiros",
      tone: "warn",
    });
  if (alerts.activeWithoutBank.length > 0)
    attention.push({
      key: "bank",
      text: `${alerts.activeWithoutBank.length} vendedora${alerts.activeWithoutBank.length === 1 ? "" : "s"} activa${alerts.activeWithoutBank.length === 1 ? "" : "s"} sin cuenta bancaria`,
      href: "/admin/revendedoras?vista=vendedoras&estado=active",
      tone: "info",
    });
  if (alerts.selfSales > 0)
    attention.push({
      key: "self",
      text: `${alerts.selfSales} autoventa${alerts.selfSales === 1 ? "" : "s"} bloqueada${alerts.selfSales === 1 ? "" : "s"} (sin comisión)`,
      href: "/admin/revendedoras?vista=vendedoras",
      tone: "bad",
    });
  if (alerts.pending > 0)
    attention.push({
      key: "pending",
      text: `${alerts.pending} registro${alerts.pending === 1 ? "" : "s"} en proceso sin verificar el código`,
      href: "/admin/revendedoras?vista=vendedoras&estado=pending",
      tone: "info",
    });

  const toneDot = { warn: "bg-(--adm-warn)", bad: "bg-(--adm-bad)", info: "bg-(--adm-info)" } as const;
  const countries = data.countries.length > 1;

  return (
    <div className="space-y-6">
      <Panel
        title="Requiere tu atención"
        description={attention.length ? `${attention.length} aviso${attention.length === 1 ? "" : "s"}` : "Todo al día"}
        bodyClassName="p-0"
      >
        {attention.length === 0 ? (
          <p className="flex items-center gap-2.5 px-5 py-4 text-[0.8125rem] text-taupe">
            <Check className="size-4 text-(--adm-ok)" strokeWidth={1.5} aria-hidden /> No hay retiros por pagar ni cuentas por revisar.
          </p>
        ) : (
          <ul className="divide-y divide-line/60">
            {attention.map((a) => (
              <li key={a.key}>
                <Link href={a.href} className="group flex items-center gap-3 px-5 py-3 text-[0.8125rem] text-ink transition-colors hover:bg-cream/70">
                  <span aria-hidden className={cn("size-2 shrink-0 rounded-full", toneDot[a.tone])} />
                  <span className="min-w-0 flex-1">{a.text}</span>
                  <ArrowRight className="size-3.5 text-taupe transition-transform group-hover:translate-x-0.5" strokeWidth={1.4} aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Registradas" value={formatInt(sellers.active)} icon={<Handshake className="size-4" strokeWidth={1.3} />} hint={`Activas · ${sellers.total} en total`} />
        <StatCard label="En proceso" value={formatInt(sellers.pending)} hint="Iniciaron el registro y no verificaron el código" />
        <StatCard label="Suspendidas" value={formatInt(sellers.suspended)} hint="Sin acceso al portal" />
        <StatCard
          label="Conversión (30 d)"
          value={data.conversion === null ? "—" : pct(data.conversion)}
          hint={`${formatInt(data.sales30)} venta${data.sales30 === 1 ? "" : "s"} / ${formatInt(clicks.d30)} clics`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Kpi label="Enlaces abiertos" value={formatInt(clicks.d30)} icon={<MousePointerClick className="size-4" strokeWidth={1.3} />}>
          <Line label="Últimos 7 días" value={formatInt(clicks.d7)} />
          <Line label="Últimos 30 días" value={formatInt(clicks.d30)} />
          <Line label="Total histórico" value={formatInt(clicks.total)} />
          <Line label="Visitantes únicos (30 d)" value={`≈ ${formatInt(clicks.unique30)}`} strong />
        </Kpi>
        <Kpi label="Ventas atribuidas" value={formatInt(data.salesValid.count)} icon={<ShoppingBag className="size-4" strokeWidth={1.3} />}>
          {(["pending", "available", "paid", "void"] as const).map((s) => (
            <Line key={s} label={commissionStatusMeta[s].label} value={`${commissions[s].count} · ${formatPrice(commissions[s].amount)}`} strong={s === "available"} />
          ))}
        </Kpi>
        <Kpi label="Retiros" value={formatInt(withdrawals.requested.count)} icon={<Banknote className="size-4" strokeWidth={1.3} />}>
          <Line label="Pendientes de pago" value={`${withdrawals.requested.count} · ${formatPrice(withdrawals.requested.amount)}`} strong />
          <Line label="Pagados" value={`${withdrawals.paid.count} · ${formatPrice(withdrawals.paid.amount)}`} />
          <Line label="Rechazados" value={withdrawals.rejected.count} />
          <Line label="Base vendida (sin anuladas)" value={formatPrice(data.salesValid.base)} />
        </Kpi>
      </div>

      <Panel title="Clics y ventas" description="Últimos 30 días, hora de Santiago.">
        <ActivityChart points={data.series} />
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Rank title="Top vendedoras por ventas" description="Ventas entregadas (comisión disponible o pagada)." rows={data.topBySales} unit="ventas" unitOne="venta" />
        <Rank title="Top vendedoras por clics" description="Enlaces abiertos en los últimos 30 días." rows={data.topByClicks} unit="clics" unitOne="clic" />
      </div>

      <section aria-labelledby="geo-title">
        <h2 id="geo-title" className="mb-3 flex items-center gap-2 font-serif text-[1.0625rem] text-ink">
          <MapPin className="size-4 text-bronze" strokeWidth={1.3} aria-hidden /> De dónde abren los enlaces
        </h2>
        <div className={cn("grid gap-6", countries ? "lg:grid-cols-3" : "lg:grid-cols-2")}>
          <Geo title="Ciudades" description="Últimos 30 días." rows={data.cities} />
          <Geo title="Regiones" description="Últimos 30 días." rows={data.regions} />
          {countries && <Geo title="Países" description="Últimos 30 días." rows={data.countries} />}
        </div>
      </section>
    </div>
  );
}
