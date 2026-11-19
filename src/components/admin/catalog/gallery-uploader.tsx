"use client";

import { ArrowLeft, ArrowRight, ImagePlus, Images, Sparkles, Trash2, UploadCloud, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { listMediaAction } from "@/app/admin/(panel)/medios/actions";
import { cn } from "@/lib/utils";
import { AiImageButton } from "./ai-image-dialog";
import { Btn, EmptyBlock, Notice, Spinner, TextInput } from "./kit";
import { isAiMediaKey, MEDIA_ACCEPT } from "./media-rules";
import type { MediaView } from "./media-types";
import type { GalleryItem } from "./product-form";
import { uploadImage } from "./upload-client";

type Pending = { id: string; name: string; progress: number; error?: string };

export function GalleryUploader({
  items,
  onChange,
  error,
  max = 12,
  ai,
}: {
  items: GalleryItem[];
  onChange: (next: GalleryItem[]) => void;
  error?: string;
  max?: number;
  /** Datos del producto para «Generar con IA» (si falta, el botón no se muestra). */
  ai?: { slug: string; name: string; category: string; unsaved?: boolean };
}) {
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [over, setOver] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  // `items` cambia mientras suben varias imágenes: siempre se acumula sobre la versión más reciente.
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const append = useCallback(
    (added: GalleryItem[]) => {
      const next = [...itemsRef.current, ...added.filter((a) => !itemsRef.current.some((i) => i.key === a.key))].slice(0, max);
      itemsRef.current = next;
      onChange(next);
    },
    [onChange, max],
  );

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      const room = max - itemsRef.current.length;
      if (list.length > room) {
        setPending((p) => [...p, { id: crypto.randomUUID(), name: "Límite", progress: 0, error: `Puedes tener hasta ${max} imágenes.` }]);
      }
      await Promise.all(
        list.slice(0, Math.max(room, 0)).map(async (file) => {
          const id = crypto.randomUUID();
          setPending((p) => [...p, { id, name: file.name, progress: 0 }]);
          try {
            const media = await uploadImage(file, (progress) =>
              setPending((p) => p.map((x) => (x.id === id ? { ...x, progress } : x))),
            );
            append([{ key: media.imageKey, url: media.url, alt: media.alt ?? "" }]);
            setPending((p) => p.filter((x) => x.id !== id));
          } catch (e) {
            setPending((p) =>
              p.map((x) => (x.id === id ? { ...x, error: e instanceof Error ? e.message : "Falló la subida." } : x)),
            );
          }
        }),
      );
    },
    [append, max],
  );

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setOver(true);
          }
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          if (e.dataTransfer.files.length) {
            e.preventDefault();
            setOver(false);
            void handleFiles(e.dataTransfer.files);
          }
        }}
        className={cn(
          "rounded-[3px] border border-dashed p-4 transition-colors",
          over ? "border-gold-deep bg-gold-light/25" : "border-beige bg-cream/50",
          error && "border-(--adm-bad)",
        )}
      >
        {items.length === 0 && pending.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <UploadCloud aria-hidden strokeWidth={1.1} className="size-9 text-bronze" />
            <p className="text-[0.875rem] text-ink">Arrastra tus fotos aquí</p>
            <p className="text-[0.75rem] text-taupe">JPG, PNG, WebP o AVIF · hasta 8 MB cada una. La primera será la principal.</p>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="Galería del producto">
            {items.map((item, i) => (
              <li
                key={item.key}
                draggable
                onDragStart={(e) => {
                  setDragIndex(i);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", String(i));
                }}
                onDragOver={(e) => {
                  if (dragIndex !== null) {
                    e.preventDefault();
                    setDropIndex(i);
                  }
                }}
                onDrop={(e) => {
                  if (dragIndex !== null) {
                    e.preventDefault();
                    move(dragIndex, i);
                  }
                  setDragIndex(null);
                  setDropIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDropIndex(null);
                }}
                className={cn(
                  "group flex flex-col gap-2 rounded-[3px] border bg-ivory p-2 transition-[border-color,opacity]",
                  dropIndex === i && dragIndex !== i ? "border-gold-deep" : "border-line",
                  dragIndex === i && "opacity-40",
                )}
              >
                <div className="relative aspect-square cursor-grab overflow-hidden rounded-[2px] bg-sand active:cursor-grabbing">
                  {item.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.url} alt={item.alt || "Imagen del producto"} draggable={false} className="size-full object-cover" />
                  ) : (
                    <div className="grid size-full place-items-center text-[0.6875rem] text-taupe">Sin vista previa</div>
                  )}
                  {isAiMediaKey(item.key) && (
                    <span className="eyebrow absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-ivory/90 px-2 py-1 text-[0.5rem] text-bronze shadow-sm">
                      <Sparkles aria-hidden strokeWidth={1.4} className="size-2.5" /> Generada con IA
                    </span>
                  )}
                  {i === 0 && (
                    <span className="eyebrow absolute top-1.5 left-1.5 rounded-full bg-ink px-2 py-1 text-[0.5rem] text-cream">
                      Principal
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Quitar imagen ${i + 1}`}
                    onClick={() => onChange(items.filter((_, j) => j !== i))}
                    className="absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-full bg-ivory/90 text-ink opacity-100 shadow-sm transition hover:bg-ink hover:text-cream sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                  >
                    <Trash2 aria-hidden strokeWidth={1.4} className="size-3.5" />
                  </button>
                </div>
                <TextInput
                  aria-label={`Texto alternativo de la imagen ${i + 1}`}
                  placeholder="Texto alternativo"
                  value={item.alt}
                  maxLength={160}
                  onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))}
                  className="h-8 text-[0.75rem]"
                />
                <div className="flex items-center justify-between">
                  <span className="text-[0.6875rem] text-taupe tabular-nums">{i + 1} / {items.length}</span>
                  <span className="flex gap-1">
                    <button
                      type="button"
                      aria-label="Mover antes"
                      disabled={i === 0}
                      onClick={() => move(i, i - 1)}
                      className="grid size-7 place-items-center rounded-[2px] text-ink transition hover:bg-sand disabled:opacity-30"
                    >
                      <ArrowLeft aria-hidden className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Mover después"
                      disabled={i === items.length - 1}
                      onClick={() => move(i, i + 1)}
                      className="grid size-7 place-items-center rounded-[2px] text-ink transition hover:bg-sand disabled:opacity-30"
                    >
                      <ArrowRight aria-hidden className="size-3.5" />
                    </button>
                  </span>
                </div>
              </li>
            ))}
            {pending
              .filter((p) => !p.error)
              .map((p) => (
                <li key={p.id} className="flex flex-col gap-2 rounded-[3px] border border-line bg-ivory p-2" aria-busy>
                  <div className="grid aspect-square place-items-center rounded-[2px] bg-sand">
                    <div className="flex flex-col items-center gap-2 text-taupe">
                      <Spinner />
                      <span className="text-[0.6875rem] tabular-nums">{Math.round(p.progress * 100)}%</span>
                    </div>
                  </div>
                  <p className="truncate text-[0.6875rem] text-taupe">{p.name}</p>
                </li>
              ))}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            id={inputId}
            type="file"
            accept={MEDIA_ACCEPT}
            multiple
            className="sr-only"
            onChange={(e) => {
              if (e.target.files?.length) void handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <Btn variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={items.length >= max}>
            <ImagePlus aria-hidden /> Subir imágenes
          </Btn>
          <Btn variant="ghost" size="sm" onClick={() => setPickerOpen(true)} disabled={items.length >= max}>
            <Images aria-hidden /> Elegir de la biblioteca
          </Btn>
          {ai && (
            <AiImageButton
              slug={ai.slug}
              name={ai.name}
              category={ai.category}
              unsaved={ai.unsaved}
              images={items}
              room={max - items.length}
              onAdd={(item) => append([item])}
            />
          )}
          <span className="ml-auto text-[0.6875rem] text-taupe">
            {items.length} de {max}
          </span>
        </div>
      </div>

      {pending.some((p) => p.error) && (
        <div className="mt-3 space-y-2">
          {pending
            .filter((p) => p.error)
            .map((p) => (
              <Notice key={p.id} tone="error" title={p.name} onDismiss={() => setPending((l) => l.filter((x) => x.id !== p.id))}>
                {p.error}
              </Notice>
            ))}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[0.75rem] text-(--adm-bad)">
          {error}
        </p>
      )}

      <LibraryPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        taken={items.map((i) => i.key)}
        room={max - items.length}
        onPick={(picked) => append(picked.map((m) => ({ key: m.imageKey, url: m.url, alt: m.alt ?? "" })))}
      />
    </div>
  );
}

type PickerProps = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onPick: (items: MediaView[]) => void;
  taken: string[];
  room: number;
};

/** Se monta solo mientras está abierto: cada apertura empieza con estado limpio y carga la biblioteca. */
export function LibraryPicker(props: PickerProps) {
  return props.open ? <LibraryPickerInner {...props} /> : null;
}

function LibraryPickerInner({ open, onOpenChange, onPick, taken, room }: PickerProps) {
  const [items, setItems] = useState<MediaView[] | null>(null);
  const [error, setError] = useState<string>();
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    listMediaAction()
      .then((r) => alive && (r.ok ? setItems(r.items) : setError(r.message)))
      .catch(() => alive && setError("No pudimos cargar la biblioteca."));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-ink/45 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-[81] flex max-h-[85dvh] w-[min(94vw,52rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[3px] border border-line bg-cream shadow-2xl">
          <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              <Dialog.Title className="font-serif text-[1.25rem] text-ink">Biblioteca de imágenes</Dialog.Title>
              <Dialog.Description className="text-[0.75rem] text-taupe">Elige fotos ya subidas para esta joya.</Dialog.Description>
            </div>
            <Dialog.Close aria-label="Cerrar" className="grid size-8 place-items-center rounded-full hover:bg-sand">
              <X aria-hidden className="size-4" />
            </Dialog.Close>
          </header>
          <div data-lenis-prevent className="min-h-48 flex-1 overflow-y-auto p-5">
            {error ? (
              <Notice tone="error">{error}</Notice>
            ) : !items ? (
              <div className="grid h-40 place-items-center text-taupe"><Spinner className="size-5" /></div>
            ) : items.length === 0 ? (
              <EmptyBlock title="Aún no hay imágenes subidas">Sube la primera desde el editor o desde Medios.</EmptyBlock>
            ) : (
              <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
                {items.map((m) => {
                  const already = taken.includes(m.imageKey);
                  const on = selected.includes(m.imageKey);
                  return (
                    <li key={m.key}>
                      <button
                        type="button"
                        disabled={already}
                        aria-pressed={on}
                        onClick={() => setSelected((s) => (on ? s.filter((k) => k !== m.imageKey) : s.length < room ? [...s, m.imageKey] : s))}
                        className={cn(
                          "relative block aspect-square w-full overflow-hidden rounded-[2px] border-2 bg-sand transition",
                          on ? "border-gold-deep" : "border-transparent hover:border-beige",
                          already && "opacity-40",
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={m.url} alt={m.alt || m.filename} className="size-full object-cover" loading="lazy" />
                        {already && <span className="eyebrow absolute inset-x-0 bottom-0 bg-ink/70 py-1 text-[0.5rem] text-cream">En uso</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <footer className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
            <span className="text-[0.75rem] text-taupe">{selected.length} seleccionada(s)</span>
            <div className="flex gap-2">
              <Btn variant="ghost" size="sm" onClick={() => onOpenChange(false)}>Cancelar</Btn>
              <Btn
                size="sm"
                disabled={selected.length === 0}
                onClick={() => {
                  onPick((items ?? []).filter((m) => selected.includes(m.imageKey)));
                  onOpenChange(false);
                }}
              >
                Agregar
              </Btn>
            </div>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
