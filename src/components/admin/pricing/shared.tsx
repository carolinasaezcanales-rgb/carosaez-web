import { Badge } from "@/components/admin/ui/badge";
import { formatPrice } from "@/lib/format";
import type { BreakdownLine, Confidence, MarginBand, PriceLight, PriceSuggestion } from "@/lib/pricing";
import { cn } from "@/lib/utils";

/** Porcentaje en formato chileno: 0,5798 → "58 %" (con `digits` decimales si hace falta). */
export function pctText(fraction: number, digits = 1) {
  return `${(fraction * 100).toLocaleString("es-CL", { maximumFractionDigits: digits })} %`;
}

export function signedPct(fraction: number) {
  const v = Math.round(fraction * 1000) / 10;
  return `${v > 0 ? "+" : ""}${v.toLocaleString("es-CL", { maximumFractionDigits: 1 })} %`;
}

const confidenceMeta: Record<Confidence, { label: string; tone: "ok" | "warn" | "neutral" }> = {
  alta: { label: "Confianza alta", tone: "ok" },
  media: { label: "Confianza media", tone: "warn" },
  baja: { label: "Baja confianza", tone: "neutral" },
};

export function ConfidencePill({ value, className }: { value: Confidence; className?: string }) {
  const m = confidenceMeta[value];
  return <Badge tone={m.tone} className={className}>{m.label}</Badge>;
}

const lightMeta: Record<PriceLight, { label: string; tone: "bad" | "warn" | "ok" | "neutral" }> = {
  rojo: { label: "Bajo el mínimo", tone: "bad" },
  amarillo: { label: "Bajo el sugerido", tone: "warn" },
  verde: { label: "En orden", tone: "ok" },
  gris: { label: "Sin costo", tone: "neutral" },
};

/** Semáforo: siempre punto + texto (nunca solo color). */
export function LightBadge({ light, className }: { light: PriceLight; className?: string }) {
  const m = lightMeta[light];
  return <Badge tone={m.tone} className={className}>{m.label}</Badge>;
}

export const bandText: Record<MarginBand, string> = {
  "bajo-minimo": "text-(--adm-bad)",
  entre: "text-(--adm-warn)",
  "sobre-objetivo": "text-(--adm-ok)",
  "sin-dato": "text-taupe",
};

export const bandLabel: Record<MarginBand, string> = {
  "bajo-minimo": "bajo el mínimo",
  entre: "entre el mínimo y el objetivo",
  "sobre-objetivo": "sobre el objetivo",
  "sin-dato": "sin dato",
};

/** Desglose de qué se compone el precio sugerido (costo, embalaje, comisión, devoluciones, envío, margen, IVA). */
export function BreakdownList({ lines, className }: { lines: BreakdownLine[]; className?: string }) {
  return (
    <table className={cn("w-full text-[0.8125rem]", className)}>
      <caption className="sr-only">Desglose del precio sugerido</caption>
      <tbody>
        {lines.map((l) => (
          <tr
            key={l.key}
            className={cn(
              "border-b border-line/60 last:border-0",
              (l.kind === "subtotal" || l.kind === "total") && "font-medium text-ink",
              l.kind === "total" && "border-t border-ink/30 bg-sand/40",
            )}
          >
            <th scope="row" className={cn("py-1.5 pr-3 text-left font-normal", l.kind === "margin" ? "text-bronze" : "text-taupe", (l.kind === "subtotal" || l.kind === "total") && "text-ink")}>
              {l.label}
              {l.percent !== undefined && l.kind !== "total" && l.kind !== "subtotal" && l.kind !== "tax" && (
                <span className="ml-1.5 text-[0.6875rem] text-taupe/80 tabular-nums">{pctText(l.percent, 2)}</span>
              )}
            </th>
            <td className="py-1.5 text-right tabular-nums">{l.amount !== undefined ? formatPrice(Math.round(l.amount)) : ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function SuggestionNotes({ s }: { s: PriceSuggestion }) {
  if (!s.notes.length) return null;
  return (
    <ul className="space-y-1 text-[0.75rem] leading-snug text-taupe">
      {s.notes.map((n, i) => (
        <li key={i} className="flex gap-2"><span aria-hidden className="mt-[0.45em] size-1 shrink-0 rounded-full bg-gold" />{n}</li>
      ))}
    </ul>
  );
}
