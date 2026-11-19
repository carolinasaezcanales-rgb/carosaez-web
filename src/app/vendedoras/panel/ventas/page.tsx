import { ArrowLeft, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageTitle, SectionTitle, StatusPill } from "@/components/vendedoras/ui";
import { commissionLabels, maskOrder, money, shortDate } from "@/lib/sellers-copy";
import { PanelPage } from "@/components/vendedoras/panel-shell";
import { requireSeller } from "@/server/auth/seller";
import { getSalesData } from "@/server/sellers/portal-data";

export const metadata: Metadata = { title: "Mis ventas" };

function place(city?: string, region?: string, country?: string) {
  const parts = [city, region].filter(Boolean);
  if (parts.length) return parts.join(", ");
  return country === "CL" || !country ? "Lugar sin identificar" : country;
}

async function SalesPageContent() {
  const seller = await requireSeller();
  const { commissions, clicks } = await getSalesData(seller);

  return (
    <div className="space-y-8">
      <div>
        <Link href="/vendedoras/panel" className="mb-5 inline-flex min-h-12 items-center gap-2 text-[1.0625rem] font-medium text-bronze hover:text-ink">
          <ArrowLeft className="size-5" strokeWidth={1.4} aria-hidden /> Volver al inicio
        </Link>
        <PageTitle eyebrow="Mis ventas" lead="Las compras de las personas que entraron con tu enlace.">
          Ventas y <em>visitas</em>
        </PageTitle>
      </div>

      <section aria-labelledby="ventas">
        <SectionTitle className="mb-4">
          <span id="ventas">
            Tus <em>ventas</em>
          </span>
        </SectionTitle>
        {commissions.length === 0 ? (
          <Card>
            <p className="text-[1.0625rem] leading-relaxed text-ink/85">Aún no tienes ventas. Cuando una clienta compre con tu enlace, aparecerá aquí con lo que ganaste.</p>
          </Card>
        ) : (
          <ul className="divide-y divide-line rounded-[3px] border border-line bg-ivory/80">
            {commissions.map((c) => {
              const meta = commissionLabels[c.status];
              return (
                <li key={c.id} className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[1.0625rem] font-medium text-ink">{maskOrder(c.orderNumber)}</p>
                      <p className="text-[1rem] text-ink/75">{shortDate(c.createdAt)}</p>
                    </div>
                    <div className="text-right">
                      <p className={`font-serif text-[1.5rem] leading-none tabular-nums lining-nums ${c.status === "void" ? "text-ink/45 line-through" : "text-ink"}`}>{money(c.amount)}</p>
                      <p className="mt-1 text-[0.9375rem] text-ink/70">tu ganancia</p>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
                    <span className="text-[1rem] text-ink/75">{meta.hint}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="visitas">
        <SectionTitle className="mb-2">
          <span id="visitas">
            Últimas <em>visitas</em>
          </span>
        </SectionTitle>
        <p className="mb-4 text-[1.0625rem] leading-relaxed text-ink/80">Personas que entraron con tu enlace. Solo vemos la ciudad, nunca sus datos.</p>
        {clicks.length === 0 ? (
          <Card>
            <p className="text-[1.0625rem] leading-relaxed text-ink/85">Todavía nadie ha entrado con tu enlace. Compártelo por WhatsApp para empezar.</p>
          </Card>
        ) : (
          <ul className="divide-y divide-line rounded-[3px] border border-line bg-ivory/80">
            {clicks.map((click) => (
              <li key={click.sk} className="flex items-center gap-3 p-4">
                <MapPin className="size-5 shrink-0 text-gold-deep" strokeWidth={1.4} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[1.0625rem] font-medium text-ink">{place(click.city, click.region, click.country)}</p>
                </div>
                <p className="shrink-0 text-[1rem] text-ink/75">{shortDate(click.sk.split("#")[0] ?? "")}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function SalesPage() {
  return (
    <PanelPage>
      <SalesPageContent  />
    </PanelPage>
  );
}
