import { AlertTriangle, ArrowRight, BadgeDollarSign, CreditCard, PackageCheck, ShoppingBag, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { SellersGlanceCard } from "@/components/admin/sellers/dashboard-card";
import { RangePicker } from "@/components/admin/dashboard/range-picker";
import { SalesChart } from "@/components/admin/dashboard/sales-chart";
import { orderStatusMeta, orderStatusOrder } from "@/components/admin/status";
import { HBars } from "@/components/admin/ui/charts";
import { EmptyState, ErrorNotice } from "@/components/admin/ui/empty-state";
import { formatInt, pctChange } from "@/components/admin/ui/format";
import { DateTime, Money } from "@/components/admin/ui/money";
import { PageHeader, Panel } from "@/components/admin/ui/page-header";
import { Skeleton, SkeletonStat } from "@/components/admin/ui/skeleton";
import { StatCard } from "@/components/admin/ui/stat-card";
import { formatPrice } from "@/lib/format";
import { abandonedGlance } from "@/server/admin/carts";
import { customerName, loadOrdersByStatus } from "@/server/admin/orders";
import { resolveRange } from "@/server/admin/range";
import { pricingAlertCounts } from "@/server/admin/pricing";
import { requireAdmin } from "@/server/auth/admin";
import { listOrders } from "@/server/repos/orders";
import { getDashboardStats } from "@/server/repos/stats";
import type { Order } from "@/server/types";

export const metadata: Metadata = { title: "Panel" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function DashboardPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader
        eyebrow="Operación"
        title="Panel"
        description="Cómo va la tienda y qué necesita tu atención hoy."
        actions={
          <Suspense fallback={<Skeleton className="h-9 w-72" />}>
            <PickerSlot searchParams={searchParams} />
          </Suspense>
        }
      />
      <div className="space-y-6">
        <Suspense fallback={<ActionsSkeleton />}>
          <ActionCenter />
        </Suspense>
        <Suspense fallback={null}>
          <SellersGlanceCard />
        </Suspense>
        <Suspense fallback={null}>
          <AbandonedCartsCard />
        </Suspense>
        <Suspense fallback={<StatsSkeleton />}>
          <Stats searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-72" />}>
          <Activity />
        </Suspense>
      </div>
    </>
  );
}

async function PickerSlot({ searchParams }: { searchParams: SP }) {
  await requireAdmin();
  const sp = await searchParams;
  const r = resolveRange({ rango: one(sp.rango), desde: one(sp.desde), hasta: one(sp.hasta) });
  return <RangePicker current={r.key} from={r.from} to={r.to} />;
}

function StatsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => <SkeletonStat key={i} />)}
      </div>
      <Skeleton className="h-80" />
    </div>
  );
}

function ActionsSkeleton() {
  return <Skeleton className="h-28" />;
}

/* ——— Qué requiere acción ——— */

