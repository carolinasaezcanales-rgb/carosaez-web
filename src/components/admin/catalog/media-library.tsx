"use client";

import { Check, Copy, ImagePlus, Search, Sparkles, Trash2, UploadCloud, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { deleteMediaAction, updateMediaAltAction } from "@/app/admin/(panel)/medios/actions";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import { formatDate } from "@/components/admin/ui/format";
import { cn, normalize } from "@/lib/utils";
import { Btn, EmptyBlock, FormField, Notice, Pill, Spinner, TextInput } from "./kit";
import { isAiMediaKey, MEDIA_ACCEPT, MEDIA_MAX_BYTES } from "./media-rules";
import type { MediaView } from "./media-types";
import { uploadImage } from "./upload-client";

const kb = (n?: number) => (n ? (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`) : "—");

export function MediaLibrary({ initial, configured }: { initial: MediaView[]; configured: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"" | "unused" | "used">("");
  const [uploads, setUploads] = useState<{ id: string; name: string; progress: number; error?: string }[]>([]);
  const [over, setOver] = useState(false);
  const [selected, setSelected] = useState<MediaView | null>(null);
  const [toDelete, setToDelete] = useState<MediaView | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const visible = items.filter((m) => {
    if (q && !normalize(`${m.filename ?? ""} ${m.alt ?? ""} ${m.key}`).includes(normalize(q))) return false;
    if (only === "unused" && m.usedBy.length > 0) return false;
    if (only === "used" && m.usedBy.length === 0) return false;
    return true;
  });

  const handle = async (files: FileList | File[]) => {
    await Promise.all(
      Array.from(files).map(async (file) => {
        const id = crypto.randomUUID();
        setUploads((u) => [...u, { id, name: file.name, progress: 0 }]);
        try {
          const media = await uploadImage(file, (progress) => setUploads((u) => u.map((x) => (x.id === id ? { ...x, progress } : x))));
          setItems((l) => [media, ...l]);
          setUploads((u) => u.filter((x) => x.id !== id));
          toast.success(`Subida: ${file.name}`);
        } catch (e) {
          setUploads((u) => u.map((x) => (x.id === id ? { ...x, error: e instanceof Error ? e.message : "Falló la subida" } : x)));
        }
      }),
    );
    router.refresh();
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("URL copiada");
    } catch {
      toast.error("No pudimos copiar. Selecciónala manualmente.");
    }
  };

  return (
    <div className="space-y-4">
      {!configured && (
        <Notice tone="warn" title="Almacenamiento no configurado">
          Falta la variable <code>MEDIA_BUCKET</code>: aún no se pueden subir imágenes. Las fotos de marca del catálogo siguen funcionando.
        </Notice>
      )}

      <div
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setOver(true);
          }
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (configured && e.dataTransfer.files.length) void handle(e.dataTransfer.files);
        }}
        className={cn("flex flex-wrap items-center gap-4 rounded-[3px] border border-dashed p-5 transition-colors", over ? "border-gold-deep bg-gold-light/25" : "border-beige bg-ivory/60")}
      >
        <UploadCloud aria-hidden strokeWidth={1.1} className="size-8 text-bronze" />
        <div className="min-w-0 flex-1">
          <p className="text-[0.875rem] text-ink">Arrastra imágenes aquí o súbelas desde tu equipo</p>
          <p className="text-[0.75rem] text-taupe">JPG, PNG, WebP o AVIF · hasta {MEDIA_MAX_BYTES / 1024 / 1024} MB cada una</p>
        </div>
        <input ref={fileRef} type="file" accept={MEDIA_ACCEPT} multiple className="sr-only" onChange={(e) => { if (e.target.files?.length) void handle(e.target.files); e.target.value = ""; }} />
        <Btn onClick={() => fileRef.current?.click()} disabled={!configured}><ImagePlus aria-hidden /> Subir imágenes</Btn>
      </div>

      {uploads.length > 0 && (
        <ul className="space-y-2">
          {uploads.map((u) => (
            <li key={u.id}>
              {u.error ? (
                <Notice tone="error" title={u.name} onDismiss={() => setUploads((l) => l.filter((x) => x.id !== u.id))}>{u.error}</Notice>
              ) : (
                <div className="flex items-center gap-3 rounded-[3px] border border-line bg-ivory px-4 py-2.5 text-[0.8125rem]">
                  <Spinner className="text-taupe" />
                  <span className="min-w-0 flex-1 truncate">{u.name}</span>
                  <span className="text-taupe tabular-nums">{Math.round(u.progress * 100)}%</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-[3px] border border-line bg-ivory/70 p-3">
        <div className="relative min-w-56 flex-1">
          <Search aria-hidden strokeWidth={1.4} className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-taupe" />
          <TextInput type="search" aria-label="Buscar imágenes" placeholder="Buscar por nombre o texto alternativo" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        {([["", "Todas"], ["used", "En uso"], ["unused", "Sin usar"]] as const).map(([v, label]) => (
          <button key={v} type="button" aria-pressed={only === v} onClick={() => setOnly(v)} className={cn("eyebrow rounded-full border px-3.5 py-2 text-[0.5625rem] transition-colors", only === v ? "border-ink bg-ink text-cream" : "border-line text-taupe hover:border-ink hover:text-ink")}>
            {label}
          </button>
        ))}
        <span className="ml-auto text-[0.75rem] text-taupe" role="status">{visible.length} de {items.length}</span>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-[3px] border border-line bg-ivory">
          <EmptyBlock icon={<ImagePlus aria-hidden strokeWidth={1.2} className="size-5" />} title={items.length === 0 ? "Aún no hay imágenes subidas" : "Sin resultados"}>
            {items.length === 0 ? "Las fotos que subas aquí quedan disponibles para productos, colecciones y campañas." : "Prueba con otra búsqueda o filtro."}
          </EmptyBlock>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
          {visible.map((m) => (
            <li key={m.key} className="group overflow-hidden rounded-[3px] border border-line bg-ivory">
              <button type="button" onClick={() => setSelected(m)} aria-label={`Ver detalles de ${m.filename ?? m.key}`} className="relative block aspect-square w-full bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={m.url} alt={m.alt || m.filename || "Imagen"} loading="lazy" className="size-full object-cover transition-transform duration-500 ease-luxe group-hover:scale-[1.03]" />
                {isAiMediaKey(m.key) && <span title="Generada con IA" className="eyebrow absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-ink/85 px-2 py-1 text-[0.5rem] text-cream"><Sparkles aria-hidden strokeWidth={1.4} className="size-2.5" /> IA</span>}
                {m.usedBy.length > 0 && <span className="absolute top-2 left-2 rounded-[2px] bg-ivory/95 p-0.5 shadow-sm"><Pill tone="green">En uso · {m.usedBy.length}</Pill></span>}
              </button>
              <div className="flex items-center gap-1 p-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.75rem] text-ink" title={m.filename}>{m.filename ?? m.key.split("/").pop()}</p>
                  <p className="text-[0.6875rem] text-taupe">{kb(m.size)}{m.width ? ` · ${m.width}×${m.height}` : ""}</p>
                </div>
                <button type="button" aria-label="Copiar URL" onClick={() => copy(m.url)} className="grid size-8 place-items-center rounded-[2px] text-taupe hover:bg-sand hover:text-ink"><Copy aria-hidden className="size-4" /></button>
                <button type="button" aria-label="Borrar imagen" onClick={() => (m.usedBy.length ? toast.error(`No se puede borrar: se usa en ${m.usedBy.map((u) => u.label).slice(0, 2).join(", ")}.`) : setToDelete(m))} className="grid size-8 place-items-center rounded-[2px] text-taupe hover:bg-sand hover:text-(--adm-bad)"><Trash2 aria-hidden className="size-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Detail
        media={selected}
        onClose={() => setSelected(null)}
        onCopy={copy}
        onAlt={(m, alt) => setItems((l) => l.map((x) => (x.key === m.key ? { ...x, alt } : x)))}
        onDelete={(m) => { setSelected(null); setToDelete(m); }}
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="¿Borrar esta imagen?"
        description={
          toDelete && toDelete.usedBy.length > 0 ? (
            <>Se usa en: <strong className="text-ink">{toDelete.usedBy.map((u) => u.label).join(", ")}</strong>. Quítala de ahí primero.</>
          ) : (
            "Se elimina de la biblioteca y del almacenamiento. Esta acción no se puede deshacer."
          )
        }
        confirmLabel="Borrar"
        destructive
        onConfirm={async () => {
          if (!toDelete) return;
          const r = await deleteMediaAction(toDelete.key);
          if (!r.ok) { toast.error(r.message); return false; }
          setItems((l) => l.filter((x) => x.key !== toDelete.key));
          toast.success("Imagen borrada");
          router.refresh();
        }}
      />
    </div>
  );
}

function Detail({ media, onClose, onCopy, onAlt, onDelete }: { media: MediaView | null; onClose: () => void; onCopy: (u: string) => void; onAlt: (m: MediaView, alt: string) => void; onDelete: (m: MediaView) => void }) {
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastKey, setLastKey] = useState<string>();
  if (media && media.key !== lastKey) {
    setLastKey(media.key);
    setAlt(media.alt ?? "");
  }
  return (
    <Dialog.Root open={media !== null} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="adm-overlay fixed inset-0 z-[80] bg-ink/45 backdrop-blur-[2px]" />
        <Dialog.Content className="adm-pop fixed top-1/2 left-1/2 z-[81] grid max-h-[90dvh] w-[min(95vw,52rem)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[3px] border border-line bg-ivory shadow-2xl md:grid-cols-[1.2fr_1fr]">
          {media && (
            <>
              <div className="grid min-h-60 place-items-center bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={media.url} alt={media.alt || media.filename || ""} className="max-h-[70dvh] w-full object-contain" />
              </div>
              <div data-lenis-prevent className="flex flex-col gap-4 overflow-y-auto p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Dialog.Title className="truncate font-serif text-[1.25rem] text-ink">{media.filename ?? "Imagen"}</Dialog.Title>
                    {isAiMediaKey(media.key) && <span className="eyebrow mt-1 inline-flex items-center gap-1 rounded-full bg-ink px-2 py-1 text-[0.5rem] text-cream"><Sparkles aria-hidden strokeWidth={1.4} className="size-2.5" /> Generada con IA</span>}
                    <Dialog.Description className="text-[0.75rem] text-taupe">{kb(media.size)}{media.width ? ` · ${media.width}×${media.height}` : ""} · {formatDate(media.uploadedAt, "dateTime")}</Dialog.Description>
                  </div>
                  <Dialog.Close aria-label="Cerrar" className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-sand"><X aria-hidden className="size-4" /></Dialog.Close>
                </div>
                <FormField label="URL pública" htmlFor="m-url">
                  <div className="flex gap-2">
                    <TextInput id="m-url" readOnly value={media.url} onFocus={(e) => e.currentTarget.select()} className="font-mono text-[0.6875rem]" />
                    <Btn variant="outline" onClick={() => onCopy(media.url)} aria-label="Copiar URL"><Copy aria-hidden /></Btn>
                  </div>
                </FormField>
                <FormField label="Texto alternativo" htmlFor="m-alt" hint="Describe la imagen para lectores de pantalla y buscadores.">
                  <div className="flex gap-2">
                    <TextInput id="m-alt" value={alt} maxLength={160} onChange={(e) => setAlt(e.target.value)} />
                    <Btn variant="outline" loading={busy} disabled={alt === (media.alt ?? "")} onClick={async () => { setBusy(true); const r = await updateMediaAltAction(media.key, alt); setBusy(false); if (r.ok) { onAlt(media, alt); toast.success("Texto guardado"); } else toast.error(r.message); }} aria-label="Guardar texto"><Check aria-hidden /></Btn>
                  </div>
                </FormField>
                <div>
                  <p className="eyebrow mb-2 text-[0.625rem] text-taupe">Dónde se usa</p>
                  {media.usedBy.length === 0 ? <p className="text-[0.8125rem] text-taupe">En ningún lugar todavía.</p> : (
                    <ul className="space-y-1 text-[0.8125rem]">
                      {media.usedBy.map((u) => (
                        <li key={`${u.type}:${u.id}`}><a href={u.type === "product" ? `/admin/productos/${u.id}` : "/admin/colecciones"} className="text-bronze underline-offset-2 hover:underline">{u.label}</a></li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="mt-auto pt-2"><Btn variant="danger" onClick={() => onDelete(media)}><Trash2 aria-hidden /> Borrar imagen</Btn></div>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
