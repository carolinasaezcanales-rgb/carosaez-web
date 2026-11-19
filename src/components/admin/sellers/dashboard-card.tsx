import { ArrowRight, Handshake } from "lucide-react";
import Link from "next/link";
import { Panel } from "@/components/admin/ui/page-header";
import { formatPrice } from "@/lib/format";
import { requireAdmin } from "@/server/auth/admin";
import { sellersGlance } from "@/server/admin/sellers-data";

/** Acceso destacado al programa de revendedoras desde el panel (se omite si las tablas aún no existen). */
export async function SellersGlanceCard() {
  await requireAdmin();
  const g = await sellersGlance();
  if (!g) return null;
  return (
    <Panel bodyClassName="p-0">
      <Link href={g.requested > 0 ? "/admin/revendedoras?vista=retiros" : "/admin/revendedoras"} className="group flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4 transition-colors hover:bg-sand/40">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-cream text-bronze">
          <Handshake className="size-5" strokeWidth={1.2} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-serif text-[1.0625rem] text-ink">Revendedoras</p>
          <p className="text-[0.8125rem] text-taupe">
            <span className="tnum text-ink">{g.active}</span> activa{g.active === 1 ? "" : "s"}
            {g.pending > 0 && <> · <span className="tnum text-ink">{g.pending}</span> en proceso</>}
            {" · "}
            <span className="tnum text-ink">{g.requested}</span> retiro{g.requested === 1 ? "" : "s"} pendiente{g.requested === 1 ? "" : "s"}
            {g.requested > 0 && <> ({formatPrice(g.requestedAmount)})</>}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[0.75rem] text-bronze underline-offset-4 group-hover:underline">
          {g.requested > 0 ? "Pagar retiros" : "Ver programa"} <ArrowRight className="size-4" strokeWidth={1.3} aria-hidden />
        </span>
      </Link>
    </Panel>
  );
}
