import { ArrowLeft, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge, StatusBadge } from "@/components/admin/ui/badge";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { formatInt } from "@/components/admin/ui/format";
import { DateTime, Money } from "@/components/admin/ui/money";
import { PageHeader, Panel } from "@/components/admin/ui/page-header";
import { SkeletonPage } from "@/components/admin/ui/skeleton";
import { StatCard } from "@/components/admin/ui/stat-card";
import { requireAdmin } from "@/server/auth/admin";
import { getCustomer } from "@/server/repos/customers";
import { isRevenueStatus } from "@/server/repos/domain";
import { listOrders } from "@/server/repos/orders";
import { getSubscriber } from "@/server/repos/subscribers";

export const metadata: Metadata = { title: "Cliente" };

export default function ClientePage({ params }: { params: Promise<{ email: string }> }) {
  return (
    <Suspense fallback={<SkeletonPage />}>
      <CustomerDetail params={params} />
    </Suspense>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-[0.8125rem]">
      <dt className="text-taupe">{label}</dt>
      <dd className="min-w-0 text-right text-ink">{children}</dd>
    </div>
  );
}

async function CustomerDetail({ params }: { params: Promise<{ email: string }> }) {
  await requireAdmin();
  const email = decodeURIComponent((await params).email).trim().toLowerCase();
  const [customer, orders, sub] = await Promise.all([
    getCustomer(email).catch(() => null),
    listOrders({ email, limit: 200 }).then((r) => r.items).catch(() => []),
    getSubscriber(email).catch(() => null),
  ]);
  if (!customer && orders.length === 0) notFound();

  const paid = orders.filter((o) => isRevenueStatus(o.status));
  const spent = paid.reduce((n, o) => n + o.total, 0);
  const first = orders.at(-1);
  const name = customer ? `${customer.firstName ?? ""} ${customer.lastName ?? ""}`.trim() : "";
  const fallbackName = first ? `${first.customer.firstName} ${first.customer.lastName}`.trim() : "";
  const display = name || fallbackName || email;
  const phone = customer?.phone || first?.customer.phone || "";
  const addresses = customer?.addresses ?? [];

  return (
    <>
      <Link href="/admin/clientes" className="mb-5 inline-flex items-center gap-2 text-[0.75rem] text-taupe transition-colors hover:text-ink">
        <ArrowLeft className="size-3.5" strokeWidth={1.4} /> Clientes
      </Link>
      <PageHeader eyebrow="Cliente" title={display} description={email} />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Gasto total" value={<Money value={spent} />} hint={`${paid.length} compra${paid.length === 1 ? "" : "s"} pagada${paid.length === 1 ? "" : "s"}`} />
        <StatCard label="Pedidos" value={formatInt(orders.length)} hint="incluye cancelados" />
        <StatCard
          label="Ticket medio"
          value={<Money value={paid.length ? Math.round(spent / paid.length) : 0} />}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel title="Pedidos" bodyClassName="p-0">
          {orders.length === 0 ? (
            <EmptyState title="Sin pedidos todavía" className="py-10" />
          ) : (
            <ul className="divide-y divide-line/70">
              {orders.map((o) => (
                <li key={o.orderNumber} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-[0.8125rem]">
                  <Link href={`/admin/pedidos/${o.orderNumber}`} className="font-medium text-ink underline-offset-4 hover:text-bronze hover:underline">{o.orderNumber}</Link>
                  <DateTime value={o.createdAt} variant="date" className="text-taupe" />
                  <StatusBadge status={o.status} />
                  <span className="ml-auto"><Money value={o.total} className="font-medium" /></span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <aside className="space-y-6">
          <Panel title="Contacto">
            <dl>
              <Row label="Correo">
                <a href={`mailto:${email}`} className="inline-flex items-center gap-1.5 text-bronze underline-offset-4 hover:underline"><Mail className="size-3.5" strokeWidth={1.3} />{email}</a>
              </Row>
              <Row label="Teléfono">
                {phone ? (
                  <span className="inline-flex items-center gap-2">
                    <Phone className="size-3.5 text-taupe" strokeWidth={1.3} />{phone}
                    <a href={`https://wa.me/${phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" aria-label="Escribir por WhatsApp" className="text-bronze hover:text-ink"><MessageCircle className="size-4" strokeWidth={1.3} /></a>
                  </span>
                ) : "—"}
              </Row>
              {(customer?.rut || first?.customer.rut) && <Row label="RUT">{customer?.rut || first?.customer.rut}</Row>}
              <Row label="Registro">{customer ? <DateTime value={customer.createdAt} variant="date" /> : "Compró como invitada"}</Row>
              {customer?.lastLoginAt && <Row label="Último ingreso"><DateTime value={customer.lastLoginAt} /></Row>}
              <Row label="Newsletter">
                {sub ? (
                  sub.status === "subscribed" ? <Badge tone="ok">Suscrita</Badge> : <Badge tone="neutral">Se dio de baja</Badge>
                ) : customer?.marketingOptIn ? <Badge tone="ok">Suscrita</Badge> : <Badge tone="neutral">No</Badge>}
              </Row>
              {sub?.subscribedAt && <Row label="Desde"><DateTime value={sub.subscribedAt} variant="date" /></Row>}
            </dl>
          </Panel>

          <Panel title="Direcciones">
            {addresses.length === 0 ? (
              <p className="text-[0.8125rem] text-taupe">Sin direcciones guardadas.</p>
            ) : (
              <ul className="space-y-4">
                {addresses.map((a) => (
                  <li key={a.id} className="flex gap-2.5 text-[0.8125rem]">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-taupe" strokeWidth={1.3} />
                    <span>
                      {a.label && <strong className="font-medium text-ink">{a.label} </strong>}
                      {a.default && <Badge tone="gold" dot={false}>Principal</Badge>}
                      <br />
                      {a.address}{a.apartment ? `, ${a.apartment}` : ""}
                      <br />
                      <span className="text-taupe">{a.comuna}, {a.region}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
