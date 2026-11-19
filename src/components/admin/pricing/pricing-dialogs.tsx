"use client";

import { Upload, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { applyPricesAction, importCostsAction } from "@/app/admin/(panel)/precios/actions";
import { downloadCsv, headerIndex, parseCsv } from "@/components/admin/catalog/csv";
import { Btn, Notice, Pill, Spinner } from "@/components/admin/catalog/kit";
import { formatPrice } from "@/lib/format";
import type { Confidence } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { ConfidencePill, signedPct } from "./shared";

export type PriceChange = { slug: string; name: string; from: number; to: number; confidence: Confidence; mode: "costo" | "referencia" };

const overlay = "fixed inset-0 z-[80] bg-ink/45 backdrop-blur-[2px]";
const content = "fixed top-1/2 left-1/2 z-[81] flex max-h-[88dvh] w-[min(95vw,46rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[3px] border border-line bg-cream shadow-2xl";

/** Confirmación explícita: lista cada cambio (antes → después) y solo entonces aplica. */
export function ApplyDialog({
  open,
  onOpenChange,
  changes,
  skipped,
  onApplied,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  changes: PriceChange[];
  skipped: number;
  onApplied: (applied: { slug: string; price: number }[]) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<{ slug: string; message: string }[]>([]);
  const lowConfidence = changes.filter((c) => c.mode === "referencia").length;

  const apply = async () => {
    setBusy(true);
    const res = await applyPricesAction(changes.map((c) => ({ slug: c.slug, price: c.to, expectedPrice: c.from })));
    setBusy(false);
    if (!res.ok) {
      toast.error(res.message);
      return;
    }
    if (res.applied.length) onApplied(res.applied);
    if (res.failed.length) {
      setProblems(res.failed);
      toast.error(`${res.failed.length} cambio${res.failed.length === 1 ? "" : "s"} no se aplicaron.`);
    } else {
      toast.success(`${res.applied.length} precio${res.applied.length === 1 ? "" : "s"} actualizado${res.applied.length === 1 ? "" : "s"}`);
      onOpenChange(false);
    }
  };

  const nameOf = (slug: string) => changes.find((c) => c.slug === slug)?.name ?? slug;

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setProblems([]); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlay} />
        <Dialog.Content className={content}>
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
            <div>
              <Dialog.Title className="font-serif text-[1.375rem] text-ink">Aplicar precios sugeridos</Dialog.Title>
              <Dialog.Description className="mt-1 text-[0.8125rem] text-taupe">
                Revisa cada cambio. Al confirmar, los precios se actualizan en la tienda y quedan en el historial.
              </Dialog.Description>
            </div>
            <Dialog.Close aria-label="Cerrar" className="grid size-8 place-items-center rounded-full hover:bg-sand"><X aria-hidden className="size-4" /></Dialog.Close>
          </header>
          <div data-lenis-prevent className="flex-1 overflow-y-auto px-6 py-5">
            {lowConfidence > 0 && (
              <Notice tone="warn" className="mb-4" title={`${lowConfidence} cambio${lowConfidence === 1 ? "" : "s"} de baja confianza`}>
                Son productos sin costo: el precio sugerido es solo una referencia de tu catálogo. Considera ingresar el costo antes.
              </Notice>
            )}
            {problems.length > 0 && (
              <Notice tone="error" className="mb-4" title="Algunos cambios no se aplicaron">
                <ul className="list-disc pl-4">{problems.map((p) => <li key={p.slug}>{nameOf(p.slug)}: {p.message}</li>)}</ul>
              </Notice>
            )}
            <div className="overflow-x-auto rounded-[3px] border border-line bg-ivory/70">
              <table className="w-full min-w-[34rem] text-[0.8125rem]">
                <caption className="sr-only">Cambios de precio por aplicar</caption>
                <thead className="eyebrow bg-sand text-left text-[0.5625rem] text-taupe">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Producto</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Antes</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Después</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Cambio</th>
                    <th scope="col" className="px-3 py-2 font-medium">Confianza</th>
                  </tr>
                </thead>
                <tbody>
                  {changes.map((c) => (
                    <tr key={c.slug} className="border-t border-line/70">
                      <td className="px-3 py-2 text-ink">{c.name}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-taupe">{formatPrice(c.from)}</td>
                      <td className="px-3 py-2 text-right font-medium tabular-nums text-ink">{formatPrice(c.to)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-taupe">{signedPct((c.to - c.from) / c.from)}</td>
                      <td className="px-3 py-2"><ConfidencePill value={c.confidence} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {skipped > 0 && <p className="mt-3 text-[0.75rem] text-taupe">{skipped} producto{skipped === 1 ? "" : "s"} seleccionado{skipped === 1 ? "" : "s"} ya tiene{skipped === 1 ? "" : "n"} el precio sugerido (o no hay sugerencia) y no se toca{skipped === 1 ? "" : "n"}.</p>}
          </div>
          <footer className="flex items-center justify-end gap-2 border-t border-line px-6 py-3">
            <Btn variant="ghost" onClick={() => onOpenChange(false)}>{problems.length ? "Cerrar" : "Cancelar"}</Btn>
            {!problems.length && (
              <Btn onClick={apply} disabled={busy || changes.length === 0} loading={busy}>
                Aplicar {changes.length} cambio{changes.length === 1 ? "" : "s"}
              </Btn>
            )}
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ——— Importar costos desde CSV ——— */

type ImportLine = { slug: string; cost: number | null; name?: string; current?: number; error?: string };

/** "8.500", "$8500", "8500" → 8500. Devuelve NaN si no es un entero claro. */
export function parseCostCell(raw: string): number {
  const t = raw.trim().replace(/^\$/, "").replace(/\s/g, "");
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ""));
  if (/^\d+$/.test(t)) return Number(t);
  return Number.NaN;
}

export function ImportCostsDialog({
  open,
  onOpenChange,
  rows,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  rows: { slug: string; name: string; costPrice?: number }[];
  onDone: (applied: { slug: string; cost: number | null }[]) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [lines, setLines] = useState<ImportLine[] | null>(null);
  const [fileError, setFileError] = useState<string>();
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ applied: number; unchanged: number; failed: number } | null>(null);

  const reset = () => {
    setLines(null);
    setFileError(undefined);
    setFileName("");
    setResult(null);
  };

  const onFile = async (file: File) => {
    reset();
    setFileName(file.name);
    if (file.size > 1_000_000) return setFileError("El archivo es demasiado grande (máx. 1 MB).");
    const table = parseCsv(await file.text());
    if (table.length < 2) return setFileError("El archivo está vacío o no tiene filas de datos.");
    const idx = headerIndex(table[0]);
    const iSlug = idx.slug;
    const iCost = idx.costo ?? idx.cost ?? idx.costo_clp ?? idx.costo_sin_iva;
    if (iSlug === undefined || iCost === undefined) return setFileError("Faltan columnas. Usa «slug» y «costo» (puedes descargar el CSV de precios como plantilla).");
    if (table.length - 1 > 1000) return setFileError("Máximo 1.000 filas por importación.");
    const index = new Map(rows.map((r) => [r.slug, r]));
    const seen = new Set<string>();
    const parsed: ImportLine[] = table.slice(1).map((cells) => {
      const slug = (cells[iSlug] ?? "").trim();
      const raw = (cells[iCost] ?? "").trim();
      const found = index.get(slug);
      const n = parseCostCell(raw);
      let error: string | undefined;
      if (!slug) error = "Falta el slug";
      else if (!found) error = "Producto desconocido";
      else if (seen.has(slug)) error = "Fila repetida";
      else if (raw === "") error = "Falta el costo";
      else if (!Number.isInteger(n) || n < 0 || n > 100_000_000) error = "Costo inválido (usa pesos enteros, sin IVA)";
      seen.add(slug);
      return { slug, cost: Number.isFinite(n) ? (n > 0 ? n : null) : null, name: found?.name, current: found?.costPrice, error };
    });
    setLines(parsed);
  };

  const changes = (lines ?? []).filter((l) => !l.error && (l.current ?? null) !== l.cost);
  const errors = (lines ?? []).filter((l) => l.error);

  const apply = async () => {
    setBusy(true);
    const res = await importCostsAction(changes.map(({ slug, cost }) => ({ slug, cost })));
    setBusy(false);
    if (!res.ok) return setFileError(res.message);
    setResult({ applied: res.applied, unchanged: res.unchanged, failed: res.failed.length });
    const failedSlugs = new Set(res.failed.map((f) => f.slug));
    onDone(changes.filter((c) => !failedSlugs.has(c.slug)).map(({ slug, cost }) => ({ slug, cost })));
    toast.success(`${res.applied} costo${res.applied === 1 ? "" : "s"} importado${res.applied === 1 ? "" : "s"}`);
  };

  const template = () =>
    downloadCsv("costos-plantilla-carosaez.csv", [["slug", "nombre", "costo"], ...rows.map((r) => [r.slug, r.name, r.costPrice ?? ""])]);

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlay} />
        <Dialog.Content className={content}>
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
            <div>
              <Dialog.Title className="font-serif text-[1.375rem] text-ink">Importar costos desde CSV</Dialog.Title>
              <Dialog.Description className="mt-1 text-[0.8125rem] text-taupe">
                Columnas: slug y costo (CLP sin IVA, entero). Revisa la vista previa antes de aplicar; un costo 0 quita el costo.
              </Dialog.Description>
            </div>
            <Dialog.Close aria-label="Cerrar" className="grid size-8 place-items-center rounded-full hover:bg-sand"><X aria-hidden className="size-4" /></Dialog.Close>
          </header>
          <div data-lenis-prevent className="flex-1 overflow-y-auto px-6 py-5">
            <input ref={fileRef} type="file" accept=".csv,text/csv" aria-label="Archivo CSV de costos" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
            <div className="flex flex-wrap items-center gap-3">
              <Btn variant="outline" onClick={() => fileRef.current?.click()}><Upload aria-hidden /> Elegir archivo</Btn>
              <Btn variant="ghost" onClick={template}>Descargar plantilla</Btn>
              <span className="text-[0.8125rem] text-taupe">{fileName || "Ningún archivo seleccionado"}</span>
            </div>
            {fileError && <Notice tone="error" className="mt-4">{fileError}</Notice>}
            {result && (
              <Notice tone="success" className="mt-4" title="Importación lista">
                {result.applied} costos aplicados · {result.unchanged} sin cambios{result.failed ? ` · ${result.failed} con error` : ""}.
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
                      <tr><th className="px-3 py-2 font-medium">Producto</th><th className="px-3 py-2 text-right font-medium">Costo actual</th><th className="px-3 py-2 text-right font-medium">Nuevo</th><th className="px-3 py-2 font-medium">Nota</th></tr>
                    </thead>
                    <tbody>
                      {lines.slice(0, 300).map((l, i) => (
                        <tr key={i} className={cn("border-t border-line/70", l.error && "bg-(--adm-bad)/10")}>
                          <td className="px-3 py-1.5">{l.name ?? l.slug}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-taupe">{l.current ? formatPrice(l.current) : "—"}</td>
                          <td className={cn("px-3 py-1.5 text-right tabular-nums", !l.error && (l.current ?? null) !== l.cost && "font-medium text-ink")}>{l.error ? "—" : l.cost ? formatPrice(l.cost) : "Sin costo"}</td>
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
