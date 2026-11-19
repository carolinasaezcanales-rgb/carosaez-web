"use client";

import { AlertTriangle, Download, Minus, PackageCheck, Plus, Search, Upload, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { parseAsString, useQueryStates } from "nuqs";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { adjustStockAction, importStockAction } from "@/app/admin/(panel)/inventario/actions";
import { cn, normalize } from "@/lib/utils";
import { downloadCsv, headerIndex, parseCsv } from "./csv";
import { STOCK_REASONS } from "./inventory-rules";
import { Btn, EmptyBlock, FormField, Notice, Panel, Pill, SelectInput, Spinner, TextInput } from "./kit";

export type StockRow = {
  slug: string;
  name: string;
  image: string;
  /** Valor de la opción o "_" si no tiene. */
  option: string;
  optionName?: string;
  stock: number;
  status: "active" | "draft" | "archived";
  /** Códigos de la variante (para exportar a marketplaces). El del fabricante es privado: solo admin. */
  sku?: string;
  ean?: string;
  supplierCode?: string;
  price: number;
  weightGrams: number;
};

export type StockHistoryItem = { id: string; at: string; actor: string; slug: string; name: string; option: string; delta: number; stock: number; reason: string };

const statusLabel = { active: "Activo", draft: "Borrador", archived: "Archivado" } as const;

export function InventoryView({
  rows,
  threshold,
  history,
}: {
  rows: StockRow[];
  threshold: number;
  history: StockHistoryItem[];
}) {
  const router = useRouter();
  const [q, setQ] = useQueryStates({
    q: parseAsString.withDefault(""),
    estado: parseAsString.withDefault("active"),
    nivel: parseAsString.withDefault(""),
  });
  const [adjust, setAdjust] = useState<{ row: StockRow; mode: "delta" | "set"; sign: 1 | -1 } | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const order = useMemo(() => new Map(rows.map((r, i) => [`${r.slug}:${r.option}`, i])), [rows]);
  const visible = useMemo(() => {
    const term = normalize(q.q);
    return rows
      .filter((r) => {
        if (term && !normalize(`${r.name} ${r.slug} ${r.option}`).includes(term)) return false;
        if (q.estado && q.estado !== "all" && r.status !== q.estado) return false;
        if (q.nivel === "bajo" && !(r.stock > 0 && r.stock <= threshold)) return false;
        if (q.nivel === "agotado" && r.stock > 0) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, "es") || order.get(`${a.slug}:${a.option}`)! - order.get(`${b.slug}:${b.option}`)!);
  }, [rows, q, threshold, order]);

  const active = rows.filter((r) => r.status === "active");
  const units = active.reduce((a, r) => a + r.stock, 0);
  const low = active.filter((r) => r.stock > 0 && r.stock <= threshold).length;
  const out = active.filter((r) => r.stock <= 0).length;

  const exportCsv = () => {
    downloadCsv("inventario-carosaez.csv", [
      ["sku", "ean", "codigo_fabricante", "slug", "producto", "opcion", "stock", "precio_clp", "peso_g", "estado"],
      ...rows.map((r) => [r.sku ?? "", r.ean ?? "", r.supplierCode ?? "", r.slug, r.name, r.option === "_" ? "" : r.option, r.stock, r.price, r.weightGrams, statusLabel[r.status]]),
    ]);
    toast.success("Inventario exportado");
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Unidades en stock", value: units.toLocaleString("es-CL"), sub: "Solo productos activos" },
          { label: "Variantes activas", value: active.length, sub: `${new Set(active.map((r) => r.slug)).size} productos` },
          { label: "Stock bajo", value: low, sub: `${threshold} unidades o menos`, tone: low ? "warn" : undefined },
          { label: "Agotadas", value: out, sub: "Sin unidades", tone: out ? "bad" : undefined },
        ].map((c) => (
          <div key={c.label} className="rounded-[3px] border border-line bg-ivory/70 px-4 py-3.5">
            <p className="eyebrow text-[0.5625rem] text-taupe">{c.label}</p>
            <p className={cn("mt-1 font-serif text-[1.75rem] leading-none tabular-nums", c.tone === "bad" ? "text-(--adm-bad)" : c.tone === "warn" ? "text-bronze" : "text-ink")}>{c.value}</p>
            <p className="mt-1.5 text-[0.75rem] text-taupe">{c.sub}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-[3px] border border-line bg-ivory/70 p-3">
        <div className="relative min-w-52 flex-1">
          <Search aria-hidden strokeWidth={1.4} className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-taupe" />
          <TextInput type="search" aria-label="Buscar en inventario" placeholder="Buscar producto u opción" value={q.q} onChange={(e) => setQ({ q: e.target.value || null })} className="pl-9" />
        </div>
        <SelectInput aria-label="Estado" value={q.estado} onChange={(e) => setQ({ estado: e.target.value === "active" ? null : e.target.value })} className="w-40">
          <option value="active">Activos</option>
          <option value="draft">Borradores</option>
          <option value="archived">Archivados</option>
          <option value="all">Todos</option>
        </SelectInput>
        <SelectInput aria-label="Nivel de stock" value={q.nivel} onChange={(e) => setQ({ nivel: e.target.value || null })} className="w-44">
          <option value="">Todos los niveles</option>
          <option value="bajo">Stock bajo</option>
          <option value="agotado">Agotado</option>
        </SelectInput>
        <Btn variant="outline" onClick={exportCsv}><Download aria-hidden /> Exportar CSV</Btn>
        <Btn variant="outline" onClick={() => setImportOpen(true)}><Upload aria-hidden /> Importar CSV</Btn>
      </div>

      <div className="overflow-hidden rounded-[3px] border border-line bg-ivory/70">
        {visible.length === 0 ? (
          <EmptyBlock icon={<PackageCheck aria-hidden strokeWidth={1.2} className="size-5" />} title="Nada que mostrar">
            {rows.length === 0 ? "Aún no hay productos en el catálogo." : "Ninguna variante coincide con estos filtros."}
          </EmptyBlock>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-[0.8125rem]">
              <caption className="sr-only">Stock por producto y opción</caption>
              <thead>
                <tr className="eyebrow border-b border-line bg-sand/50 text-left text-[0.5625rem] text-taupe">
                  <th scope="col" className="px-4 py-3 font-medium">Producto</th>
                  <th scope="col" className="px-3 py-3 font-medium">Opción</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Stock</th>
                  <th scope="col" className="w-56 px-3 py-3 text-right font-medium">Ajuste rápido</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const isOut = r.stock <= 0;
                  const isLow = !isOut && r.stock <= threshold;
                  return (
                    <tr key={`${r.slug}:${r.option}`} className="border-b border-line/70 last:border-0 hover:bg-sand/30">
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-3">
                          <span className="size-10 shrink-0 overflow-hidden rounded-[2px] bg-sand">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {r.image && <img src={r.image} alt="" loading="lazy" className="size-full object-cover" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-ink">{r.name}</span>
                            {r.status !== "active" && <span className="text-[0.6875rem] text-taupe">{statusLabel[r.status]}</span>}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-taupe">{r.option === "_" ? "—" : `${r.optionName ?? ""} ${r.option}`.trim()}</td>
                      <td className="px-3 py-2.5 text-right">
                        <span className={cn("inline-flex items-center gap-2 tabular-nums", isOut ? "text-(--adm-bad)" : isLow ? "text-bronze" : "text-ink")}>
                          {(isOut || isLow) && <AlertTriangle aria-hidden strokeWidth={1.4} className="size-3.5" />}
                          <span className="text-[0.9375rem] font-medium">{r.stock}</span>
                          {isOut && <Pill tone="red">Agotado</Pill>}
                          {isLow && <Pill tone="amber">Bajo</Pill>}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="flex items-center justify-end gap-1">
                          <button type="button" aria-label={`Restar stock de ${r.name} ${r.option === "_" ? "" : r.option}`} onClick={() => setAdjust({ row: r, mode: "delta", sign: -1 })} className="grid size-8 place-items-center rounded-[2px] border border-line text-ink hover:border-ink hover:bg-sand">
                            <Minus aria-hidden className="size-4" />
                          </button>
                          <button type="button" aria-label={`Sumar stock de ${r.name} ${r.option === "_" ? "" : r.option}`} onClick={() => setAdjust({ row: r, mode: "delta", sign: 1 })} className="grid size-8 place-items-center rounded-[2px] border border-line text-ink hover:border-ink hover:bg-sand">
                            <Plus aria-hidden className="size-4" />
                          </button>
                          <Btn variant="ghost" size="sm" onClick={() => setAdjust({ row: r, mode: "set", sign: 1 })}>Fijar…</Btn>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Panel title="Movimientos recientes" description="Cada ajuste queda registrado con quién lo hizo y por qué.">
        {history.length === 0 ? (
          <p className="text-[0.8125rem] text-taupe">Aún no hay ajustes registrados.</p>
        ) : (
          <ol className="divide-y divide-line/70 text-[0.8125rem]">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
                <span>
                  <span className="text-ink">{h.name}</span>
                  {h.option !== "_" && <span className="text-taupe"> · {h.option}</span>}
                  <span className={cn("ml-2 tabular-nums", h.delta >= 0 ? "text-(--adm-ok)" : "text-(--adm-bad)")}>{h.delta > 0 ? "+" : ""}{h.delta}</span>
                  <span className="text-taupe"> → {h.stock}</span>
                  {h.reason && <span className="text-taupe"> · {h.reason}</span>}
                </span>
                <span className="text-[0.75rem] text-taupe">{h.actor} · {new Date(h.at).toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santiago" })}</span>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      {adjust && <AdjustDialog key={`${adjust.row.slug}:${adjust.row.option}:${adjust.mode}:${adjust.sign}`} state={adjust} onClose={() => setAdjust(null)} onDone={() => { setAdjust(null); router.refresh(); }} />}
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} rows={rows} onDone={() => router.refresh()} />
    </div>
  );
}

function AdjustDialog({ state, onClose, onDone }: { state: { row: StockRow; mode: "delta" | "set"; sign: 1 | -1 }; onClose: () => void; onDone: () => void }) {
  const { row } = state;
  const [mode, setMode] = useState<"add" | "sub" | "set">(state.mode === "set" ? "set" : state.sign === 1 ? "add" : "sub");
  const [amount, setAmount] = useState(state.mode === "set" ? String(row.stock) : "1");
  const [reason, setReason] = useState<(typeof STOCK_REASONS)[number]>(state.sign === -1 && state.mode === "delta" ? "Venta en local o feria" : "Reposición");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const n = Number(amount);
  const valid = amount.trim() !== "" && Number.isInteger(n) && n >= 0;
  const next = !valid ? row.stock : mode === "set" ? n : mode === "add" ? row.stock + n : row.stock - n;

  const submit = async () => {
    if (!valid) return setError("Ingresa un número entero.");
    if (next < 0) return setError(`No puedes dejar el stock bajo cero (hay ${row.stock}).`);
    setBusy(true);
    setError(undefined);
    const res = await adjustStockAction({
      slug: row.slug,
      option: row.option,
      mode: mode === "set" ? "set" : "delta",
      value: mode === "sub" ? -n : n,
      reason,
      note: note || undefined,
    });
    setBusy(false);
    if (!res.ok) return setError(res.message);
    toast.success(`Stock actualizado: ${res.stock}`);
    onDone();
  };

  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-ink/45 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-[81] w-[min(94vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-[3px] border border-line bg-cream p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="font-serif text-[1.375rem] leading-tight text-ink">Ajustar stock</Dialog.Title>
              <Dialog.Description className="mt-1 text-[0.8125rem] text-taupe">
                {row.name}{row.option !== "_" ? ` · ${row.option}` : ""} — hay {row.stock}
              </Dialog.Description>
            </div>
            <Dialog.Close aria-label="Cerrar" className="grid size-8 place-items-center rounded-full hover:bg-sand"><X aria-hidden className="size-4" /></Dialog.Close>
          </div>
          <div className="mt-5 grid gap-4">
            <div role="radiogroup" aria-label="Tipo de ajuste" className="grid grid-cols-3 gap-1 rounded-[2px] border border-line p-0.5">
              {([["add", "Sumar"], ["sub", "Restar"], ["set", "Fijar en"]] as const).map(([v, label]) => (
                <button key={v} type="button" role="radio" aria-checked={mode === v} onClick={() => setMode(v)} className={cn("eyebrow rounded-[2px] py-2 text-[0.5625rem] transition-colors", mode === v ? "bg-ink text-cream" : "text-taupe hover:text-ink")}>
                  {label}
                </button>
              ))}
            </div>
            <FormField label="Cantidad" htmlFor="adj-n">
              <div className="flex items-center gap-2">
                <TextInput id="adj-n" autoFocus inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))} onKeyDown={(e) => e.key === "Enter" && void submit()} className="w-28" />
                {mode !== "set" && [1, 5, 10].map((c) => (
                  <button key={c} type="button" onClick={() => setAmount(String(c))} className="rounded-full border border-line px-3 py-1.5 text-[0.75rem] text-taupe hover:border-ink hover:text-ink">{c}</button>
                ))}
              </div>
            </FormField>
            <p className="rounded-[2px] bg-sand/60 px-3 py-2 text-[0.8125rem] text-ink">
              {row.stock} → <strong className={cn("tabular-nums", next < 0 && "text-(--adm-bad)")}>{next}</strong>
            </p>
            <FormField label="Motivo" htmlFor="adj-r">
              <SelectInput id="adj-r" value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
                {STOCK_REASONS.map((r) => <option key={r}>{r}</option>)}
              </SelectInput>
            </FormField>
            <FormField label="Nota (opcional)" htmlFor="adj-note">
              <TextInput id="adj-note" value={note} maxLength={160} onChange={(e) => setNote(e.target.value)} placeholder="Ej. llegó el pedido del taller" />
            </FormField>
            {error && <Notice tone="error">{error}</Notice>}
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Btn variant="ghost" onClick={onClose}>Cancelar</Btn>
            <Btn onClick={submit} loading={busy} disabled={!valid || next < 0}>Aplicar</Btn>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type ImportLine = { slug: string; option: string; stock: number; name?: string; current?: number; error?: string };

function ImportDialog({ open, onOpenChange, rows, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; rows: StockRow[]; onDone: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [lines, setLines] = useState<ImportLine[] | null>(null);
  const [fileError, setFileError] = useState<string>();
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ applied: number; skipped: number; failed: number } | null>(null);

  const reset = () => {
    setLines(null);
    setFileError(undefined);
    setFileName("");
    setResult(null);
  };

  const onFile = async (file: File) => {
    reset();
    setFileName(file.name);
    if (file.size > 2_000_000) return setFileError("El archivo es demasiado grande (máx. 2 MB).");
    const table = parseCsv(await file.text());
    if (table.length < 2) return setFileError("El archivo está vacío o no tiene filas de datos.");
    const idx = headerIndex(table[0]);
    const iSlug = idx.slug;
    const iOpt = idx.opcion ?? idx.option;
    const iStock = idx.stock ?? idx.stock_nuevo;
    if (iSlug === undefined || iStock === undefined) return setFileError("Faltan columnas. Usa las columnas «slug», «opcion» y «stock» (descarga el CSV de inventario como plantilla).");
    const index = new Map(rows.map((r) => [`${r.slug}\u0000${r.option}`, r]));
    const seen = new Set<string>();
    const parsed: ImportLine[] = table.slice(1).map((cells) => {
      const slug = (cells[iSlug] ?? "").trim();
      const option = ((iOpt !== undefined ? cells[iOpt] : "") ?? "").trim() || "_";
      const raw = (cells[iStock] ?? "").trim();
      const stock = Number(raw);
      const found = index.get(`${slug}\u0000${option}`);
      const dup = seen.has(`${slug}\u0000${option}`);
      seen.add(`${slug}\u0000${option}`);
      let error: string | undefined;
      if (!slug) error = "Falta el slug";
      else if (!found) error = "Producto u opción desconocidos";
      else if (raw === "" || !Number.isInteger(stock) || stock < 0 || stock > 100000) error = "Stock inválido";
      else if (dup) error = "Fila repetida";
      return { slug, option, stock, name: found?.name, current: found?.stock, error };
    });
    if (parsed.length > 2000) return setFileError("Máximo 2.000 filas por importación.");
    setLines(parsed);
  };

  const changes = (lines ?? []).filter((l) => !l.error && l.current !== l.stock);
  const errors = (lines ?? []).filter((l) => l.error);

  const apply = async () => {
    setBusy(true);
    const res = await importStockAction(changes.map(({ slug, option, stock }) => ({ slug, option, stock })), fileName);
    setBusy(false);
    if (!res.ok) return setFileError(res.message);
    setResult({ applied: res.applied, skipped: res.skipped, failed: res.failed.length });
    toast.success(`${res.applied} ajustes aplicados`);
    onDone();
  };

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-ink/45 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-[81] flex max-h-[88dvh] w-[min(95vw,46rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[3px] border border-line bg-cream shadow-2xl">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
            <div>
              <Dialog.Title className="font-serif text-[1.375rem] text-ink">Importar stock desde CSV</Dialog.Title>
              <Dialog.Description className="mt-1 text-[0.8125rem] text-taupe">Columnas: slug, opcion (vacía si no tiene) y stock. Fija el stock de cada fila; revisa la vista previa antes de aplicar.</Dialog.Description>
            </div>
            <Dialog.Close aria-label="Cerrar" className="grid size-8 place-items-center rounded-full hover:bg-sand"><X aria-hidden className="size-4" /></Dialog.Close>
          </header>
          <div data-lenis-prevent className="flex-1 overflow-y-auto px-6 py-5">
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
            <div className="flex flex-wrap items-center gap-3">
              <Btn variant="outline" onClick={() => fileRef.current?.click()}><Upload aria-hidden /> Elegir archivo</Btn>
              <span className="text-[0.8125rem] text-taupe">{fileName || "Ningún archivo seleccionado"}</span>
            </div>
            {fileError && <Notice tone="error" className="mt-4">{fileError}</Notice>}
            {result && (
              <Notice tone="success" className="mt-4" title="Importación lista">
                {result.applied} ajustes aplicados · {result.skipped} sin cambios{result.failed ? ` · ${result.failed} con error` : ""}.
              </Notice>
            )}
            {lines && !result && (
              <div className="mt-5">
                <p className="mb-3 flex flex-wrap gap-2 text-[0.8125rem]">
                  <Pill tone="green">{changes.length} cambios</Pill>
                  <Pill>{lines.length - changes.length - errors.length} sin cambios</Pill>
                  {errors.length > 0 && <Pill tone="red">{errors.length} con errores</Pill>}
                </p>
                <div className="max-h-72 overflow-auto rounded-[3px] border border-line bg-ivory/70">
                  <table className="w-full text-[0.8125rem]">
                    <thead className="eyebrow sticky top-0 bg-sand text-left text-[0.5625rem] text-taupe">
                      <tr><th className="px-3 py-2 font-medium">Producto</th><th className="px-3 py-2 font-medium">Opción</th><th className="px-3 py-2 text-right font-medium">Ahora</th><th className="px-3 py-2 text-right font-medium">Nuevo</th><th className="px-3 py-2 font-medium">Nota</th></tr>
                    </thead>
                    <tbody>
                      {lines.slice(0, 300).map((l, i) => (
                        <tr key={i} className={cn("border-t border-line/70", l.error && "bg-(--adm-bad)/10")}>
                          <td className="px-3 py-1.5">{l.name ?? l.slug}</td>
                          <td className="px-3 py-1.5 text-taupe">{l.option === "_" ? "—" : l.option}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{l.current ?? "—"}</td>
                          <td className={cn("px-3 py-1.5 text-right tabular-nums", !l.error && l.current !== l.stock && "font-medium text-ink")}>{Number.isFinite(l.stock) ? l.stock : "—"}</td>
                          <td className="px-3 py-1.5 text-[0.75rem] text-(--adm-bad)">{l.error}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {lines.length > 300 && <p className="mt-2 text-[0.75rem] text-taupe">Mostrando 300 de {lines.length} filas.</p>}
              </div>
            )}
          </div>
          <footer className="flex items-center justify-end gap-2 border-t border-line px-6 py-3">
            <Btn variant="ghost" onClick={() => onOpenChange(false)}>{result ? "Cerrar" : "Cancelar"}</Btn>
            {!result && (
              <Btn onClick={apply} disabled={changes.length === 0 || busy} loading={busy}>
                {busy ? <Spinner className="size-3.5" /> : null} Aplicar {changes.length || ""} cambios
              </Btn>
            )}
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
