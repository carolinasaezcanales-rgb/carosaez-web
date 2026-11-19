import type { Metadata } from "next";
import Link from "next/link";
import { StatusPill, Card, PageTitle, SectionTitle } from "@/components/vendedoras/ui";
import { WithdrawFlow } from "@/components/vendedoras/withdraw-flow";
import { accountTypeLabels } from "@/lib/banks-cl";
import { commissionLabels, maskOrder, money, shortDate, withdrawalLabels } from "@/lib/sellers-copy";
import { PanelPage } from "@/components/vendedoras/panel-shell";
import { requireSeller } from "@/server/auth/seller";
import { getWalletData } from "@/server/sellers/portal-data";

export const metadata: Metadata = { title: "Mi monedero" };

async function WalletPageContent() {
  const seller = await requireSeller();
  const { wallet, settings, commissions, withdrawals, block } = await getWalletData(seller);

  const accounts = seller.bankAccounts.map((a) => ({
    id: a.id,
    bank: a.bank,
    accountType: a.accountType,
    accountNumberMasked: `•••• ${a.accountNumber.slice(-4)}`,
    holderName: a.holderName,
    isDefault: a.isDefault,
  }));

  const balances = [
    { key: "available", label: "Disponible para retirar", value: wallet.available, text: "Ventas que tu clienta ya recibió. Este dinero ya es tuyo y lo puedes retirar.", strong: true },
    { key: "pending", label: "Por abonar", value: wallet.pending, text: "Ventas pagadas que esperan entrega. Cuando tu clienta reciba su pedido, pasan a “Disponible”." },
    { key: "withdrawn", label: "Ya retirado", value: wallet.withdrawn, text: "Lo que ya te depositamos en tu cuenta." },
  ];

  return (
    <div className="space-y-8">
      <PageTitle eyebrow="Mi monedero">
        Tu <em>dinero</em>
      </PageTitle>

      <div className="space-y-3">
        {balances.map((b) => (
          <Card key={b.key} className={b.strong ? "border-gold bg-gradient-to-br from-ivory to-gold-light/25" : undefined}>
            <p className="text-[1.0625rem] font-medium text-ink">{b.label}</p>
            <p className={`mt-1 font-serif leading-none tabular-nums lining-nums ${b.strong ? "text-[2.75rem] text-ink" : "text-[2.25rem] text-bronze"}`}>{money(b.value)}</p>
            <p className="mt-2 text-[1.0625rem] leading-relaxed text-ink/80">{b.text}</p>
          </Card>
        ))}
        {wallet.requested > 0 && <p className="rounded-[3px] bg-gold-light/30 px-4 py-3 text-[1.0625rem] leading-relaxed text-ink">Tienes <strong>{money(wallet.requested)}</strong> en proceso de retiro. Ya lo restamos de tu saldo disponible.</p>}
      </div>

      <WithdrawFlow available={wallet.available} min={settings.minWithdrawal} accounts={accounts} block={block} />

      <Link href="/vendedoras/panel/cuentas" className="flex min-h-14 items-center justify-center rounded-[3px] border-[1.5px] border-bronze/70 bg-ivory/60 px-6 text-[1.0625rem] font-medium text-ink hover:bg-sand">
        {accounts.length ? "Mis cuentas bancarias" : "Agregar mi cuenta bancaria"}
      </Link>

      <section aria-labelledby="movimientos">
        <SectionTitle className="mb-4">
          <span id="movimientos">
            Tus <em>ventas</em>
          </span>
        </SectionTitle>
        {commissions.length === 0 ? (
          <Card>
            <p className="text-[1.0625rem] leading-relaxed text-ink/85">Aún no tienes ventas. Cuando una clienta compre con tu enlace, la verás aquí.</p>
          </Card>
        ) : (
          <ul className="divide-y divide-line rounded-[3px] border border-line bg-ivory/80">
            {commissions.map((c) => {
              const meta = commissionLabels[c.status];
              return (
                <li key={c.id} className="flex items-center justify-between gap-4 p-4">
                  <div className="min-w-0">
                    <p className="text-[1.0625rem] font-medium text-ink">{maskOrder(c.orderNumber)}</p>
                    <p className="text-[1rem] text-ink/75">{shortDate(c.createdAt)}</p>
                    <div className="mt-1.5">
                      <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
                    </div>
                  </div>
                  <p className={`shrink-0 font-serif text-[1.5rem] tabular-nums lining-nums ${c.status === "void" ? "text-ink/45 line-through" : "text-ink"}`}>{money(c.amount)}</p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="retiros">
        <SectionTitle className="mb-4">
          <span id="retiros">
            Tus <em>retiros</em>
          </span>
        </SectionTitle>
        {withdrawals.length === 0 ? (
          <Card>
            <p className="text-[1.0625rem] leading-relaxed text-ink/85">Todavía no has retirado dinero.</p>
          </Card>
        ) : (
          <ul className="divide-y divide-line rounded-[3px] border border-line bg-ivory/80">
            {withdrawals.map((w) => {
              const meta = withdrawalLabels[w.status];
              return (
                <li key={w.id} className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[1.0625rem] font-medium text-ink">{shortDate(w.requestedAt)}</p>
                      <p className="text-[1rem] leading-snug text-ink/75">
                        {w.account.bank}, {accountTypeLabels[w.account.accountType].toLowerCase()} •••• {w.account.accountNumber.slice(-4)}
                      </p>
                    </div>
                    <p className="shrink-0 font-serif text-[1.5rem] text-ink tabular-nums lining-nums">{money(w.amount)}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
                    <span className="text-[1rem] text-ink/75">{meta.hint}</span>
                  </div>
                  {w.status === "paid" && w.transferRef && <p className="mt-2 text-[1rem] text-ink">Comprobante: <strong className="font-semibold">{w.transferRef}</strong></p>}
                  {w.status === "rejected" && w.note && <p className="mt-2 text-[1rem] text-ink/80">{w.note}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function WalletPage() {
  return (
    <PanelPage>
      <WalletPageContent  />
    </PanelPage>
  );
}
