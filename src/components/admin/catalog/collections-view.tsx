"use client";

import { ImagePlus, Pencil, RotateCcw, UploadCloud } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { resetCollectionAction, saveCollectionAction } from "@/app/admin/(panel)/colecciones/actions";
import { Drawer } from "@/components/admin/ui/drawer";
import { Badge } from "@/components/admin/ui/badge";
import { LibraryPicker } from "./gallery-uploader";
import { Btn, FormField, Notice, TextArea, TextInput } from "./kit";
import { MEDIA_ACCEPT } from "./media-rules";
import { uploadImage } from "./upload-client";

export type CollectionCard = {
  kind: "collection" | "category";
  slug: string;
  /** Valores vigentes (originales con ediciones aplicadas). */
  name: string;
  eyebrow?: string;
  tagline?: string;
  description: string;
  story?: string;
  /** Clave "media:<key>" si hay imagen propia. */
  imageKey: string;
  /** URL que se muestra (propia o la foto de marca). */
  imageUrl: string;
  edited: boolean;
  products: number;
  /** Originales (para los placeholders). */
  original: { name: string; eyebrow?: string; tagline?: string; description: string; story?: string };
};

export function CollectionsView({ items, mediaReady }: { items: CollectionCard[]; mediaReady: boolean }) {
  const [editing, setEditing] = useState<CollectionCard | null>(null);
  const cols = items.filter((i) => i.kind === "collection");
  const cats = items.filter((i) => i.kind === "category");
  return (
    <div className="space-y-8">
      <Notice tone="info" title="Qué puedes editar aquí">
        Nombre, textos e imagen de cada colección y categoría se actualizan en la tienda al guardar. La estructura (qué productos
        pertenecen a cada una) se define en cada producto.
      </Notice>
      <Section title="Colecciones" items={cols} onEdit={setEditing} />
      <Section title="Categorías" items={cats} onEdit={setEditing} />
      <Drawer open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing ? `Editar ${editing.name}` : ""} description="Los cambios se ven en la tienda al guardar." className="w-[min(96vw,34rem)]">
        {editing && <EditForm key={`${editing.kind}:${editing.slug}`} card={editing} mediaReady={mediaReady} onClose={() => setEditing(null)} />}
      </Drawer>
    </div>
  );
}

