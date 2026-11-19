import { AlertTriangle, CheckCheck, PackageCheck, Tag, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ShipActions } from "@/components/admin/shipping/ship-actions";
import { ModeBadge } from "@/components/admin/shipping/mode-badge";
import { hasIncident, labelErrorText, modeMeta, needsLabel, relativeLabelPath, isSimulatedShipment } from "@/components/admin/shipping/model";
import { PickupCard } from "@/components/admin/shipping/pickup-card";
import { integrationInfo, loadSenderIssues } from "@/components/admin/shipping/server";
import { ShipmentsTable, type ShipRow } from "@/components/admin/shipping/shipments-table";
import { Badge } from "@/components/admin/ui/badge";
import { ErrorNotice } from "@/components/admin/ui/empty-state";
import { santiagoDay } from "@/components/admin/ui/format";
import { PageHeader, Panel } from "@/components/admin/ui/page-header";
import { StatCard } from "@/components/admin/ui/stat-card";
import { TabNav } from "@/components/admin/ui/tabs";
import { customerName, loadOrdersByStatus } from "@/server/admin/orders";
import { requireAdmin } from "@/server/auth/admin";
import type { Order } from "@/server/types";

export const metadata: Metadata = { title: "Envíos" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function EnviosPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader
        eyebrow="Operación"
        title="Envíos"
        description="Genera e imprime las etiquetas de Chilexpress, cierra el retiro del día y sigue cada paquete."
      />
      <Suspense fallback={<div className="adm-skel h-96" />}>
        <Board searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const views = [
  { value: "por-generar", label: "Por generar" },
  { value: "listas", label: "Etiquetas listas" },
  { value: "en-camino", label: "En tránsito" },
  { value: "entregados", label: "Entregadas" },
  { value: "incidencias", label: "Con incidencias" },
  { value: "otros", label: "Otros por despachar" },
];

function labelState(o: Order): ShipRow["label"] {
  const s = o.shipment;
  if (s.carrier !== "chilexpress") return "na";
  if (s.labelUrl) return "ready";
  if (s.labelError) return "error";
  return "pending";
}

function toRow(o: Order): ShipRow {
  return {
    orderNumber: o.orderNumber,
    status: o.status,
    createdAt: o.createdAt,
    customerName: customerName(o),
    comuna: o.address.comuna,
    region: o.address.region,
    carrier: o.shipment.carrier,
    service: o.shipment.serviceName,
    tracking: o.shipment.trackingNumber ?? "",
    trackingUrl: o.shipment.trackingUrl,
    labelUrl: o.shipment.labelUrl,
    simulated: isSimulatedShipment(o.shipment),
    shippedAt: o.shipment.shippedAt,
    chilexpress: o.shipment.carrier === "chilexpress",
    label: labelState(o),
    labelPath: relativeLabelPath(o.shipment.labelUrl),
    labelError: labelErrorText(o.shipment),
    incident: o.status !== "delivered" && hasIncident(o.shipment),
    certificate: o.shipment.certificateNumber ? String(o.shipment.certificateNumber) : undefined,
  };
}

async function Board({ searchParams }: { searchParams: SP }) {
  await requireAdmin();
  const sp = await searchParams;
  const raw = Array.isArray(sp.vista) ? sp.vista[0] : sp.vista;
  const view = views.some((v) => v.value === raw) ? raw! : "por-generar";

  let paid: Order[], preparing: Order[], shipped: Order[], delivered: Order[];
  try {
    [paid, preparing, shipped, delivered] = await Promise.all([
      loadOrdersByStatus("paid"),
      loadOrdersByStatus("preparing"),
      loadOrdersByStatus("shipped"),
      loadOrdersByStatus("delivered", 50),
    ]);
  } catch {
    return <ErrorNotice description="No pudimos leer los envíos." />;
  }

  const toDispatch = [...paid, ...preparing];
  const pendingLabel = toDispatch.filter(needsLabel);
  const ready = toDispatch.filter((o) => o.shipment.carrier === "chilexpress" && o.shipment.labelUrl);
  const others = toDispatch.filter((o) => o.shipment.carrier !== "chilexpress");
  const incidents = [...shipped, ...toDispatch].filter((o) => hasIncident(o.shipment));
  const today = santiagoDay(new Date());
  const deliveredToday = delivered.filter((o) => santiagoDay(o.shipment.deliveredAt ?? o.updatedAt) === today);

  const byView: Record<string, Order[]> = {
    "por-generar": pendingLabel,
    listas: ready,
    "en-camino": shipped,
    entregados: delivered,
    incidencias: incidents,
    otros: others,
  };

  const integration = integrationInfo();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <ShipActions pending={pendingLabel.map((o) => o.orderNumber)} />
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Por generar" value={pendingLabel.length} icon={<Tag className="size-4" strokeWidth={1.3} />} hint={pendingLabel.length ? "Pedidos pagados sin etiqueta" : "Todo al día"} />
        <StatCard label="En tránsito" value={shipped.length} icon={<Truck className="size-4" strokeWidth={1.3} />} hint="Ya salieron de la tienda" />
        <StatCard label="Entregadas hoy" value={deliveredToday.length} icon={<CheckCheck className="size-4" strokeWidth={1.3} />} />
        <StatCard
          label="Incidencias"
          value={incidents.length}
          icon={<AlertTriangle className="size-4" strokeWidth={1.3} />}
          hint={incidents.length ? "Revisa estos envíos" : "Sin problemas"}
          className={incidents.length ? "border-(--adm-bad)/50" : undefined}
        />
      </div>

      <Suspense fallback={<div className="adm-skel h-28" />}>
        <IntegrationBanner />
      </Suspense>

      <PickupCard testMode={integration.mode === "test"} />

      <div className="space-y-4">
        <TabNav
          current={view}
          items={views.map((v) => ({ value: v.value, label: v.label, href: `/admin/envios?vista=${v.value}`, count: byView[v.value].length }))}
        />
        <ShipmentsTable rows={byView[view].map(toRow)} view={view} />
      </div>
    </div>
  );
}

