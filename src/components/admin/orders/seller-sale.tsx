import Link from "next/link";
import { Badge } from "@/components/admin/ui/badge";
import { Money } from "@/components/admin/ui/money";
import { getCommissionByOrder } from "@/server/repos/seller-ledger";
import { getSellerBySlug } from "@/server/repos/sellers";
import type { CommissionStatus, Order } from "@/server/types";

const STATUS: Record<CommissionStatus, { label: string; tone: "warn" | "ok" | "neutral" | "bad" }> = {
  pending: { label: "por abonar", tone: "warn" },
  available: { label: "disponible", tone: "ok" },
  paid: { label: "pagada", tone: "neutral" },
  void: { label: "anulada", tone: "bad" },
};

/** Línea "Venta de <vendedora> · comisión $X (estado)" para pedidos atribuidos a una vendedora. */
export async function SellerSaleLine({ order }: { order: Order }) {
  const attribution = order.attribution;
  if (!attribution) return null;
  const [seller, commission] = await Promise.all([
    getSellerBySlug(attribution.sellerSlug).catch(() => null),
    getCommissionByOrder(order.orderNumber).catch(() => null),
  ]);
  const name = seller?.name ?? attribution.sellerSlug;
  const status = commission ? STATUS[commission.status] : undefined;
  return (
    <p className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[3px] border border-line bg-ivory px-4 py-2.5 text-[0.8125rem] text-ink">
      <span>
        Venta de{" "}
        <Link href={`/admin/revendedoras/${attribution.sellerSlug}`} className="text-bronze underline-offset-4 hover:underline">
          {name}
        </Link>
      </span>
      <span className="text-taupe">·</span>
      {commission ? (
        <span className="inline-flex items-center gap-2">
          comisión <Money value={commission.amount} />
          {status && <Badge tone={status.tone}>{status.label}</Badge>}
          {commission.flag === "autoventa" && <Badge tone="bad">autoventa</Badge>}
        </span>
      ) : (
        <span className="text-taupe">comisión se calcula al confirmarse el pago</span>
      )}
      <span className="text-[0.75rem] text-taupe">
        · atribuida por {attribution.matchedBy === "cookie" ? "enlace" : "IP y navegador"}
        {attribution.city ? ` · ${attribution.city}` : ""}
      </span>
    </p>
  );
}
