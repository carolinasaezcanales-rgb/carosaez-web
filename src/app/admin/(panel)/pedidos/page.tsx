import type { Metadata } from "next";
import { Suspense } from "react";
import { OrdersTable } from "@/components/admin/orders/orders-table";
import type { OrderRow } from "@/components/admin/orders/types";
import { carrierLabel, paymentLabel } from "@/components/admin/status";
import { ErrorNotice } from "@/components/admin/ui/empty-state";
import { DateRangeFilter, FilterBar, SearchFilter, SelectFilter } from "@/components/admin/ui/filter-bar";
import { santiagoDay } from "@/components/admin/ui/format";
import { PageHeader } from "@/components/admin/ui/page-header";
import { SkeletonTable } from "@/components/admin/ui/skeleton";
import { TabNav } from "@/components/admin/ui/tabs";
import { customerName, loadRecentOrders, orderItemCount } from "@/server/admin/orders";
import { requireAdmin } from "@/server/auth/admin";
import { normalize } from "@/lib/utils";
import type { Order, OrderStatus } from "@/server/types";

export const metadata: Metadata = { title: "Pedidos" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function PedidosPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader eyebrow="Operación" title="Pedidos" description="Todas las ventas: estado de pago, preparación y despacho." />
      <Suspense fallback={<SkeletonTable rows={10} cols={6} />}>
        <OrdersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const tabs: { value: string; label: string; statuses?: OrderStatus[] }[] = [
  { value: "", label: "Todos" },
  { value: "paid", label: "Por preparar", statuses: ["paid"] },
  { value: "preparing", label: "Preparando", statuses: ["preparing"] },
  { value: "shipped", label: "Enviados", statuses: ["shipped"] },
  { value: "delivered", label: "Entregados", statuses: ["delivered"] },
  { value: "pending_payment", label: "Pago pendiente", statuses: ["pending_payment"] },
  { value: "closed", label: "Cerrados", statuses: ["cancelled", "refunded", "payment_failed"] },
];

function toRow(o: Order): OrderRow {
  return {
    orderNumber: o.orderNumber,
    createdAt: o.createdAt,
    status: o.status,
    customerName: customerName(o),
    email: o.customer.email,
    phone: o.customer.phone,
    region: o.address.region,
    comuna: o.address.comuna,
    address: `${o.address.address}${o.address.apartment ? `, ${o.address.apartment}` : ""}`,
    items: orderItemCount(o),
    itemsText: o.lines.map((l) => `${l.quantity}× ${l.name}${l.option ? ` (${l.option})` : ""}`).join(" | "),
    subtotal: o.subtotal,
    discount: o.discount?.amount ?? 0,
    shipping: o.shippingPrice,
    total: o.total,
    payment: o.payment.provider,
    carrier: o.shipment.carrier,
    service: o.shipment.serviceName,
    tracking: o.shipment.trackingNumber ?? "",
  };
}

async function OrdersContent({ searchParams }: { searchParams: SP }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = normalize(one(sp.q));
  const estado = one(sp.estado);
  const carrier = one(sp.transportista);
  const pago = one(sp.pago);
  const desde = one(sp.desde);
  const hasta = one(sp.hasta);

  let orders: Order[];
  try {
    orders = await loadRecentOrders();
  } catch (error) {
    console.error("[admin/pedidos]", error instanceof Error ? error.message : error);
    return <ErrorNotice description="No pudimos leer los pedidos. Revisa la conexión con la base de datos e intenta de nuevo." />;
  }

  const matches = (o: Order, ignoreTab = false) => {
    if (!ignoreTab && estado) {
      const tab = tabs.find((t) => t.value === estado);
      if (tab?.statuses ? !tab.statuses.includes(o.status) : o.status !== estado) return false;
    }
    if (carrier && o.shipment.carrier !== carrier) return false;
    if (pago && o.payment.provider !== pago) return false;
    const day = santiagoDay(o.createdAt);
    if (desde && day < desde) return false;
    if (hasta && day > hasta) return false;
    if (q) {
      const hay = normalize(
        [o.orderNumber, o.customer.email, o.customer.firstName, o.customer.lastName, o.customer.phone, o.shipment.trackingNumber, o.address.comuna].join(" "),
      );
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const rows = orders.filter((o) => matches(o)).map(toRow);
  const base = orders.filter((o) => matches(o, true));
  const filtered = Boolean(q || estado || carrier || pago || desde || hasta);

  const keep = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (k !== "estado" && k !== "page" && typeof v === "string" && v) keep.set(k, v);
  const href = (value: string) => {
    const p = new URLSearchParams(keep);
    if (value) p.set("estado", value);
    const qs = p.toString();
    return qs ? `/admin/pedidos?${qs}` : "/admin/pedidos";
  };

  return (
    <>
      <TabNav
        current={estado}
        items={tabs.map((t) => ({
          value: t.value,
          label: t.label,
          href: href(t.value),
          count: t.statuses ? base.filter((o) => t.statuses!.includes(o.status)).length : base.length,
        }))}
      />
      <FilterBar>
        <SearchFilter placeholder="Número, cliente, correo, seguimiento…" label="Buscar pedidos" />
        <SelectFilter param="transportista" label="Transportista" options={Object.entries(carrierLabel).map(([value, label]) => ({ value, label }))} />
        <SelectFilter param="pago" label="Pago" options={Object.entries(paymentLabel).map(([value, label]) => ({ value, label }))} />
        <DateRangeFilter />
      </FilterBar>
      <OrdersTable rows={rows} filtered={filtered} />
      {orders.length >= 1000 && (
        <p className="mt-3 text-[0.75rem] text-taupe">Se muestran los 1.000 pedidos más recientes.</p>
      )}
    </>
  );
}

