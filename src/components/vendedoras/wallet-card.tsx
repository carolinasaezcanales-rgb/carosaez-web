import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/vendedoras/ui";
import { money } from "@/lib/sellers-copy";
import type { Wallet } from "@/server/sellers/rules";

/** Tarjeta resumida: lo que está por abonar y lo que ya se puede retirar. */
export function WalletCard({ wallet }: { wallet: Wallet }) {
  return (
    <Card className="bg-gradient-to-br from-ivory to-sand/70">
      <h2 className="eyebrow text-[0.8125rem] text-bronze">Tu dinero</h2>
      <dl className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <dt className="text-[1.0625rem] text-ink/80">Disponible</dt>
          <dd className="mt-1 font-serif text-[2rem] leading-none text-ink tabular-nums lining-nums sm:text-[2.5rem]">{money(wallet.available)}</dd>
          <p className="mt-1.5 text-[0.9375rem] leading-snug text-ink/70">Lo puedes retirar</p>
        </div>
        <div className="border-l border-line pl-4">
          <dt className="text-[1.0625rem] text-ink/80">Por abonar</dt>
          <dd className="mt-1 font-serif text-[2rem] leading-none text-bronze tabular-nums lining-nums sm:text-[2.5rem]">{money(wallet.pending)}</dd>
          <p className="mt-1.5 text-[0.9375rem] leading-snug text-ink/70">Esperando entrega</p>
        </div>
      </dl>
      <Link href="/vendedoras/panel/monedero" className="mt-5 flex min-h-12 items-center justify-between border-t border-line pt-4 text-[1.0625rem] font-medium text-bronze hover:text-ink">
        Ver mi monedero <ChevronRight className="size-5" strokeWidth={1.4} aria-hidden />
      </Link>
    </Card>
  );
}
