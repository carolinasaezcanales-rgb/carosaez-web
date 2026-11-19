import { Check, Circle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CatalogDownloadButton } from "@/components/vendedoras/catalog-download";
import { CopyLinkButton, ShareWhatsAppButton } from "@/components/vendedoras/share-buttons";
import { Card, Notice, PageTitle, SectionTitle } from "@/components/vendedoras/ui";
import { WalletCard } from "@/components/vendedoras/wallet-card";
import { money } from "@/lib/sellers-copy";
import { PanelPage } from "@/components/vendedoras/panel-shell";
import { requireSeller } from "@/server/auth/seller";
import { sellerLink } from "@/server/repos/sellers";
import { getDashboardData } from "@/server/sellers/portal-data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Mi panel" };

async function PanelHomePageContent({ searchParams }: Pick<PageProps<"/vendedoras/panel">, "searchParams">) {
  const seller = await requireSeller();
  const welcome = (await searchParams).bienvenida === "1";
  const data = await getDashboardData(seller);
  const link = sellerLink(seller.slug, "https://carosaez.cl");
  const first = seller.name.trim().split(/\s+/)[0];

  const checklist = [
    { done: data.hasBank, text: "Agrega tu cuenta bancaria", hint: "Para que podamos depositarte tu dinero.", href: "/vendedoras/panel/cuentas", cta: "Agregar mi cuenta" },
    { done: data.hasShared, text: "Comparte tu primer enlace", hint: "Mándalo por WhatsApp a una amiga o familiar.", href: "/vendedoras/panel/enlaces", cta: "Ver mis enlaces" },
    { done: data.hasSale, text: "Consigue tu primera venta", hint: `Ganas el ${String(data.ratePercent).replace(".", ",")} % cuando tu clienta recibe su pedido.` },
  ];
  const allDone = checklist.every((i) => i.done);

  return (
    <div className="space-y-6">
      <PageTitle eyebrow="Tu panel">
        Hola, <em>{first}</em>
      </PageTitle>

      {welcome && (
        <Notice tone="ok">
          <p className="font-semibold">¡Bienvenida al equipo, {first}! Tu cuenta ya está lista.</p>
          <p className="mt-1">Este es tu enlace personal. Compártelo y empieza a ganar:</p>
          <p className="mt-2 rounded-[2px] bg-ivory px-3 py-2.5 font-medium break-all text-ink">{link}</p>
        </Notice>
      )}

      <WalletCard wallet={data.wallet} />

      <div className="space-y-3">
        <ShareWhatsAppButton link={link} huge label="Compartir mi enlace por WhatsApp" />
        <CopyLinkButton link={link} variant="outline" />
        <CatalogDownloadButton slug={seller.slug} variant="gold" />
      </div>

      {!allDone && (
        <Card>
          <SectionTitle>
            Para <em>empezar</em>
          </SectionTitle>
          <ul className="mt-5 space-y-4">
            {checklist.map((item) => (
              <li key={item.text} className="flex items-start gap-3.5">
                <span aria-hidden className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border-[1.5px]", item.done ? "border-[#1b7a48] bg-[#1b7a48] text-white" : "border-beige text-beige")}>
                  {item.done ? <Check className="size-4" strokeWidth={2.2} /> : <Circle className="size-3" strokeWidth={0} />}
                </span>
                <div className="min-w-0">
                  <p className={cn("text-[1.0625rem] font-medium", item.done ? "text-ink/60 line-through" : "text-ink")}>
                    {item.text}
                    <span className="sr-only">{item.done ? " (listo)" : " (pendiente)"}</span>
                  </p>
                  {!item.done && <p className="text-[1rem] leading-snug text-ink/75">{item.hint}</p>}
                  {!item.done && item.href && (
                    <Link href={item.href} className="mt-1 inline-flex min-h-11 items-center text-[1.0625rem] font-medium text-bronze underline decoration-gold underline-offset-4 hover:text-ink">
                      {item.cta}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section aria-labelledby="semana">
        <SectionTitle className="mb-4">
          <span id="semana">
            Tu <em>semana</em>
          </span>
        </SectionTitle>
        <dl className="grid grid-cols-3 gap-3">
          {[
            { label: "Visitas", value: String(data.week.clicks), note: "con tu enlace" },
            { label: "Ventas", value: String(data.week.sales), note: "pagadas" },
            { label: "Ganado", value: money(data.week.earned), note: "esta semana" },
          ].map((stat) => (
            <Card key={stat.label} className="flex flex-col p-4 text-center">
              <dd className="order-1 font-serif text-[1.75rem] leading-none text-ink tabular-nums lining-nums sm:text-[2.25rem]">{stat.value}</dd>
              <dt className="order-2 mt-2 text-[1rem] leading-tight font-medium text-ink">{stat.label}</dt>
              <p className="order-3 mt-0.5 text-[0.9375rem] leading-tight text-ink/70">{stat.note}</p>
            </Card>
          ))}
        </dl>
        <Link href="/vendedoras/panel/ventas" className="mt-3 flex min-h-12 items-center justify-center text-[1.0625rem] font-medium text-bronze underline decoration-gold underline-offset-4 hover:text-ink">
          Ver mis ventas y visitas
        </Link>
        {data.week.clicks === 0 && data.week.sales === 0 && <p className="mt-2 text-center text-[1.0625rem] leading-relaxed text-ink/80">Aún no hay movimiento esta semana. Comparte tu enlace con tres personas hoy: ¡es el mejor comienzo!</p>}
      </section>
    </div>
  );
}

export default function PanelHomePage({ searchParams }: PageProps<"/vendedoras/panel">) {
  return (
    <PanelPage>
      <PanelHomePageContent searchParams={searchParams} />
    </PanelPage>
  );
}
