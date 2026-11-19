import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BankAccountsManager } from "@/components/vendedoras/bank-accounts";
import { PageTitle } from "@/components/vendedoras/ui";
import { PanelPage } from "@/components/vendedoras/panel-shell";
import { requireSeller } from "@/server/auth/seller";

export const metadata: Metadata = { title: "Mis cuentas bancarias" };

async function AccountsPageContent() {
  const seller = await requireSeller();
  const accounts = seller.bankAccounts.map((a) => ({
    id: a.id,
    bank: a.bank,
    accountType: a.accountType,
    accountNumberMasked: `•••• ${a.accountNumber.slice(-4)}`,
    holderName: a.holderName,
    holderRut: a.holderRut,
    email: a.email,
    isDefault: a.isDefault,
  }));
  return (
    <div>
      <Link href="/vendedoras/panel/monedero" className="mb-5 inline-flex min-h-12 items-center gap-2 text-[1.0625rem] font-medium text-bronze hover:text-ink">
        <ArrowLeft className="size-5" strokeWidth={1.4} aria-hidden /> Volver a mi monedero
      </Link>
      <PageTitle eyebrow="Mi monedero" lead="Aquí te depositaremos tu dinero. Puedes guardar hasta 3 cuentas.">
        Mis cuentas <em>bancarias</em>
      </PageTitle>
      <BankAccountsManager accounts={accounts} defaultHolder={seller.name} defaultEmail={seller.email} />
    </div>
  );
}

export default function AccountsPage() {
  return (
    <PanelPage>
      <AccountsPageContent  />
    </PanelPage>
  );
}