/** Estado de la integración con Chilexpress y qué paso sigue (lenguaje simple, sin claves). */
async function IntegrationBanner() {
  const info = integrationInfo();
  const sender = await loadSenderIssues().catch(() => null);
  const next: string[] = [];
  if (info.mode === "simulado") next.push("Falta conectar Chilexpress: pide las claves de Envíos y tu Tarjeta de Cliente (TCC) y se activarán solas.");
  if (info.mode === "test") next.push("Las etiquetas son de prueba. Para despachar de verdad escribe a soporteintegraciones@chilexpress.cl y pide las credenciales de producción con tu TCC.");
  if (info.mode === "production" && !sender?.issues.length) next.push("Todo listo: las etiquetas que generes son reales y Chilexpress las cobra.");
  if (sender?.issues.length) next.push("Completa los datos del remitente en Ajustes para poder generar etiquetas.");

  return (
    <Panel title="Conexión con Chilexpress" description={modeMeta[info.mode].help}>
      <div className="mb-4">
        <ModeBadge mode={info.mode} />
      </div>
      <ul className="grid gap-3 sm:grid-cols-3">
        <Item ok={info.mode !== "simulado"} title="Envíos y etiquetas" text={info.mode === "simulado" ? "Sin credenciales" : info.mode === "test" ? "Ambiente de prueba" : "Ambiente real"} />
        <Item ok={info.tcc} title="Tarjeta de Cliente (TCC)" text={info.tcc ? "Configurada" : "No configurada"} />
        <Item ok={info.quoter} title="Cotizador" text={info.quoter ? "Activo: tarifas en vivo" : "Aún no activo"} />
      </ul>
      {!info.quoter && (
        <p className="mt-3 flex gap-2 text-[0.8125rem] text-taupe">
          <PackageCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-bronze" strokeWidth={1.3} />
          <span>
            El Cotizador de Chilexpress aún no está activo: las tarifas usan la tabla de respaldo. Puedes editarla en{" "}
            <Link href="/admin/ajustes" className="text-bronze underline-offset-4 hover:underline">Ajustes</Link>.
          </span>
        </p>
      )}
      {sender?.issues.length ? (
        <ul className="mt-3 space-y-1.5">
          {sender.issues.map((i) => (
            <li key={i.id} className="flex gap-2 text-[0.8125rem] text-ink">
              <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-(--adm-warn)" strokeWidth={1.4} /> {i.text}
            </li>
          ))}
        </ul>
      ) : null}
      {next.length > 0 && (
        <p className="mt-4 border-t border-line pt-3 text-[0.8125rem] text-ink">
          <span className="eyebrow mr-2 text-[0.5625rem] text-bronze">Qué sigue</span>
          {next.join(" ")}
        </p>
      )}
    </Panel>
  );
}

function Item({ ok, title, text }: { ok: boolean; title: string; text: string }) {
  return (
    <li className="flex items-start justify-between gap-3 rounded-[2px] border border-line bg-cream/50 px-4 py-3">
      <div>
        <p className="text-[0.875rem] text-ink">{title}</p>
        <p className="text-[0.75rem] text-taupe">{text}</p>
      </div>
      <Badge tone={ok ? "ok" : "neutral"}>{ok ? "Listo" : "Pendiente"}</Badge>
    </li>
  );
}
