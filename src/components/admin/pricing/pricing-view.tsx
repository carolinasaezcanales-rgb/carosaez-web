"use client";

import { Check, Download, ListTree, Search, Sparkles, Upload, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { parseAsString, useQueryStates } from "nuqs";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { setCostAction } from "@/app/admin/(panel)/precios/actions";
import { downloadCsv } from "@/components/admin/catalog/csv";
import { Btn, EmptyBlock, Pill, SelectInput, Spinner, TextInput } from "@/components/admin/catalog/kit";
import { formatPrice } from "@/lib/format";
import { marginBand, marginTable, priceLight, suggestPrice, type Comparable, type PriceLight, type PriceSuggestion, type PricingParams } from "@/lib/pricing";
import { cn, normalize } from "@/lib/utils";
import { ApplyDialog, ImportCostsDialog, type PriceChange } from "./pricing-dialogs";
import { MarginTable } from "./margin-table";
import { bandText, BreakdownList, ConfidencePill, LightBadge, pctText, signedPct, SuggestionNotes } from "./shared";

export type PricingRow = {
  slug: string;
  name: string;
  image: string;
  category: string;
  material: string;
  status: "active" | "draft" | "archived";
  price: number;
  compareAtPrice?: number;
  costPrice?: number;
  weightGrams: number;
};

type Choice = { value: string; label: string };
type Computed = PricingRow & { s: PriceSuggestion; light: PriceLight };

const statusLabel = { active: "Activo", draft: "Borrador", archived: "Archivado" } as const;

export function PricingView({ rows: initialRows, params, categories, materials }: { rows: PricingRow[]; params: PricingParams; categories: Choice[]; materials: Choice[] }) {
  const [rows, setRows] = useState(initialRows);
  const [q, setQ] = useQueryStates({
    q: parseAsString.withDefault(""),
    filtro: parseAsString.withDefault(""),
    estado: parseAsString.withDefault(""),
    cat: parseAsString.withDefault(""),
    orden: parseAsString.withDefault("nombre"),
  });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [applyOpen, setApplyOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);

  const label = (list: Choice[], v: string) => list.find((c) => c.value === v)?.label ?? v;

  const comparables: Comparable[] = useMemo(
    () => rows.filter((r) => r.status === "active").map((r) => ({ slug: r.slug, category: r.category, material: r.material, price: r.price, weightGrams: r.weightGrams, status: r.status })),
    [rows],
  );
  const computed: Computed[] = useMemo(
    () =>
      rows.map((r) => {
        const s = suggestPrice({ slug: r.slug, category: r.category, material: r.material, weightGrams: r.weightGrams, price: r.price, costPrice: r.costPrice }, params, comparables);
        return { ...r, s, light: priceLight(r.price, s) };
      }),
    [rows, params, comparables],
  );

  const counts = useMemo(() => {
    const live = computed.filter((r) => r.status !== "archived");
    return {
      total: live.length,
      noCost: live.filter((r) => r.s.mode === "referencia").length,
      belowMin: live.filter((r) => r.light === "rojo").length,
      belowSuggested: live.filter((r) => r.light === "rojo" || r.light === "amarillo").length,
    };
  }, [computed]);

  const visible = useMemo(() => {
    const term = normalize(q.q);
    const list = computed.filter((r) => {
      if (q.estado ? r.status !== q.estado : r.status === "archived") return false;
      if (q.cat && r.category !== q.cat) return false;
      if (term && !normalize(`${r.name} ${r.slug}`).includes(term)) return false;
      if (q.filtro === "sin-costo" && r.s.mode !== "referencia") return false;
      if (q.filtro === "bajo-minimo" && r.light !== "rojo") return false;
      if (q.filtro === "bajo-sugerido" && !(r.light === "rojo" || r.light === "amarillo")) return false;
      if (q.filtro === "en-orden" && r.light !== "verde") return false;
      return true;
    });
    const margin = (r: Computed) => (r.s.currentMargin !== undefined && Number.isFinite(r.s.currentMargin) ? r.s.currentMargin : Number.POSITIVE_INFINITY);
    const sorters: Record<string, (a: Computed, b: Computed) => number> = {
      nombre: (a, b) => a.name.localeCompare(b.name, "es"),
      "margen-asc": (a, b) => margin(a) - margin(b),
      "margen-desc": (a, b) => (margin(b) === Infinity ? -1 : margin(b)) - (margin(a) === Infinity ? -1 : margin(a)),
      "dif-desc": (a, b) => (b.s.deltaPct ?? -Infinity) - (a.s.deltaPct ?? -Infinity),
      "precio-asc": (a, b) => a.price - b.price,
      "precio-desc": (a, b) => b.price - a.price,
      confianza: (a, b) => ["alta", "media", "baja"].indexOf(a.s.confidence) - ["alta", "media", "baja"].indexOf(b.s.confidence),
    };
    return [...list].sort(sorters[q.orden] ?? sorters.nombre);
  }, [computed, q]);

  const filtersActive = Boolean(q.q || q.filtro || q.estado || q.cat);
  const clearFilters = () => setQ({ q: null, filtro: null, estado: null, cat: null });

  const patch = (slug: string, p: Partial<PricingRow>) => setRows((rs) => rs.map((r) => (r.slug === slug ? { ...r, ...p } : r)));

  async function saveCost(slug: string, cost: number | null) {
    const res = await setCostAction(slug, cost);
    if (!res.ok) {
      toast.error(res.message);
      return false;
    }
    patch(slug, { costPrice: res.costPrice ?? undefined });
    toast.success(res.costPrice ? "Costo guardado" : "Costo quitado");
    return true;
  }

  const toggle = (slug: string) => setSelected((s) => { const n = new Set(s); if (n.has(slug)) n.delete(slug); else n.add(slug); return n; });
  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.has(r.slug));
  const toggleAll = () => setSelected(allVisibleSelected ? new Set() : new Set(visible.map((r) => r.slug)));

  const chosen = computed.filter((r) => selected.has(r.slug));
  const changes: PriceChange[] = chosen
    .filter((r) => r.s.suggested > 0 && r.s.suggested !== r.price)
    .map((r) => ({ slug: r.slug, name: r.name, from: r.price, to: r.s.suggested, confidence: r.s.confidence, mode: r.s.mode }));

  const exportCsv = () =>
    downloadCsv("precios-carosaez.csv", [
      ["slug", "nombre", "categoria", "material", "estado", "costo", "precio", "margen_actual_pct", "minimo", "sugerido", "premium", "diferencia_pct", "confianza", "modo", "semaforo"],
      ...visible.map((r) => [
        r.slug, r.name, label(categories, r.category), label(materials, r.material), statusLabel[r.status], r.costPrice ?? "", r.price,
        r.s.currentMargin !== undefined && Number.isFinite(r.s.currentMargin) ? (r.s.currentMargin * 100).toFixed(1) : "",
        r.s.minimum ?? "", r.s.suggested || "", r.s.premium || "",
        r.s.deltaPct !== undefined ? (r.s.deltaPct * 100).toFixed(1) : "",
        r.s.confidence, r.s.mode, r.light,
      ]),
    ]);

  const detailRow = detail ? computed.find((r) => r.slug === detail) : undefined;

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2 text-[0.75rem]">
        <Pill>{counts.total} productos</Pill>
        <FilterPill active={q.filtro === "sin-costo"} tone="amber" onClick={() => setQ({ filtro: q.filtro === "sin-costo" ? null : "sin-costo" })}>{counts.noCost} sin costo</FilterPill>
        <FilterPill active={q.filtro === "bajo-minimo"} tone="red" onClick={() => setQ({ filtro: q.filtro === "bajo-minimo" ? null : "bajo-minimo" })}>{counts.belowMin} bajo el mínimo</FilterPill>
        <FilterPill active={q.filtro === "bajo-sugerido"} tone="amber" onClick={() => setQ({ filtro: q.filtro === "bajo-sugerido" ? null : "bajo-sugerido" })}>{counts.belowSuggested} bajo el sugerido</FilterPill>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 rounded-[3px] border border-line bg-ivory/70 p-3 lg:grid-cols-4">
        <div className="relative col-span-2 lg:col-span-4">
          <Search aria-hidden strokeWidth={1.4} className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-taupe" />
          <TextInput type="search" aria-label="Buscar productos" placeholder="Buscar por nombre o slug" value={q.q} onChange={(e) => setQ({ q: e.target.value || null })} className="pl-9" />
        </div>
        <SelectInput aria-label="Filtro de precio" value={q.filtro} onChange={(e) => setQ({ filtro: e.target.value || null })}>
          <option value="">Todos los precios</option>
          <option value="sin-costo">Sin costo</option>
          <option value="bajo-minimo">Bajo el mínimo</option>
          <option value="bajo-sugerido">Bajo el sugerido</option>
          <option value="en-orden">En orden</option>
        </SelectInput>
        <SelectInput aria-label="Estado" value={q.estado} onChange={(e) => setQ({ estado: e.target.value || null })}>
          <option value="">Activos y borradores</option>
          <option value="active">Solo activos</option>
          <option value="draft">Solo borradores</option>
          <option value="archived">Archivados</option>
        </SelectInput>
        <SelectInput aria-label="Categoría" value={q.cat} onChange={(e) => setQ({ cat: e.target.value || null })}>
          <option value="">Categoría</option>
          {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </SelectInput>
        <SelectInput aria-label="Ordenar" value={q.orden} onChange={(e) => setQ({ orden: e.target.value === "nombre" ? null : e.target.value })}>
          <option value="nombre">Orden: nombre (A–Z)</option>
          <option value="margen-asc">Margen: menor a mayor</option>
          <option value="margen-desc">Margen: mayor a menor</option>
          <option value="dif-desc">Mayor diferencia con el sugerido</option>
          <option value="precio-asc">Precio: menor a mayor</option>
          <option value="precio-desc">Precio: mayor a menor</option>
          <option value="confianza">Confianza (alta primero)</option>
        </SelectInput>
        <div className="col-span-2 flex flex-wrap items-center gap-2 lg:col-span-4">
          <Btn variant="outline" size="sm" onClick={exportCsv}><Download aria-hidden /> Exportar CSV</Btn>
          <Btn variant="outline" size="sm" onClick={() => setImportOpen(true)}><Upload aria-hidden /> Importar costos</Btn>
          <span className="ml-auto text-[0.75rem] text-taupe" role="status" aria-live="polite">{visible.length} de {rows.length}</span>
          {filtersActive && <Btn variant="ghost" size="sm" onClick={clearFilters}><X aria-hidden /> Limpiar</Btn>}
        </div>
      </div>

      {selected.size > 0 && (
        <div role="region" aria-label="Acciones sobre la selección" className="sticky top-2 z-20 mb-4 flex flex-wrap items-center gap-3 rounded-[3px] border border-gold-deep/50 bg-ivory px-4 py-2.5 shadow-md">
          <span className="text-[0.8125rem] text-ink">{selected.size} seleccionado{selected.size === 1 ? "" : "s"}</span>
          <Btn variant="gold" size="sm" onClick={() => setApplyOpen(true)} disabled={changes.length === 0}>
            <Sparkles aria-hidden /> Aplicar sugeridos a los seleccionados
          </Btn>
          {changes.length === 0 && <span className="text-[0.75rem] text-taupe">Los seleccionados ya tienen el precio sugerido.</span>}
          <Btn variant="ghost" size="sm" className="ml-auto" onClick={() => setSelected(new Set())}>Quitar selección</Btn>
        </div>
      )}

      <div className="overflow-hidden rounded-[3px] border border-line bg-ivory/70">
        {visible.length === 0 ? (
          <EmptyBlock
            icon={<Search aria-hidden strokeWidth={1.2} className="size-5" />}
            title={rows.length === 0 ? "Aún no hay productos" : "Sin resultados"}
            action={filtersActive ? <Btn variant="outline" size="sm" onClick={clearFilters}>Limpiar filtros</Btn> : undefined}
          >
            {rows.length === 0 ? "Crea tu primera joya para empezar a fijar precios." : "Prueba con otros filtros."}
          </EmptyBlock>
        ) : (
          <>
            <ul className="divide-y divide-line/70 md:hidden" aria-label="Precios por producto">
              {visible.map((r) => (
                <li key={r.slug} className="p-4">
                  <div className="flex items-start gap-3">
                    <input type="checkbox" aria-label={`Seleccionar ${r.name}`} checked={selected.has(r.slug)} onChange={() => toggle(r.slug)} className="mt-1 size-4 accent-[var(--color-bronze)]" />
                    <Thumb src={r.image} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink">{r.name}</p>
                      <p className="truncate text-[0.75rem] text-taupe">{label(categories, r.category)} · {label(materials, r.material)}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5"><LightBadge light={r.light} /><ConfidencePill value={r.s.confidence} /></div>
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-2 text-[0.8125rem]">
                    <Stat label="Costo"><CostCell row={r} onSave={(c) => saveCost(r.slug, c)} /></Stat>
                    <Stat label="Precio">{formatPrice(r.price)}</Stat>
                    <Stat label="Margen"><MarginText r={r} /></Stat>
                    <Stat label="Mínimo">{r.s.minimum === null ? "—" : formatPrice(r.s.minimum)}</Stat>
                    <Stat label="Sugerido"><SuggestedText r={r} /></Stat>
                    <Stat label="Premium">{r.s.premium ? formatPrice(r.s.premium) : "—"}</Stat>
                  </dl>
                  <button type="button" onClick={() => setDetail(r.slug)} className="mt-3 inline-flex items-center gap-1.5 text-[0.75rem] text-bronze underline-offset-4 hover:underline"><ListTree aria-hidden className="size-3.5" /> Ver desglose y tabla de margen</button>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[70rem] text-[0.8125rem]">
                <caption className="sr-only">Costo, margen y precio sugerido por producto</caption>
                <thead>
                  <tr className="eyebrow border-b border-line bg-sand/50 text-left text-[0.5625rem] text-taupe">
                    <th scope="col" className="w-10 px-3 py-3"><input type="checkbox" aria-label="Seleccionar todos los visibles" checked={allVisibleSelected} onChange={toggleAll} className="size-4 accent-[var(--color-bronze)]" /></th>
                    <th scope="col" className="px-3 py-3 font-medium">Producto</th>
                    <th scope="col" className="w-40 whitespace-nowrap px-3 py-3 font-medium">Costo compra</th>
                    <th scope="col" className="w-24 px-3 py-3 text-right font-medium">Precio</th>
                    <th scope="col" className="w-20 px-3 py-3 text-right font-medium">Margen</th>
                    <th scope="col" className="w-24 px-3 py-3 text-right font-medium">Mínimo</th>
                    <th scope="col" className="w-36 px-3 py-3 text-right font-medium">Sugerido</th>
                    <th scope="col" className="w-24 px-3 py-3 text-right font-medium">Premium</th>
                    <th scope="col" className="w-36 px-3 py-3 font-medium">Confianza</th>
                    <th scope="col" className="w-36 px-3 py-3 font-medium">Estado</th>
                    <th scope="col" className="w-10 px-2 py-3"><span className="sr-only">Detalle</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.slug} className={cn("border-b border-line/70 align-middle last:border-0 hover:bg-sand/30", selected.has(r.slug) && "bg-gold/8")}>
                      <td className="px-3 py-3"><input type="checkbox" aria-label={`Seleccionar ${r.name}`} checked={selected.has(r.slug)} onChange={() => toggle(r.slug)} className="size-4 accent-[var(--color-bronze)]" /></td>
                      <td className="px-3 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Thumb src={r.image} />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink">{r.name}</p>
                            <p className="truncate text-[0.6875rem] text-taupe">{label(categories, r.category)} · {label(materials, r.material)}{r.status !== "active" ? ` · ${statusLabel[r.status]}` : ""}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3"><CostCell row={r} onSave={(c) => saveCost(r.slug, c)} /></td>
                      <td className="px-3 py-3 text-right tabular-nums text-ink">{formatPrice(r.price)}</td>
                      <td className="px-3 py-3 text-right tabular-nums"><MarginText r={r} /></td>
                      <td className="px-3 py-3 text-right tabular-nums text-taupe">{r.s.minimum === null ? "—" : formatPrice(r.s.minimum)}</td>
                      <td className="px-3 py-3 text-right tabular-nums"><SuggestedText r={r} /></td>
                      <td className="px-3 py-3 text-right tabular-nums text-taupe">{r.s.premium ? formatPrice(r.s.premium) : "—"}</td>
                      <td className="px-3 py-3"><ConfidencePill value={r.s.confidence} /></td>
                      <td className="px-3 py-3"><LightBadge light={r.light} /></td>
                      <td className="px-2 py-3 text-right">
                        <button type="button" aria-label={`Ver desglose de ${r.name}`} title="Desglose y tabla de margen" onClick={() => setDetail(r.slug)} className="grid size-8 place-items-center rounded-[2px] text-taupe hover:bg-sand hover:text-ink"><ListTree aria-hidden className="size-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      <p className="mt-3 text-[0.75rem] leading-relaxed text-taupe">
        Haz clic en un costo para editarlo. El sugerido sale de tu política de precios (Ajustes); sin costo es solo una referencia de tu propio catálogo (baja confianza). Margen = sobre el precio neto, después de comisión y devoluciones.
      </p>

      <ApplyDialog
        open={applyOpen}
        onOpenChange={setApplyOpen}
        changes={changes}
        skipped={chosen.length - changes.length}
        onApplied={(applied) => {
          setRows((rs) => rs.map((r) => applied.find((a) => a.slug === r.slug) ? { ...r, price: applied.find((a) => a.slug === r.slug)!.price } : r));
          setSelected(new Set());
        }}
      />
      <ImportCostsDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        rows={rows}
        onDone={(done) => setRows((rs) => rs.map((r) => { const d = done.find((x) => x.slug === r.slug); return d ? { ...r, costPrice: d.cost ?? undefined } : r; }))}
      />
      <DetailDialog row={detailRow} params={params} onClose={() => setDetail(null)} />
    </div>
  );
}

function FilterPill({ active, tone, onClick, children }: { active: boolean; tone: "amber" | "red"; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={cn("rounded-[2px] outline-offset-2", active && "ring-1 ring-ink")}>
      <Pill tone={tone}>{children}</Pill>
    </button>
  );
}

function Thumb({ src }: { src: string }) {
  return (
    <span className="relative size-11 shrink-0 overflow-hidden rounded-[2px] bg-sand">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" loading="lazy" className="size-full object-cover" /> : null}
    </span>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="eyebrow mb-0.5 text-[0.5rem] text-taupe">{label}</dt>
      <dd className="tabular-nums text-ink">{children}</dd>
    </div>
  );
}

function MarginText({ r }: { r: Computed }) {
  if (r.s.currentMargin === undefined || !Number.isFinite(r.s.currentMargin)) return <span className="text-taupe">—</span>;
  const band = marginBand(r.price, r.s);
  return <span className={cn("font-medium", bandText[band])}>{pctText(r.s.currentMargin, 0)}</span>;
}

function SuggestedText({ r }: { r: Computed }) {
  if (!r.s.suggested) return <span className="text-taupe">—</span>;
  const d = r.s.deltaPct;
  return (
    <span className="inline-flex flex-col items-end">
      <span className="font-medium text-ink">{formatPrice(r.s.suggested)}</span>
      {d !== undefined && d !== 0 && <span className="text-[0.6875rem] whitespace-nowrap text-taupe">{signedPct(d)} vs. actual</span>}
      {d === 0 && <span className="text-[0.6875rem] text-(--adm-ok)">= actual</span>}
    </span>
  );
}

/** Costo editable en línea: clic para editar, Enter guarda, Esc cancela; vacío quita el costo. */
function CostCell({ row, onSave }: { row: Computed; onSave: (cost: number | null) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const commit = async () => {
    const t = draft.trim();
    const n = t === "" ? null : Number(t);
    if (n !== null && (!Number.isInteger(n) || n < 0 || n > 100_000_000)) {
      toast.error("Ingresa un monto entero en pesos.");
      return;
    }
    const value = n && n > 0 ? n : null;
    if (value === (row.costPrice ?? null)) return setEditing(false);
    setSaving(true);
    const ok = await onSave(value);
    setSaving(false);
    if (ok) setEditing(false);
  };

  if (editing) {
    return (
      <span className="flex items-center gap-1">
        <input
          autoFocus
          inputMode="numeric"
          aria-label={`Costo de compra de ${row.name}`}
          value={draft}
          disabled={saving}
          placeholder="Ej. 8500"
          onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ""))}
          onKeyDown={(e) => {
            if (e.key === "Enter") void commit();
            if (e.key === "Escape") setEditing(false);
          }}
          className="h-8 w-24 rounded-[2px] border border-gold-deep bg-ivory px-2 text-[0.8125rem] tabular-nums focus:outline-none"
        />
        <button type="button" aria-label="Guardar costo" disabled={saving} onClick={() => void commit()} className="grid size-7 place-items-center rounded-[2px] text-(--adm-ok) hover:bg-sand">
          {saving ? <Spinner className="size-3.5" /> : <Check aria-hidden className="size-4" />}
        </button>
        <button type="button" aria-label="Cancelar" disabled={saving} onClick={() => setEditing(false)} className="grid size-7 place-items-center rounded-[2px] text-taupe hover:bg-sand"><X aria-hidden className="size-4" /></button>
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-label={row.costPrice ? `Costo de ${row.name}: ${formatPrice(row.costPrice)}. Editar` : `Agregar costo de ${row.name}`}
      onClick={() => { setDraft(row.costPrice ? String(row.costPrice) : ""); setEditing(true); }}
      className={cn("-mx-1.5 rounded-[2px] px-1.5 py-0.5 text-left whitespace-nowrap tabular-nums transition-colors hover:bg-sand", row.costPrice ? "text-ink" : "text-bronze italic")}
    >
      {row.costPrice ? formatPrice(row.costPrice) : "Agregar costo"}
    </button>
  );
}

function DetailDialog({ row, params, onClose }: { row?: Computed; params: PricingParams; onClose: () => void }) {
  const table = row && row.s.mode === "costo" && row.costPrice ? marginTable(row.costPrice, row.s, params, row.price) : [];
  return (
    <Dialog.Root open={Boolean(row)} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-ink/45 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-[81] flex max-h-[88dvh] w-[min(95vw,56rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[3px] border border-line bg-cream shadow-2xl">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
            <div>
              <Dialog.Title className="font-serif text-[1.375rem] text-ink">{row?.name}</Dialog.Title>
              <Dialog.Description className="mt-1 text-[0.8125rem] text-taupe">De dónde sale el precio sugerido y cuánto ganas a cada precio.</Dialog.Description>
            </div>
            <Dialog.Close aria-label="Cerrar" className="grid size-8 place-items-center rounded-full hover:bg-sand"><X aria-hidden className="size-4" /></Dialog.Close>
          </header>
          {row && (
            <div data-lenis-prevent className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {table.length > 0 && (
                <section>
                  <h3 className="eyebrow mb-2 text-[0.625rem] text-taupe">Tabla de margen</h3>
                  <MarginTable rows={table} />
                </section>
              )}
              <section className="grid gap-5 md:grid-cols-2">
                <div>
                  <h3 className="eyebrow mb-2 text-[0.625rem] text-taupe">Desglose del precio sugerido</h3>
                  {row.s.breakdown.length ? <BreakdownList lines={row.s.breakdown} /> : <p className="text-[0.8125rem] text-taupe">Sin datos suficientes.</p>}
                </div>
                <div>
                  <h3 className="eyebrow mb-2 text-[0.625rem] text-taupe">Supuestos y notas</h3>
                  <SuggestionNotes s={row.s} />
                </div>
              </section>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
