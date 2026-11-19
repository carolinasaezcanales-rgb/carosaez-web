import { formatPrice } from "@/lib/format";
import { marginTagLabel, type MarginRow, type MarginTag } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { pctText } from "./shared";

const tagCls: Record<MarginTag, string> = {
  actual: "bg-ink text-cream",
  minimo: "bg-(--adm-warn)/20 text-(--adm-warn)",
  sugerido: "bg-gold/30 text-gold-deep",
  premium: "bg-sand text-bronze",
  equilibrio: "border border-(--adm-bad)/50 text-(--adm-bad)",
};

const money = (n: number) => formatPrice(Math.round(n));

/** Ganancia por unidad a distintos precios. Rojo = pérdida; «Equilibrio» marca el precio donde la ganancia es 0. */
export function MarginTable({ rows, className }: { rows: MarginRow[]; className?: string }) {
  const showShipping = rows.some((r) => r.shipping > 0.5);
  return (
    <div className={cn("overflow-x-auto rounded-[3px] border border-line bg-ivory/70", className)}>
      <table className="w-full min-w-[40rem] text-[0.8125rem]">
        <caption className="sr-only">Tabla de margen por precio de venta (por unidad, pedido de 1 unidad)</caption>
        <thead>
          <tr className="eyebrow border-b border-line bg-sand/50 text-right text-[0.5rem] text-taupe">
            <th scope="col" className="px-3 py-2 text-left font-medium">Precio con IVA</th>
            <th scope="col" className="px-3 py-2 font-medium">Precio neto</th>
            <th scope="col" className="px-3 py-2 font-medium">Comisión pago</th>
            <th scope="col" className="px-3 py-2 font-medium">Devoluc.</th>
            {showShipping && <th scope="col" className="px-3 py-2 font-medium">Envío</th>}
            <th scope="col" className="px-3 py-2 font-medium">Costo</th>
            <th scope="col" className="px-3 py-2 font-medium">Embalaje</th>
            <th scope="col" className="px-3 py-2 font-medium">Ganancia</th>
            <th scope="col" className="px-3 py-2 font-medium">Margen</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.price}
              className={cn(
                "border-b border-line/60 text-right tabular-nums last:border-0",
                r.loss && "bg-(--adm-bad)/8",
                r.tags.includes("equilibrio") && "border-y border-dashed border-(--adm-bad)/50",
              )}
            >
              <th scope="row" className="px-3 py-2 text-left font-normal text-ink">
                <span className="font-medium">{money(r.price)}</span>
                <span className="ml-2 inline-flex flex-wrap gap-1 align-middle">
                  {r.tags.map((t) => (
                    <span key={t} className={cn("rounded-[2px] px-1.5 py-px font-sans text-[0.5625rem] font-medium tracking-wide uppercase", tagCls[t])}>
                      {marginTagLabel[t]}
                    </span>
                  ))}
                </span>
              </th>
              <td className="px-3 py-2 text-taupe">{money(r.net)}</td>
              <td className="px-3 py-2 text-taupe">−{money(r.paymentFee)}</td>
              <td className="px-3 py-2 text-taupe">−{money(r.returns)}</td>
              {showShipping && <td className="px-3 py-2 text-taupe">−{money(r.shipping)}</td>}
              <td className="px-3 py-2 text-taupe">−{money(r.cost)}</td>
              <td className="px-3 py-2 text-taupe">−{money(r.packaging)}</td>
              <td className={cn("px-3 py-2 font-medium", r.loss ? "text-(--adm-bad)" : "text-ink")}>
                {r.loss ? "−" : r.profit > 0.5 ? "+" : ""}{money(Math.abs(r.profit))}
                {r.loss && <span className="sr-only"> (pérdida)</span>}
              </td>
              <td className={cn("px-3 py-2 font-medium", r.loss ? "text-(--adm-bad)" : "text-ink")}>
                {Number.isFinite(r.margin) ? pctText(r.margin) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
