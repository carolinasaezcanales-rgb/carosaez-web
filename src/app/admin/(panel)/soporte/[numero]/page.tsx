import { ArrowLeft, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TicketConsole } from "@/components/admin/support/ticket-console";
import { StatusBadge } from "@/components/admin/ui/badge";
import { DateTime, Money } from "@/components/admin/ui/money";
import { PageHeader, Panel } from "@/components/admin/ui/page-header";
import { SkeletonPage } from "@/components/admin/ui/skeleton";
import { Badge } from "@/components/admin/ui";
import { isTicketNumber, ticketStatusMeta, ticketTopics } from "@/lib/support";
import { isOverdue, loadCustomerOrders, loadOtherTickets, waitingHours } from "@/server/admin/support";
import { requireAdmin } from "@/server/auth/admin";
import { getThread, markRead } from "@/server/support/repo";

export const metadata: Metadata = { title: "Consulta" };

const channelLabel: Record<string, string> = { web: "Centro de ayuda", contacto: "Formulario de contacto", admin: "Admin" };
const waLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;

export default function TicketPage({ params }: { params: Promise<{ numero: string }> }) {
  return (
    <Suspense fallback={<SkeletonPage />}>
      <TicketDetail params={params} />
    </Suspense>
  );
}

async function TicketDetail({ params }: { params: Promise<{ numero: string }> }) {
  await requireAdmin();
  const { numero } = await params;
  const number = decodeURIComponent(numero).toUpperCase();
  if (!isTicketNumber(number)) notFound();
  const thread = await getThread(number).catch(() => null);
  if (!thread) notFound();
  const { ticket } = thread;
  const [orders, others] = await Promise.all([loadCustomerOrders(ticket.customerEmail), loadOtherTickets(ticket.customerEmail, ticket.number)]);
  if (ticket.unreadAgent > 0) void markRead(ticket.number, "agent").catch(() => {});
  const overdue = isOverdue(ticket);

  return (
    <>
      <Link href="/admin/soporte" className="mb-5 inline-flex items-center gap-2 text-[0.75rem] text-taupe transition-colors hover:text-ink">
        <ArrowLeft className="size-3.5" strokeWidth={1.4} /> Soporte
      </Link>
      <PageHeader
        eyebrow="Consulta"
        title={ticket.number}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Badge tone={ticketStatusMeta[ticket.status].tone} dot>
              {ticketStatusMeta[ticket.status].label}
            </Badge>
            <span>{ticketTopics[ticket.topic]}</span>
            <span>
              Abierta <DateTime value={ticket.createdAt} />
            </span>
            <span>· {channelLabel[ticket.channel] ?? ticket.channel}</span>
            {ticket.status === "abierta" && (
              <span className={overdue ? "font-medium text-(--adm-bad)" : undefined}>
                · esperando {Math.round(waitingHours(ticket))} h hábiles{overdue ? " (fuera de plazo)" : ""}
              </span>
            )}
          </span>
        }
      />

      <div className="grid gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <Panel title={ticket.subject} description={ticket.pagePath ? `Abierta desde ${ticket.pagePath}` : undefined}>
            <TicketConsole thread={thread} />
          </Panel>
        </div>

        <aside className="space-y-6 xl:col-span-4">
          <Panel title="Clienta">
            <dl className="text-[0.8125rem]">
              <div className="flex items-baseline justify-between gap-4 py-1.5">
                <dt className="text-taupe">Nombre</dt>
                <dd className="text-right text-ink">{ticket.customerName}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-1.5">
                <dt className="text-taupe">Correo</dt>
                <dd className="min-w-0 truncate text-right">
                  <a href={`mailto:${ticket.customerEmail}`} className="text-ink underline decoration-gold/70 underline-offset-4 hover:text-bronze">
                    {ticket.customerEmail}
                  </a>
                </dd>
              </div>
              {ticket.customerPhone && (
                <div className="flex items-baseline justify-between gap-4 py-1.5">
                  <dt className="text-taupe">Teléfono</dt>
                  <dd className="flex items-center gap-3 text-ink">
                    <a href={`tel:${ticket.customerPhone}`} className="inline-flex items-center gap-1.5 hover:text-bronze">
                      <Phone className="size-3.5" strokeWidth={1.4} /> {ticket.customerPhone}
                    </a>
                    <a href={waLink(ticket.customerPhone)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-bronze" aria-label="WhatsApp">
                      <MessageCircle className="size-3.5" strokeWidth={1.4} />
                    </a>
                  </dd>
                </div>
              )}
              {ticket.orderNumber && (
                <div className="flex items-baseline justify-between gap-4 py-1.5">
                  <dt className="text-taupe">Pedido indicado</dt>
                  <dd className="text-right">
                    <Link href={`/admin/pedidos/${ticket.orderNumber}`} className="text-ink underline decoration-gold/70 underline-offset-4 hover:text-bronze">
                      {ticket.orderNumber}
                    </Link>
                  </dd>
                </div>
              )}
            </dl>
            <Link href={`/admin/clientes/${encodeURIComponent(ticket.customerEmail)}`} className="mt-3 inline-block text-[0.75rem] text-taupe underline underline-offset-4 hover:text-ink">
              Ver ficha de la clienta
            </Link>
          </Panel>

          <Panel title="Pedidos recientes" description={orders.length ? undefined : "Sin pedidos con este correo."}>
            {orders.length > 0 && (
              <ul className="divide-y divide-line text-[0.8125rem]">
                {orders.map((o) => (
                  <li key={o.orderNumber} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <Link href={`/admin/pedidos/${o.orderNumber}`} className="font-medium text-ink tabular-nums hover:text-bronze">
                        {o.orderNumber}
                      </Link>
                      <p className="truncate text-[0.75rem] text-taupe">{o.items}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <StatusBadge status={o.status} />
                      <p className="mt-1 text-[0.75rem] text-taupe">
                        <Money value={o.total} />
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Otras consultas" description={others.length ? undefined : "Es su primera consulta."}>
            {others.length > 0 && (
              <ul className="divide-y divide-line text-[0.8125rem]">
                {others.map((t) => (
                  <li key={t.number} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <Link href={`/admin/soporte/${t.number}`} className="font-medium text-ink tabular-nums hover:text-bronze">
                        {t.number}
                      </Link>
                      <p className="truncate text-[0.75rem] text-taupe">{t.subject}</p>
                    </div>
                    <Badge tone={ticketStatusMeta[t.status].tone}>{ticketStatusMeta[t.status].label}</Badge>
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
