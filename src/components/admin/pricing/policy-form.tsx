"use client";

import { RotateCcw, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { savePricingPolicyAction } from "@/app/admin/(panel)/precios/actions";
import { Btn, FormField, Notice, Panel, TextInput, Toggle } from "@/components/admin/catalog/kit";
import { formatPrice } from "@/lib/format";
import {
  CATEGORY_LABELS,
  DEFAULT_PRICING_PARAMS,
  MATERIAL_LABELS,
  PARAM_HELP,
  packagingPerUnit,
  pricingParamsSchema,
  resolvePricing,
  suggestPrice,
  type PricingParams,
} from "@/lib/pricing";
import { pctText } from "./shared";

type Form = {
  vat: string; target: string; min: string; premium: string; fee: string; returns: string; ship: string;
  box: string; label: string; bag: string; recoverable: boolean;
  mat: Record<string, string>; cat: Record<string, string>;
  roundOn: boolean; endHigh: string; endLow: string; lowBelow: string;
  minComp: string; elasticity: string;
};

const pc = (x: number) => String(Math.round(x * 10000) / 100).replace(".", ",");
const fx = (x: number) => String(x).replace(".", ",");
const toForm = (p: PricingParams): Form => ({
  vat: pc(p.vatRate), target: pc(p.targetMargin), min: pc(p.minMargin), premium: pc(p.premiumUplift),
  fee: pc(p.paymentFeeRate), returns: pc(p.returnsRate), ship: pc(p.freeShippingRate),
  box: String(p.boxCost), label: String(p.labelCost), bag: String(p.bagCost), recoverable: p.vatRecoverable,
  mat: Object.fromEntries(Object.keys(MATERIAL_LABELS).map((k) => [k, fx(p.materialFactors[k] ?? 1)])),
  cat: Object.fromEntries(Object.keys(CATEGORY_LABELS).map((k) => [k, fx(p.categoryFactors[k] ?? 1)])),
  roundOn: p.rounding.enabled, endHigh: String(p.rounding.endingHigh), endLow: String(p.rounding.endingLow), lowBelow: String(p.rounding.lowBelow),
  minComp: String(p.referenceMinComparables), elasticity: fx(p.weightElasticity),
});

const n = (v: string) => (v.trim() === "" ? Number.NaN : Number(v.replace(",", ".")));
const rate = (v: string) => n(v) / 100;

function toParams(f: Form, base: PricingParams): PricingParams {
  return {
    ...base,
    vatRate: rate(f.vat), targetMargin: rate(f.target), minMargin: rate(f.min), premiumUplift: rate(f.premium),
    paymentFeeRate: rate(f.fee), returnsRate: rate(f.returns), freeShippingRate: rate(f.ship),
    boxCost: n(f.box), labelCost: n(f.label), bagCost: n(f.bag), vatRecoverable: f.recoverable,
    materialFactors: { ...base.materialFactors, ...Object.fromEntries(Object.entries(f.mat).map(([k, v]) => [k, n(v)])) },
    categoryFactors: { ...base.categoryFactors, ...Object.fromEntries(Object.entries(f.cat).map(([k, v]) => [k, n(v)])) },
    rounding: { enabled: f.roundOn, endingHigh: n(f.endHigh), endingLow: n(f.endLow), lowBelow: n(f.lowBelow) },
    referenceMinComparables: n(f.minComp), weightElasticity: n(f.elasticity),
  };
}

/** Ruta de zod → clave del formulario (para marcar el campo). */
function fieldOf(path: (string | number)[]): string {
  const [head, sub] = path.map(String);
  const map: Record<string, string> = {
    vatRate: "vat", targetMargin: "target", minMargin: "min", premiumUplift: "premium", paymentFeeRate: "fee",
    returnsRate: "returns", freeShippingRate: "ship", boxCost: "box", labelCost: "label", bagCost: "bag",
    referenceMinComparables: "minComp", weightElasticity: "elasticity",
  };
  if (head === "materialFactors") return `mat.${sub}`;
  if (head === "categoryFactors") return `cat.${sub}`;
  if (head === "rounding") return ({ endingHigh: "endHigh", endingLow: "endLow", lowBelow: "lowBelow", enabled: "roundOn" } as Record<string, string>)[sub] ?? "rounding";
  return map[head] ?? head;
}

const EXAMPLES = [
  { id: "acero", name: "Aros de acero quirúrgico", category: "aros", material: "acero-quirurgico", cost: "4000" },
  { id: "plata", name: "Collar de plata 925", category: "collares", material: "plata-925", cost: "9990" },
  { id: "oro", name: "Collar de plata con baño de oro", category: "collares", material: "plata-925-bano-oro", cost: "15000" },
];

export function PricingPolicyForm({ params, freeShippingThreshold }: { params: PricingParams; freeShippingThreshold: number }) {
  const router = useRouter();
  const [form, setForm] = useState(() => toForm(params));
  const [baseline, setBaseline] = useState(() => JSON.stringify(toForm(params)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const [exCosts, setExCosts] = useState(() => Object.fromEntries(EXAMPLES.map((e) => [e.id, e.cost])));
  const dirty = JSON.stringify(form) !== baseline;
  const err = (k: string) => errors[k];

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setIn = (group: "mat" | "cat", key: string, v: string) => setForm((f) => ({ ...f, [group]: { ...f[group], [key]: v } }));
  const clear = (...keys: string[]) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))));

  const candidate = useMemo(() => toParams(form, params), [form, params]);
  const parsed = useMemo(() => pricingParamsSchema.safeParse(candidate), [candidate]);
  const live = useMemo(() => (parsed.success ? resolvePricing(parsed.data) : null), [parsed]);
  const lastValid = useMemo(() => live ?? params, [live, params]);

  const save = () => {
    if (!parsed.success) {
      const out: Record<string, string> = {};
      for (const i of parsed.error.issues) out[fieldOf(i.path as (string | number)[])] ??= i.message;
      setErrors(out);
      toast.error("Revisa los campos marcados.");
      return;
    }
    startTransition(async () => {
      const res = await savePricingPolicyAction(candidate);
      if (!res.ok) {
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(res.errors ?? {})) out[fieldOf(k.split("."))] = v;
        setErrors(out);
        toast.error(res.message);
        return;
      }
      setErrors({});
      setBaseline(JSON.stringify(form));
      toast.success("Política de precios guardada");
      router.refresh();
    });
  };

  const reset = () => {
    setForm(toForm(DEFAULT_PRICING_PARAMS));
    setErrors({});
    toast.message("Valores por defecto restaurados. Guarda la política para aplicarlos.");
  };

  const pctField = ({ k, id, label, help }: { k: "vat" | "target" | "min" | "premium" | "fee" | "returns" | "ship"; id: string; label: string; help: string }) => (
    <FormField label={label} htmlFor={id} error={err(k)} hint={help}>
      <div className="relative max-w-40">
        <TextInput id={id} inputMode="decimal" value={form[k]} aria-invalid={!!err(k)} onChange={(e) => { set(k, e.target.value.replace(/[^\d.,]/g, "")); clear(k); }} className="pr-8 text-right tabular-nums" />
        <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[0.8125rem] text-taupe">%</span>
      </div>
    </FormField>
  );
  const moneyField = ({ k, id, label, help }: { k: "box" | "label" | "bag"; id: string; label: string; help: string }) => (
    <FormField label={label} htmlFor={id} error={err(k)} hint={help}>
      <div className="relative max-w-40">
        <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[0.8125rem] text-taupe">$</span>
        <TextInput id={id} inputMode="numeric" value={form[k]} aria-invalid={!!err(k)} onChange={(e) => { set(k, e.target.value.replace(/[^\d]/g, "")); clear(k); }} className="pl-7 text-right tabular-nums" />
      </div>
    </FormField>
  );

  const unitPack = packagingPerUnit(lastValid, 1);

  return (
    <Panel
      title="Política de precios"
      description="Los supuestos con los que se calcula el precio sugerido. Son decisiones tuyas, no datos de mercado: cámbialos cuando quieras. Nada cambia en la tienda hasta que apliques un precio."
      actions={
        <div className="flex flex-wrap gap-2">
          <Btn variant="outline" size="sm" onClick={reset}><RotateCcw aria-hidden /> Restablecer valores</Btn>
          <Btn size="sm" onClick={save} loading={pending} disabled={!dirty && Boolean(params.reviewed)}><Save aria-hidden /> Guardar política</Btn>
        </div>
      }
    >
      <div id="politica-precios" className="space-y-7">
        {!params.reviewed && (
          <Notice tone="info" title="Valores por defecto sin revisar">
            Mientras no guardes la política, las sugerencias con costo salen con confianza «media». Revisa cada número y pulsa «Guardar política».
          </Notice>
        )}

        <section aria-labelledby="pp-margen">
          <h3 id="pp-margen" className="eyebrow mb-3 text-[0.625rem] text-bronze">Margen e IVA</h3>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {pctField({k: "target", id: "pp-target", label: "Margen objetivo", help: PARAM_HELP.targetMargin})}
            {pctField({k: "min", id: "pp-min", label: "Margen mínimo", help: PARAM_HELP.minMargin})}
            {pctField({k: "premium", id: "pp-premium", label: "Escalón premium", help: PARAM_HELP.premiumUplift})}
            {pctField({k: "vat", id: "pp-vat", label: "IVA", help: PARAM_HELP.vatRate})}
          </div>
          <label className="mt-4 flex items-start gap-3 rounded-[3px] border border-line bg-cream/40 p-3.5 text-[0.8125rem] text-ink">
            <Toggle checked={form.recoverable} onCheckedChange={(v) => set("recoverable", v)} label="Mis costos llevan IVA recuperable (crédito fiscal)" />
            <span>
              <span className="block font-medium">Mis costos llevan IVA recuperable (crédito fiscal)</span>
              <span className="block text-[0.75rem] text-taupe">{PARAM_HELP.vatRecoverable}</span>
            </span>
          </label>
        </section>

        <section aria-labelledby="pp-var">
          <h3 id="pp-var" className="eyebrow mb-3 text-[0.625rem] text-bronze">Costos variables (sobre el precio neto)</h3>
          <div className="grid gap-4 md:grid-cols-3">
            {pctField({k: "fee", id: "pp-fee", label: "Comisión de medios de pago", help: "Revisa tu contrato con Transbank. La tasa real depende de crédito/débito y se cobra sobre el total con IVA."})}
            {pctField({k: "returns", id: "pp-returns", label: "Devoluciones y cambios", help: PARAM_HELP.returnsRate})}
            {pctField({ k: "ship", id: "pp-ship", label: "Absorción de envío gratis", help: `Por defecto 0 %: el cliente paga el despacho. Hoy el envío es gratis sobre ${formatPrice(freeShippingThreshold)} (Ajustes → Envíos): si mantienes envío gratis sobre ese monto, ese envío lo absorbes tú.` })}
          </div>
        </section>

        <section aria-labelledby="pp-pack">
          <h3 id="pp-pack" className="eyebrow mb-3 text-[0.625rem] text-bronze">Embalaje</h3>
          <div className="grid gap-4 md:grid-cols-3">
            {moneyField({k: "box", id: "pp-box", label: "Caja (por pieza)", help: PARAM_HELP.boxCost})}
            {moneyField({k: "label", id: "pp-label", label: "Etiqueta (por pieza)", help: PARAM_HELP.labelCost})}
            {moneyField({k: "bag", id: "pp-bag", label: "Bolsa kraft (por pedido)", help: PARAM_HELP.bagCost})}
          </div>
          <p className="mt-2 text-[0.75rem] text-taupe">
            Costo de embalaje por pieza en un pedido de 1 unidad: <strong className="font-medium text-ink">{formatPrice(Math.round(unitPack))}</strong> (caja + etiqueta + bolsa ÷ 1). Con 2 unidades: {formatPrice(Math.round(packagingPerUnit(lastValid, 2)))} por pieza.
          </p>
        </section>

        <section aria-labelledby="pp-fact" className="grid gap-6 lg:grid-cols-2">
          <div>
            <h3 id="pp-fact" className="eyebrow mb-1 text-[0.625rem] text-bronze">Factor de calidad por material</h3>
            <p className="mb-3 text-[0.75rem] text-taupe">{PARAM_HELP.materialFactors}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {Object.entries(MATERIAL_LABELS).map(([k, label]) => (
                <FormField key={k} label={label} htmlFor={`pp-mat-${k}`} error={err(`mat.${k}`)}>
                  <TextInput id={`pp-mat-${k}`} inputMode="decimal" value={form.mat[k] ?? ""} aria-invalid={!!err(`mat.${k}`)} onChange={(e) => { setIn("mat", k, e.target.value.replace(/[^\d.,]/g, "")); clear(`mat.${k}`); }} className="max-w-28 text-right tabular-nums" />
                </FormField>
              ))}
            </div>
          </div>
          <div>
            <h3 className="eyebrow mb-1 text-[0.625rem] text-bronze">Factor por categoría</h3>
            <p className="mb-3 text-[0.75rem] text-taupe">{PARAM_HELP.categoryFactors}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <FormField key={k} label={label} htmlFor={`pp-cat-${k}`} error={err(`cat.${k}`)}>
                  <TextInput id={`pp-cat-${k}`} inputMode="decimal" value={form.cat[k] ?? ""} aria-invalid={!!err(`cat.${k}`)} onChange={(e) => { setIn("cat", k, e.target.value.replace(/[^\d.,]/g, "")); clear(`cat.${k}`); }} className="max-w-28 text-right tabular-nums" />
                </FormField>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="pp-round">
          <h3 id="pp-round" className="eyebrow mb-1 text-[0.625rem] text-bronze">Redondeo psicológico</h3>
          <p className="mb-3 text-[0.75rem] text-taupe">{PARAM_HELP.rounding}</p>
          <div className="grid items-end gap-4 md:grid-cols-4">
            <label className="flex items-center gap-3 text-[0.8125rem] text-ink"><Toggle checked={form.roundOn} onCheckedChange={(v) => set("roundOn", v)} label="Redondear a terminados" /> Redondear</label>
            {([["endHigh", "Terminado habitual", "pp-endh"], ["endLow", "Terminado bajo el límite", "pp-endl"], ["lowBelow", "Límite del tramo bajo ($)", "pp-low"]] as const).map(([k, label, id]) => (
              <FormField key={k} label={label} htmlFor={id} error={err(k)}>
                <TextInput id={id} inputMode="numeric" value={form[k]} disabled={!form.roundOn} aria-invalid={!!err(k)} onChange={(e) => { set(k, e.target.value.replace(/[^\d]/g, "")); clear(k); }} className="max-w-32 text-right tabular-nums" />
              </FormField>
            ))}
          </div>
        </section>

        <section aria-labelledby="pp-ref">
          <h3 id="pp-ref" className="eyebrow mb-1 text-[0.625rem] text-bronze">Estimación sin costo (baja confianza)</h3>
          <p className="mb-3 text-[0.75rem] text-taupe">Solo se usa en productos a los que les falta el costo. Compara con tus propios precios; no usa datos de mercado ni de competidores.</p>
          <div className="grid gap-4 md:grid-cols-2">
            <FormField label="Comparables mínimos (misma categoría y material)" htmlFor="pp-mincomp" error={err("minComp")} hint={PARAM_HELP.referenceMinComparables}>
              <TextInput id="pp-mincomp" inputMode="numeric" value={form.minComp} aria-invalid={!!err("minComp")} onChange={(e) => { set("minComp", e.target.value.replace(/[^\d]/g, "")); clear("minComp"); }} className="max-w-28 text-right tabular-nums" />
            </FormField>
            <FormField label="Sensibilidad al peso (0 a 1)" htmlFor="pp-elast" error={err("elasticity")} hint={PARAM_HELP.weightElasticity}>
              <TextInput id="pp-elast" inputMode="decimal" value={form.elasticity} aria-invalid={!!err("elasticity")} onChange={(e) => { set("elasticity", e.target.value.replace(/[^\d.,]/g, "")); clear("elasticity"); }} className="max-w-28 text-right tabular-nums" />
            </FormField>
          </div>
        </section>

        <section aria-labelledby="pp-prev" className="rounded-[3px] border border-gold-deep/40 bg-gold/8 p-4">
          <h3 id="pp-prev" className="font-serif text-[1.0625rem] text-ink">Vista previa en vivo</h3>
          <p className="mb-3 text-[0.75rem] text-taupe">Tres joyas de ejemplo con costos ilustrativos (no son tus productos; puedes cambiar el costo). Se recalculan al editar cualquier valor de arriba{live ? "" : " (hay campos con errores: se muestran los últimos valores válidos)"}.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-[0.8125rem]">
              <caption className="sr-only">Efecto de la política sobre tres productos de ejemplo</caption>
              <thead>
                <tr className="eyebrow text-left text-[0.5625rem] text-taupe">
                  <th scope="col" className="py-2 pr-3 font-medium">Ejemplo</th>
                  <th scope="col" className="w-32 py-2 pr-3 font-medium">Costo de compra</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Mínimo</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Sugerido</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Premium</th>
                  <th scope="col" className="py-2 text-right font-medium">Margen real</th>
                </tr>
              </thead>
              <tbody>
                {EXAMPLES.map((e) => {
                  const cost = n(exCosts[e.id] ?? "");
                  const s = suggestPrice({ category: e.category, material: e.material, costPrice: Number.isFinite(cost) ? cost : undefined }, lastValid);
                  const net = s.suggested / (1 + lastValid.vatRate);
                  const m = s.breakdown.find((l) => l.key === "margin");
                  return (
                    <tr key={e.id} className="border-t border-line/60">
                      <th scope="row" className="py-2 pr-3 text-left font-normal text-ink">{e.name}</th>
                      <td className="py-2 pr-3">
                        <TextInput aria-label={`Costo de ejemplo: ${e.name}`} inputMode="numeric" value={exCosts[e.id]} onChange={(ev) => setExCosts((c) => ({ ...c, [e.id]: ev.target.value.replace(/[^\d]/g, "") }))} className="h-8 w-28 text-right tabular-nums" />
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums text-taupe">{s.minimum ? formatPrice(s.minimum) : "—"}</td>
                      <td className="py-2 pr-3 text-right font-medium tabular-nums text-ink">{s.suggested ? formatPrice(s.suggested) : "—"}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-taupe">{s.premium ? formatPrice(s.premium) : "—"}</td>
                      <td className="py-2 text-right tabular-nums text-taupe">{m && net > 0 ? pctText(m.percent ?? 0) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {Object.keys(errors).length > 0 && <Notice tone="error" onDismiss={() => setErrors({})}>Revisa los campos marcados antes de guardar.</Notice>}
      </div>
    </Panel>
  );
}