function Section({ title, items, onEdit }: { title: string; items: CollectionCard[]; onEdit: (c: CollectionCard) => void }) {
  return (
    <section aria-labelledby={`s-${title}`}>
      <h2 id={`s-${title}`} className="mb-3 font-serif text-[1.25rem] text-ink">{title}</h2>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((c) => (
          <li key={`${c.kind}:${c.slug}`} className="overflow-hidden rounded-[3px] border border-line bg-ivory">
            <div className="relative aspect-[16/9] bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.imageUrl} alt="" loading="lazy" className="size-full object-cover" />
              {c.edited && <span className="absolute top-2 left-2"><Badge tone="gold">Editada</Badge></span>}
            </div>
            <div className="p-4">
              <p className="eyebrow text-[0.5625rem] text-bronze">{c.eyebrow ?? `${c.products} productos`}</p>
              <h3 className="mt-1 font-serif text-[1.25rem] leading-tight text-ink">{c.name}</h3>
              <p className="mt-1.5 line-clamp-2 text-[0.8125rem] text-taupe">{c.tagline ?? c.description}</p>
              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="text-[0.75rem] text-taupe">{c.products} {c.products === 1 ? "producto" : "productos"} · /{c.slug}</span>
                <Btn variant="outline" size="sm" onClick={() => onEdit(c)}><Pencil aria-hidden /> Editar</Btn>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EditForm({ card, mediaReady, onClose }: { card: CollectionCard; mediaReady: boolean; onClose: () => void }) {
  const router = useRouter();
  const isCollection = card.kind === "collection";
  const [f, setF] = useState({
    name: card.name,
    eyebrow: card.eyebrow ?? "",
    tagline: card.tagline ?? "",
    description: card.description,
    story: card.story ?? "",
    image: card.imageKey,
  });
  const [preview, setPreview] = useState(card.imageUrl);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof f, v: string) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => { const { [k]: _d, ...rest } = e; return rest; }); };

  const save = async () => {
    setBusy(true);
    const payload = isCollection ? f : { name: f.name, description: f.description, image: f.image };
    const res = await saveCollectionAction(card.kind, card.slug, payload);
    setBusy(false);
    if (!res.ok) { setErrors(res.errors ?? {}); return void toast.error(res.message); }
    toast.success("Cambios guardados");
    router.refresh();
    onClose();
  };

  const reset = async () => {
    setBusy(true);
    const res = await resetCollectionAction(card.kind, card.slug);
    setBusy(false);
    if (!res.ok) return void toast.error(res.message);
    toast.success("Restablecido a los valores originales");
    router.refresh();
    onClose();
  };

  return (
    <form className="flex min-h-full flex-col" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="grid flex-1 content-start gap-4 px-5 py-5">
        <div>
          <p className="eyebrow mb-1.5 text-[0.625rem] text-taupe">Imagen</p>
          <div className="relative aspect-[16/9] overflow-hidden rounded-[2px] bg-sand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="" className="size-full object-cover" />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept={MEDIA_ACCEPT} className="sr-only" onChange={async (e) => {
              const file = e.target.files?.[0]; e.target.value = "";
              if (!file) return;
              setUploading(true);
              try { const m = await uploadImage(file); set("image", m.imageKey); setPreview(m.url); toast.success("Imagen subida"); } catch (er) { toast.error(er instanceof Error ? er.message : "No se pudo subir"); } finally { setUploading(false); }
            }} />
            <Btn variant="outline" size="sm" loading={uploading} disabled={!mediaReady} onClick={() => fileRef.current?.click()}><UploadCloud aria-hidden /> Subir imagen</Btn>
            <Btn variant="ghost" size="sm" disabled={!mediaReady} onClick={() => setPickerOpen(true)}><ImagePlus aria-hidden /> Biblioteca</Btn>
            {f.image && <Btn variant="ghost" size="sm" onClick={() => { set("image", ""); setPreview(card.imageUrl.startsWith("http") && card.imageKey ? card.imageUrl : card.imageUrl); }}>Quitar imagen propia</Btn>}
          </div>
          {errors.image && <p role="alert" className="mt-1.5 text-[0.75rem] text-(--adm-bad)">{errors.image}</p>}
          {!mediaReady && <p className="mt-1.5 text-[0.75rem] text-taupe">Subida de imágenes no disponible (falta MEDIA_BUCKET).</p>}
        </div>
        <FormField label="Nombre" htmlFor="c-name" required error={errors.name}>
          <TextInput id="c-name" value={f.name} maxLength={60} aria-invalid={!!errors.name} placeholder={card.original.name} onChange={(e) => set("name", e.target.value)} />
        </FormField>
        {isCollection && (
          <>
            <FormField label="Etiqueta superior" htmlFor="c-eyebrow" error={errors.eyebrow}>
              <TextInput id="c-eyebrow" value={f.eyebrow} maxLength={60} placeholder={card.original.eyebrow} onChange={(e) => set("eyebrow", e.target.value)} />
            </FormField>
            <FormField label="Frase corta" htmlFor="c-tagline" error={errors.tagline}>
              <TextInput id="c-tagline" value={f.tagline} maxLength={140} placeholder={card.original.tagline} onChange={(e) => set("tagline", e.target.value)} />
            </FormField>
          </>
        )}
        <FormField label="Descripción" htmlFor="c-desc" error={errors.description}>
          <TextArea id="c-desc" rows={4} value={f.description} maxLength={isCollection ? 600 : 300} onChange={(e) => set("description", e.target.value)} />
        </FormField>
        {isCollection && (
          <FormField label="Historia" htmlFor="c-story" error={errors.story} hint="El texto largo de la página de la colección.">
            <TextArea id="c-story" rows={5} value={f.story} maxLength={1200} onChange={(e) => set("story", e.target.value)} />
          </FormField>
        )}
      </div>
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-line bg-ivory px-5 py-3.5">
        <Btn variant="ghost" onClick={reset} disabled={busy || !card.edited}><RotateCcw aria-hidden /> Restablecer</Btn>
        <span className="flex gap-2"><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn type="submit" loading={busy}>Guardar</Btn></span>
      </div>
      <LibraryPicker open={pickerOpen} onOpenChange={setPickerOpen} taken={[]} room={1} onPick={(m) => { if (m[0]) { set("image", m[0].imageKey); setPreview(m[0].url); } }} />
    </form>
  );
}
