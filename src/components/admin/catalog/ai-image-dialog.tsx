"use client";

import { Check, ImageOff, RefreshCw, Sparkles, Trash2, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { COLLAR_LATIDO_LIBRE_SLUG, shotOptions } from "@/server/imagegen/shots";
import { Btn, FormField, Notice, SelectInput, Spinner, TextInput } from "./kit";
import type { GalleryItem } from "./product-form";

type Result = {
  key: string;
  imageKey: string;
  url: string;
  model: string;
  width: number;
  height: number;
  bytes: number;
  alt: string;
};

const CUSTOM = "__custom";
const MAX_REFS = 5;
const DEFAULT_REFS = 4;
const RATIOS = ["4:5", "1:1", "3:4", "16:9", "9:16"] as const;

const LOADING_MESSAGES = [
  "Preparando la toma con la dirección de arte de la marca…",
  "Estudiando las fotos de tu pieza…",
  "Acomodando el travertino y el lino…",
  "Ajustando la luz de ventana…",
  "Afinando los reflejos del metal…",
  "Comprobando que la pieza sea idéntica a la real…",
  "Casi lista, el modelo se toma su tiempo…",
];

const kb = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

/** Solo las fotos del propio producto que el servidor sabe leer (estáticas del repo o de la biblioteca). */
const usableRef = (key: string) => key.startsWith("static:") || key.startsWith("media:");

type Props = {
  slug: string;
  name: string;
  category: string;
  /** Fotos actuales de la galería (estado del formulario). */
  images: GalleryItem[];
  /** Cupo libre en la galería. */
  room: number;
  /** Producto aún sin guardar: la IA necesita la ficha guardada. */
  unsaved?: boolean;
  onAdd: (item: GalleryItem) => void;
};

export function AiImageButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={props.unsaved}
        title={props.unsaved ? "Guarda el producto primero para generar imágenes con IA" : undefined}
        className="inline-flex h-8 shrink-0 items-center justify-center gap-2 rounded-[2px] border border-gold-deep/50 bg-gold-light/30 px-3 font-sans text-[0.6875rem] font-medium tracking-[0.18em] whitespace-nowrap text-ink uppercase transition-colors duration-300 select-none hover:bg-gold hover:text-ink disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-3.5"
      >
        <Sparkles aria-hidden strokeWidth={1.3} /> Generar con IA
      </button>
      <AiImageDialog {...props} open={open} onOpenChange={setOpen} />
    </>
  );
}