async function ActionCenter() {
  await requireAdmin();
  let paid: Order[], transfers: Order[], preparing: Order[], shipped: Order[];
  try {
    const [p, pending, prep, ship] = await Promise.all([
      loadOrdersByStatus("paid"),
      loadOrdersByStatus("pending_payment"),
      loadOrdersByStatus("preparing"),
      loadOrdersByStatus("shipped"),
    ]);
    paid = p;
    transfers = pending.filter((o) => o.payment.provider === "transferencia");
    preparing = prep;
    shipped = ship;
  } catch {
    return <ErrorNotice description="No pudimos leer los pedidos pendientes." />;
  }
  const noTracking = [...preparing, ...shipped].filter(
    (o) => !o.shipment.trackingNumber && !["retiro", "propio"].includes(o.shipment.carrier),
  );
  const items: { label: string; hint: string; count: number; href: string; icon: ReactNode; sample: Order[] }[] = [
    { label: "Pagados sin preparar", hint: "Listos para armar", count: paid.length, href: "/admin/pedidos?estado=paid", icon: <PackageCheck className="size-4" strokeWidth={1.3} />, sample: paid },
    { label: "Transferencias por confirmar", hint: "Revisa tu banco", count: transfers.length, href: "/admin/pedidos?estado=pending_payment&pago=transferencia", icon: <CreditCard className="size-4" strokeWidth={1.3} />, sample: transfers },
    { label: "Envíos sin seguimiento", hint: "Crea la etiqueta", count: noTracking.length, href: "/admin/envios", icon: <Truck className="size-4" strokeWidth={1.3} />, sample: noTracking },
  ];
  // Precios: productos activos sin costo (sugerencias de baja confianza) y con precio bajo el mínimo sugerido.
  const pricing = await pricingAlertCounts().catch(() => null);
  const priceAlerts = [
    { label: `${pricing?.noCost ?? 0} producto${pricing?.noCost === 1 ? "" : "s"} sin costo (sugerencias de baja confianza)`, count: pricing?.noCost ?? 0, href: "/admin/precios?filtro=sin-costo", tone: "warn" as const },
    { label: `${pricing?.belowMin ?? 0} producto${pricing?.belowMin === 1 ? "" : "s"} con precio bajo el mínimo sugerido`, count: pricing?.belowMin ?? 0, href: "/admin/precios?filtro=bajo-minimo", tone: "bad" as const },
  ].filter((a) => a.count > 0);
  const total = items.reduce((n, i) => n + i.count, 0) + priceAlerts.length;
  return (
    <Panel
      title="Requiere tu acción"
      description={total ? `${total} pendiente${total === 1 ? "" : "s"}` : "Todo al día"}
      bodyClassName="p-0"
    >
      <ul className="grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {items.map((it) => (
          <li key={it.label} className="p-5">
            <Link href={it.href} className="group block">
              <div className="flex items-center justify-between text-bronze">
                {it.icon}
                <ArrowRight className="size-4 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" strokeWidth={1.3} />
              </div>
              <p className="tnum mt-3 font-serif text-[2rem] leading-none text-ink">{it.count}</p>
              <p className="mt-1.5 text-[0.8125rem] text-ink">{it.label}</p>
              <p className="text-[0.75rem] text-taupe">{it.count ? it.hint : "Nada pendiente"}</p>
            </Link>
            {it.sample.slice(0, 3).length > 0 && (
              <ul className="mt-3 space-y-1 border-t border-line pt-3 text-[0.75rem]">
                {it.sample.slice(0, 3).map((o) => (
                  <li key={o.orderNumber} className="flex items-center justify-between gap-2">
                    <Link href={`/admin/pedidos/${o.orderNumber}`} className="text-bronze underline-offset-4 hover:underline">{o.orderNumber}</Link>
                    <span className="truncate text-taupe">{customerName(o)}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {priceAlerts.length > 0 && (
        <ul aria-label="Alertas de precios" className="divide-y divide-line border-t border-line">
          {priceAlerts.map((a) => (
            <li key={a.href}>
              <Link href={a.href} className="group flex items-center gap-3 px-5 py-3 text-[0.8125rem] hover:bg-sand/40">
                <BadgeDollarSign aria-hidden strokeWidth={1.3} className={`size-4 shrink-0 ${a.tone === "bad" ? "text-(--adm-bad)" : "text-(--adm-warn)"}`} />
                <span className="min-w-0 flex-1 text-ink">{a.label}</span>
                <span className="text-[0.75rem] text-bronze underline-offset-4 group-hover:underline">Revisar precios</span>
                <ArrowRight aria-hidden className="size-4 text-bronze" strokeWidth={1.3} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* ——— Carritos abandonados ——— */

async function AbandonedCartsCard() {
  await requireAdmin();
  const glance = await abandonedGlance(30).catch(() => null);
  if (!glance) return null;
  return (
    <Panel title="Carritos abandonados" description="Últimos 30 días, clientas con sesión" bodyClassName="p-0">
      <Link href="/admin/carritos" className="group flex flex-wrap items-center gap-x-8 gap-y-2 px-5 py-4 hover:bg-sand/40">
        <ShoppingBag aria-hidden className="size-4 text-bronze" strokeWidth={1.3} />
        <div>
          <p className="tnum font-serif text-[1.75rem] leading-none text-ink">{formatInt(glance.count)}</p>
          <p className="mt-1 text-[0.75rem] text-taupe">{glance.count === 1 ? "carrito" : "carritos"}</p>
        </div>
        <div>
          <p className="tnum font-serif text-[1.75rem] leading-none text-ink">{formatPrice(glance.value)}</p>
          <p className="mt-1 text-[0.75rem] text-taupe">en joyas esperando</p>
        </div>
        <span className="ml-auto inline-flex items-center gap-1.5 text-[0.75rem] text-bronze underline-offset-4 group-hover:underline">
          Ver carritos <ArrowRight aria-hidden className="size-4" strokeWidth={1.3} />
        </span>
      </Link>
    </Panel>
  );
}

/* ——— KPIs y gráficos ——— */

async function Stats({ searchParams }: { searchParams: SP }) {
  await requireAdmin();
  const sp = await searchParams;
  const r = resolveRange({ rango: one(sp.rango), desde: one(sp.desde), hasta: one(sp.hasta) });
  let cur, prev;
  try {
    [cur, prev] = await Promise.all([
      getDashboardStats({ from: r.from, to: r.to }),
      getDashboardStats({ from: r.prevFrom, to: r.prevTo }),
    ]);
  } catch (error) {
    console.error("[admin/panel]", error instanceof Error ? error.message : error);
    return <ErrorNotice description="No pudimos calcular las estadísticas. Intenta de nuevo en unos minutos." />;
  }
  const revenueSpark = cur.byDay.map((d) => d.revenue);
  const orderSpark = cur.byDay.map((d) => d.orders);
  const statusItems = orderStatusOrder
    .filter((s) => (cur.byStatus[s] ?? 0) > 0)
    .map((s) => ({ label: orderStatusMeta[s].label, value: cur.byStatus[s] }));

  return (
    <>
      <p className="text-[0.75rem] text-taupe">
        Periodo: <strong className="font-medium text-ink">{r.label}</strong> · se compara con el periodo anterior de {r.days} día{r.days === 1 ? "" : "s"}.
        Ingresos y pedidos cuentan solo ventas pagadas.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Ingresos" value={formatPrice(cur.revenue)} delta={pctChange(cur.revenue, prev.revenue)} spark={revenueSpark} />
        <StatCard label="Pedidos" value={formatInt(cur.orders)} delta={pctChange(cur.orders, prev.orders)} spark={orderSpark} />
        <StatCard label="Ticket medio" value={formatPrice(cur.aov)} delta={pctChange(cur.aov, prev.aov)} />
        <StatCard label="Clientes nuevos" value={formatInt(cur.newCustomers)} delta={pctChange(cur.newCustomers, prev.newCustomers)} />
        <StatCard label="Suscriptores" value={formatInt(cur.subscribers)} hint="activos hoy" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel title="Ventas por día" description={r.label}>
          {cur.orders === 0 ? (
            <EmptyState title="Sin ventas en este periodo" description="Prueba con un rango más amplio." className="py-10" />
          ) : (
            <SalesChart days={cur.byDay} />
          )}
        </Panel>
        <Panel title="Pedidos por estado" description="Todos los creados en el periodo">
          {statusItems.length === 0 ? (
            <p className="text-[0.8125rem] text-taupe">Sin pedidos en el periodo.</p>
          ) : (
            <HBars items={statusItems} />
          )}
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Más vendidos" description="Por unidades, en el periodo" bodyClassName="p-0">
          {cur.topProducts.length === 0 ? (
            <EmptyState title="Aún sin ventas" className="py-10" />
          ) : (
            <ol className="divide-y divide-line/70">
              {cur.topProducts.map((p, i) => (
                <li key={p.slug} className="flex items-center gap-3 px-5 py-3">
                  <span className="tnum w-5 font-serif text-[1.0625rem] text-gold-deep">{i + 1}</span>
                  <Link href={`/admin/productos/${p.slug}`} className="min-w-0 flex-1 truncate text-[0.8125rem] text-ink hover:text-bronze">{p.name}</Link>
                  <span className="tnum text-[0.75rem] text-taupe">{p.units} ud.</span>
                  <Money value={p.revenue} className="w-24 text-right text-[0.8125rem]" />
                </li>
              ))}
            </ol>
          )}
        </Panel>
        <Panel
          title="Alertas de stock bajo"
          description="En o bajo el umbral configurado"
          action={<Link href="/admin/inventario" className="text-[0.75rem] text-bronze underline-offset-4 hover:underline">Ver inventario</Link>}
          bodyClassName="p-0"
        >
          {cur.lowStock.length === 0 ? (
            <EmptyState title="Stock en orden" description="Ninguna variante está bajo el umbral." className="py-10" />
          ) : (
            <ul className="divide-y divide-line/70">
              {cur.lowStock.slice(0, 8).map((s, i) => (
                <li key={`${s.slug}-${i}`} className="flex items-center gap-3 px-5 py-3">
                  <AlertTriangle className={`size-4 shrink-0 ${s.stock === 0 ? "text-(--adm-bad)" : "text-(--adm-warn)"}`} strokeWidth={1.3} />
                  <Link href={`/admin/productos/${s.slug}`} className="min-w-0 flex-1 truncate text-[0.8125rem] text-ink hover:text-bronze">{s.name}</Link>
                  <span className={`tnum text-[0.75rem] font-medium ${s.stock === 0 ? "text-(--adm-bad)" : "text-(--adm-warn)"}`}>
                    {s.stock === 0 ? "Agotado" : `${s.stock} ud.`}
                  </span>
                </li>
              ))}
              {cur.lowStock.length > 8 && (
                <li className="px-5 py-2.5 text-[0.75rem] text-taupe">y {cur.lowStock.length - 8} más…</li>
              )}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

/* ——— Actividad reciente ——— */

async function Activity() {
  await requireAdmin();
  let recent: Order[];
  try {
    recent = (await listOrders({ limit: 25 })).items;
  } catch {
    return null;
  }
  const events = recent
    .flatMap((o) => o.timeline.map((t) => ({ ...t, order: o })))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 10);
  return (
    <Panel title="Actividad reciente" bodyClassName="p-0">
      {events.length === 0 ? (
        <EmptyState title="Sin actividad todavía" description="Los movimientos de los pedidos aparecerán aquí." className="py-10" />
      ) : (
        <ul className="divide-y divide-line/70">
          {events.map((e, i) => (
            <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-[0.8125rem]">
              <DateTime value={e.at} className="w-36 shrink-0 text-[0.75rem] text-taupe" />
              <Link href={`/admin/pedidos/${e.order.orderNumber}`} className="font-medium text-ink hover:text-bronze">{e.order.orderNumber}</Link>
              <span className="text-taupe">
                {e.status === "note" ? "Nota" : orderStatusMeta[e.status].label}
                {e.note ? ` · ${e.note}` : ""}
              </span>
              <span className="ml-auto text-[0.75rem] text-taupe">{customerName(e.order)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
