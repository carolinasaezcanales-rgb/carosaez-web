"use client";

import { ChevronDown, Sparkles, TriangleAlert } from "lucide-react";
import { useMemo } from "react";
import { formatPrice } from "@/lib/format";
import { marginBand, marginTable, suggestPrice, type Comparable, type PricingParams } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { Btn, FormField, Notice, Panel, TextInput } from "@/components/admin/catalog/kit";
import { MarginTable } from "./margin-table";
import { bandLabel, bandText, BreakdownList, ConfidencePill, pctText, SuggestionNotes, signedPct } from "./shared";

type Props = {
  params: PricingParams;
  comparables: Comparable[];
  /** Valores vivos del formulario. */
  value: { slug: string; category: string; material: string; weightGrams: string; price: string; costPrice: string };
  error?: string;
  onCostChange: (v: string) => void;
  onApply: (price: number) => void;
};

const num = (v: string) => (v.trim() === "" ? Number.NaN : Number(v.replace(",", ".")));

/** Tarjeta «Precio sugerido» del editor de producto: transparente (desglose y supuestos) y sin guardar por sí sola. */
export function PriceSuggestionCard({ params, comparables, value, error, onCostChange, onApply }: Props) {
  const cost = num(value.costPrice);
  const price = num(value.price);
  const weight = num(value.weightGrams);

  const s = useMemo(
    () =>
      suggestPrice(
        {
          slug: value.slug,
          category: value.category,
          material: value.material,
          weightGrams: Number.isFinite(weight) ? weight : undefined,
          price: Number.isFinite(price) ? price : undefined,
          costPrice: Number.isFinite(cost) ? cost : undefined,
        },
        params,
        comparables,
      ),
    [params, comparables, value.slug, value.category, value.material, weight, price, cost],
  );

  const hasPrice = Number.isFinite(price) && price > 0;
  const table = useMemo(
    () => (s.mode === "costo" && cost > 0 ? marginTable(cost, s, params, Number.isFinite(price) && price > 0 ? price : undefined) : []),
    [s, cost, params, price],
  );
  const band = hasPrice ? marginBand(price, s) : "sin-dato";
  const available = s.suggested > 0;
  const same = hasPrice && price === s.suggested;
  const zeroCost = value.costPrice.trim() !== "" && cost === 0;

  return (
    <Panel
      title="Precio sugerido"
      description="Se calcula con tu política de precios (Ajustes). No cambia el precio hasta que lo apliques y guardes."
      actions={<ConfidencePill value={s.confidence} />}
    >
      <div className="grid gap-5 lg:grid-cols-[17rem_1fr]">
        <div>
          <FormField
            label="Costo de compra (lo que pagas al proveedor, CLP)"
            htmlFor="p-cost"
            error={error}
            hint={zeroCost ? "Un costo de $0 se considera «sin costo»." : (params.vatRecoverable ? "Con IVA recuperable activado, el costo neto es costo ÷ 1,19." : "Tal como lo pagas, sin descontar IVA (costo final). Solo lo ves tú.")}
          >
            <TextInput
              id="p-cost"
              inputMode="numeric"
              value={value.costPrice}
              aria-invalid={!!error}
              onChange={(e) => onCostChange(e.target.value.replace(/[^\d]/g, ""))}
              placeholder="Ej. 8500"
            />
          </FormField>
        </div>

        <div className="min-w-0 space-y-4">
          {s.mode === "referencia" && (
            <Notice tone="warn" title="Estimación sin costo (baja confianza)">
              {available
                ? "Sin el costo no podemos calcular un margen real: esto es solo una referencia de los precios de tu propio catálogo. Ingresa el costo para una sugerencia confiable."
                : "No hay costo ni productos comparables para estimar un precio. Ingresa el costo."}
            </Notice>
          )}

          {available && (
            <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Precios calculados">
              <Tile label="Mínimo" hint={s.minimum === null ? "Necesita el costo" : "No bajar de aquí"} value={s.minimum} onUse={s.minimum !== null && s.minimum !== price ? () => onApply(s.minimum as number) : undefined} useLabel="Usar mínimo" />
              <Tile label="Sugerido" hint={s.mode === "costo" ? `Margen objetivo ${pctText(s.margins?.effectiveTarget ?? 0)}` : "Mediana de tu catálogo"} value={s.suggested} strong />
              <Tile label="Premium" hint={`Sugerido + ${pctText(params.premiumUplift, 0)}`} value={s.premium} onUse={s.premium !== price ? () => onApply(s.premium) : undefined} useLabel="Usar premium" />
            </div>
          )}

          {available && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <Btn variant="gold" onClick={() => onApply(s.suggested)} disabled={same}>
                <Sparkles aria-hidden /> {same ? "Precio sugerido aplicado" : "Aplicar precio sugerido"}
              </Btn>
              {hasPrice && s.delta !== undefined && s.deltaPct !== undefined && s.delta !== 0 && (
                <span className="text-[0.8125rem] text-taupe">
                  Sugerido vs. precio actual: <strong className="font-medium text-ink tabular-nums">{s.delta > 0 ? "+" : "−"}{formatPrice(Math.abs(s.delta))}</strong> ({signedPct(s.deltaPct)})
                </span>
              )}
              {s.mode === "costo" && s.currentMargin !== undefined && Number.isFinite(s.currentMargin) && (
                <span className={cn("text-[0.8125rem]", bandText[band])} role="status">
                  Margen actual: <strong className="font-medium tabular-nums">{pctText(s.currentMargin)}</strong> · {bandLabel[band]}
                </span>
              )}
            </div>
          )}

        </div>
      </div>

      <div className="mt-4 space-y-3">
        {band === "bajo-minimo" && s.minimum !== null && (
          <Notice tone="error" title="El precio actual está bajo el mínimo">
            Con {formatPrice(price)} tu margen es {s.currentMargin !== undefined ? pctText(s.currentMargin) : "—"}, bajo el {pctText(params.minMargin, 0)} mínimo. El precio mínimo es {formatPrice(s.minimum)}.
          </Notice>
        )}
        {s.mode === "costo" && hasPrice && s.currentMargin !== undefined && s.currentMargin < 0 && (
          <p className="flex items-center gap-2 text-[0.75rem] text-(--adm-bad)"><TriangleAlert aria-hidden className="size-3.5" /> Con este precio pierdes dinero por cada venta.</p>
        )}

        {table.length > 0 && (
          <details className="group rounded-[3px] border border-line bg-cream/40">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-[0.8125rem] text-ink select-none [&::-webkit-details-marker]:hidden">
              <span>Tabla de margen <span className="text-taupe">· ganancia por unidad a cada precio</span></span>
              <ChevronDown aria-hidden className="size-4 text-taupe transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-2 border-t border-line px-4 py-4">
              <MarginTable rows={table} />
              <p className="text-[0.6875rem] leading-snug text-taupe">Pedido de 1 unidad (la bolsa kraft se reparte entre las unidades del pedido). Ganancia = neto − comisión − devoluciones{params.freeShippingRate > 0 ? " − envío" : ""} − costo − embalaje.</p>
            </div>
          </details>
        )}

        {(s.breakdown.length > 0 || s.notes.length > 0) && (
          <details className="group rounded-[3px] border border-line bg-cream/40">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-[0.8125rem] text-ink select-none [&::-webkit-details-marker]:hidden">
              <span>De dónde sale este precio</span>
              <ChevronDown aria-hidden className="size-4 text-taupe transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-4 border-t border-line px-4 py-4">
              <BreakdownList lines={s.breakdown} />
              <SuggestionNotes s={s} />
            </div>
          </details>
        )}
      </div>
    </Panel>
  );
}

function Tile({ label, hint, value, strong, onUse, useLabel }: { label: string; hint: string; value: number | null; strong?: boolean; onUse?: () => void; useLabel?: string }) {
  return (
    <div className={cn("rounded-[3px] border px-4 py-3", strong ? "border-gold-deep/60 bg-gold/10" : "border-line bg-cream/40")}>
      <p className="eyebrow text-[0.5625rem] text-taupe">{label}</p>
      <p className={cn("mt-1 font-serif leading-none tabular-nums", strong ? "text-[1.75rem] text-ink" : "text-[1.375rem] text-ink/85")}>{value === null ? "—" : formatPrice(value)}</p>
      <p className="mt-1.5 text-[0.6875rem] leading-snug text-taupe">{hint}</p>
      {onUse && (
        <button type="button" onClick={onUse} className="mt-1.5 text-[0.6875rem] text-bronze underline-offset-4 hover:underline">
          {useLabel}
        </button>
      )}
    </div>
  );
}