function AiImageDialog({ slug, name, category, images, room, onAdd, open, onOpenChange }: Props & { open: boolean; onOpenChange: (v: boolean) => void }) {
  const uid = useId();
  const manual = slug === COLLAR_LATIDO_LIBRE_SLUG;
  const shots = useMemo(() => shotOptions(slug, category), [slug, category]);
  const refCandidates = useMemo(() => images.filter((i) => usableRef(i.key)), [images]);

  const [shotId, setShotId] = useState(shots[0]?.id ?? CUSTOM);
  const [extra, setExtra] = useState("");
  const [ratio, setRatio] = useState("");
  const [size, setSize] = useState<"1K" | "2K" | "4K">("2K");
  const [confirm4k, setConfirm4k] = useState(false);
  const [refs, setRefs] = useState<string[] | null>(null); // null = valores por defecto
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(0);
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<Result | null>(null);
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  // Si cambia la toma disponible (otra categoría), vuelve a una válida.
  const validShot = shotId === CUSTOM || shots.some((s) => s.id === shotId);
  const effectiveShot = validShot ? shotId : (shots[0]?.id ?? CUSTOM);
  const selectedRefs = (refs ?? refCandidates.slice(0, DEFAULT_REFS).map((i) => i.key)).filter((k) => refCandidates.some((i) => i.key === k));

  useEffect(() => {
    if (!busy) return;
    const id = window.setInterval(() => setMessage((m) => Math.min(m + 1, LOADING_MESSAGES.length - 1)), 5000);
    return () => window.clearInterval(id);
  }, [busy]);

  const needsCustom = effectiveShot === CUSTOM;
  const problem = needsCustom && !extra.trim()
    ? "Escribe la instrucción para la toma personalizada."
    : !manual && selectedRefs.length === 0
      ? "Elige al menos una foto del producto como referencia."
      : size === "4K" && !confirm4k
        ? "Confirma el tamaño 4K para continuar."
        : null;

  const generate = async () => {
    if (problem || busy) return;
    setBusy(true);
    setError(undefined);
    setMessage(0);
    try {
      const res = await fetch("/api/admin/imagenes/generar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productSlug: slug,
          ...(needsCustom ? {} : { shotId: effectiveShot }),
          ...(extra.trim() ? { customPrompt: extra.trim() } : {}),
          ...(ratio && !manual ? { aspectRatio: ratio } : {}),
          imageSize: size,
          ...(size === "4K" ? { confirm4k: true } : {}),
          referenceKeys: manual ? [] : selectedRefs.slice(0, MAX_REFS),
        }),
        signal: AbortSignal.timeout(200_000),
      });
      const json = (await res.json().catch(() => ({}))) as Partial<Result> & { error?: string };
      if (!res.ok || !json.key) {
        setError(json.error ?? "No pudimos generar la imagen. Inténtalo de nuevo.");
        return;
      }
      setResult(json as Result);
      if (!openRef.current) toast.success("Tu imagen con IA está lista. Ábrela desde «Generar con IA» o búscala en Medios.");
    } catch (e) {
      setError(
        e instanceof DOMException && e.name === "TimeoutError"
          ? "La generación tardó demasiado. Revisa Medios por si alcanzó a guardarse e inténtalo de nuevo."
          : "Se cortó la conexión con el servidor. Inténtalo de nuevo.",
      );
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    if (!result) return;
    onAdd({ key: result.imageKey, url: result.url, alt: result.alt });
    toast.success("Imagen agregada a la galería. Recuerda guardar el producto.");
    setResult(null);
    onOpenChange(false);
  };

  const toggleRef = (key: string) => {
    const on = selectedRefs.includes(key);
    if (on) setRefs(selectedRefs.filter((k) => k !== key));
    else if (selectedRefs.length < MAX_REFS) setRefs([...selectedRefs, key]);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="adm-overlay fixed inset-0 z-[80] bg-ink/45 backdrop-blur-[2px]" />
        <Dialog.Content className="adm-pop fixed top-1/2 left-1/2 z-[81] flex max-h-[92dvh] w-[min(96vw,56rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[3px] border border-line bg-cream shadow-2xl focus:outline-none">
          <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <Dialog.Title className="flex items-center gap-2 font-serif text-[1.25rem] text-ink">
                <Sparkles aria-hidden strokeWidth={1.2} className="size-4 text-bronze" /> Generar imagen con IA
              </Dialog.Title>
              <Dialog.Description className="truncate text-[0.75rem] text-taupe">
                {name || "Producto"} · con la misma dirección de arte de la marca
              </Dialog.Description>
            </div>
            <Dialog.Close aria-label="Cerrar" className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-sand">
              <X aria-hidden className="size-4" />
            </Dialog.Close>
          </header>

          <div data-lenis-prevent className="min-h-0 flex-1 overflow-y-auto p-5">
            {busy ? (
              <div className="grid min-h-72 place-items-center text-center" role="status" aria-live="polite">
                <div className="flex max-w-sm flex-col items-center gap-4">
                  <Spinner className="size-6 text-bronze" />
                  <p className="font-serif text-[1.125rem] text-ink">Generando tu imagen</p>
                  <p className="text-[0.8125rem] text-taupe">{LOADING_MESSAGES[message]}</p>
                  <p className="text-[0.6875rem] text-taupe/80">Suele demorar cerca de 30 segundos. Puedes cerrar esta ventana: la imagen quedará en Medios.</p>
                </div>
              </div>
            ) : result ? (
              <div className="grid gap-5 md:grid-cols-[1.4fr_1fr]">
                <div className="grid place-items-center overflow-hidden rounded-[3px] bg-sand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={result.url} alt={result.alt} width={result.width} height={result.height} className="max-h-[62dvh] w-full object-contain" />
                </div>
                <div className="flex flex-col gap-3">
                  <p className="eyebrow text-[0.625rem] text-taupe">Resultado</p>
                  <p className="text-[0.875rem] text-ink">Compárala con las fotos reales: la pieza debe verse idéntica a la tuya.</p>
                  <dl className="space-y-1 text-[0.75rem] text-taupe">
                    <div className="flex justify-between gap-3"><dt>Tamaño</dt><dd className="tabular-nums text-ink">{result.width}×{result.height} · {kb(result.bytes)}</dd></div>
                    <div className="flex justify-between gap-3"><dt>Modelo</dt><dd className="truncate text-ink">{result.model}</dd></div>
                  </dl>
                  <p className="text-[0.75rem] text-taupe">Ya está en la biblioteca de Medios. Agregarla a la galería no guarda el producto: hazlo con «Guardar».</p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-2">
                    <Btn onClick={add} disabled={room <= 0}><Check aria-hidden /> Agregar a la galería</Btn>
                    <Btn variant="outline" onClick={() => setResult(null)}><RefreshCw aria-hidden /> Generar otra</Btn>
                    <Btn variant="ghost" onClick={() => { setResult(null); toast("Descartada. Sigue disponible en Medios si la necesitas."); }}><Trash2 aria-hidden /> Descartar</Btn>
                  </div>
                  {room <= 0 && <p role="alert" className="text-[0.75rem] text-(--adm-bad)">La galería está llena: quita una imagen para agregar esta.</p>}
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <fieldset>
                  <legend className="eyebrow mb-2 text-[0.625rem] text-taupe">1 · Elige la toma</legend>
                  <div role="radiogroup" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {[...shots, { id: CUSTOM, title: "Personalizada", blurb: "Describe tú la escena en una línea.", aspectRatio: "4:5" as const }].map((s) => (
                      <label
                        key={s.id}
                        className={cn(
                          "relative flex cursor-pointer flex-col gap-1 rounded-[3px] border bg-ivory p-3 transition-colors hover:border-beige has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold-deep/60",
                          effectiveShot === s.id ? "border-gold-deep bg-gold-light/20" : "border-line",
                        )}
                      >
                        <input
                          type="radio"
                          name={`${uid}-shot`}
                          value={s.id}
                          checked={effectiveShot === s.id}
                          onChange={() => setShotId(s.id)}
                          className="sr-only"
                        />
                        <span className="flex items-start justify-between gap-2">
                          <span className="text-[0.8125rem] font-medium text-ink">{s.title}</span>
                          {s.id !== CUSTOM && <span className="rounded-full border border-line px-1.5 py-0.5 text-[0.625rem] text-taupe tabular-nums">{s.aspectRatio}</span>}
                        </span>
                        <span className="text-[0.6875rem] leading-snug text-taupe">{s.blurb}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="grid gap-4 sm:grid-cols-[1fr_10rem_11rem]">
                  <FormField
                    label={needsCustom ? "2 · Instrucción (obligatoria)" : "2 · Instrucción extra (opcional)"}
                    htmlFor={`${uid}-extra`}
                    hint="Una línea. Ajusta la escena, no la pieza. Ej.: «con luz de atardecer»."
                  >
                    <TextInput id={`${uid}-extra`} value={extra} maxLength={400} onChange={(e) => setExtra(e.target.value)} placeholder="Ej.: sobre una mesa de madera clara" />
                  </FormField>
                  {!manual && (
                    <FormField label="Proporción" htmlFor={`${uid}-ratio`}>
                      <SelectInput id={`${uid}-ratio`} value={ratio} onChange={(e) => setRatio(e.target.value)}>
                        <option value="">Según toma</option>
                        {RATIOS.map((r) => <option key={r} value={r}>{r}</option>)}
                      </SelectInput>
                    </FormField>
                  )}
                  <FormField label="Tamaño" htmlFor={`${uid}-size`}>
                    <SelectInput id={`${uid}-size`} value={size} onChange={(e) => { setSize(e.target.value as "1K" | "2K" | "4K"); setConfirm4k(false); }}>
                      <option value="1K">1K · económico</option>
                      <option value="2K">2K · estándar</option>
                      <option value="4K">4K · costo alto</option>
                    </SelectInput>
                  </FormField>
                </div>
                {size === "4K" && (
                  <label className="flex items-start gap-2 text-[0.75rem] text-ink">
                    <input type="checkbox" checked={confirm4k} onChange={(e) => setConfirm4k(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-gold-deep)]" />
                    Entiendo que 4K cuesta bastante más por imagen y quiero continuar.
                  </label>
                )}

                <fieldset>
                  <legend className="eyebrow mb-2 text-[0.625rem] text-taupe">
                    3 · Fotos de referencia {manual ? "" : `(${selectedRefs.length} de ${MAX_REFS})`}
                  </legend>
                  {manual ? (
                    <p className="text-[0.8125rem] text-taupe">Este producto usa sus fotos de referencia originales, ya curadas. No necesitas elegir.</p>
                  ) : refCandidates.length === 0 ? (
                    <div className="flex items-center gap-3 rounded-[3px] border border-dashed border-beige bg-ivory/60 p-4 text-[0.8125rem] text-taupe">
                      <ImageOff aria-hidden strokeWidth={1.2} className="size-5 shrink-0" />
                      Sube primero al menos una foto real del producto: la IA la usa para reproducir la pieza exacta.
                    </div>
                  ) : (
                    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
                      {refCandidates.map((img, i) => {
                        const on = selectedRefs.includes(img.key);
                        return (
                          <li key={img.key}>
                            <label className={cn("relative block cursor-pointer overflow-hidden rounded-[2px] border-2 bg-sand has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold-deep/60", on ? "border-gold-deep" : "border-transparent hover:border-beige")}>
                              <input type="checkbox" checked={on} onChange={() => toggleRef(img.key)} aria-label={`Usar la foto ${i + 1} como referencia`} className="sr-only" />
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={img.url} alt={img.alt || `Foto ${i + 1} del producto`} className={cn("aspect-square w-full object-cover transition", !on && "opacity-60")} />
                              {on && <span aria-hidden className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-gold-deep text-ivory"><Check className="size-3" strokeWidth={2} /></span>}
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </fieldset>

                <Notice tone="info" title="4 · Costo">
                  Cada imagen se cobra en tu cuenta de Google. Se generan de a una (máx. 12 por hora y 40 por día), y la imagen queda en Medios aunque no la uses.
                </Notice>
                {error && <Notice tone="error" title="No se pudo generar" onDismiss={() => setError(undefined)}>{error}</Notice>}
              </div>
            )}
          </div>

          {!busy && !result && (
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
              <span className={cn("text-[0.75rem]", problem ? "text-taupe" : "text-transparent")} aria-live="polite">{problem ?? "."}</span>
              <div className="flex gap-2">
                <Btn variant="ghost" size="sm" onClick={() => onOpenChange(false)}>Cancelar</Btn>
                <Btn size="sm" onClick={generate} disabled={!!problem}><Sparkles aria-hidden /> Generar</Btn>
              </div>
            </footer>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
