"use client";

import { Archive, ArchiveRestore, Copy, ExternalLink, Eye, EyeOff, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  archiveProductAction,
  duplicateProductAction,
  saveProductAction,
} from "@/app/admin/(panel)/productos/actions";
import { formatPrice, installment } from "@/lib/format";
import { isInternalEan, isValidEan13 } from "@/lib/identifiers";
import { cn } from "@/lib/utils";
import { PriceSuggestionCard } from "@/components/admin/pricing/price-card";
import type { Comparable, PricingParams } from "@/lib/pricing";
import { EanBarcode } from "./ean-barcode";
import { GalleryUploader } from "./gallery-uploader";
import { Btn, ConfirmDialog, FormField, Notice, PageTitle, Panel, Pill, SelectInput, TextArea, TextInput, Toggle } from "./kit";
import { inputFromForm, type ProductFormState } from "./product-form";
import { ProductPreview } from "./product-preview";
import {
  BADGE_OPTIONS,
  flattenIssues,
  productInputSchema,
  slugify,
  STATUS_OPTIONS,
  type ProductChoices,
} from "./product-schema";

export type Choice = { value: string; label: string };
export type ProductChoiceLabels = {
  collections: Record<string, string>;
  materialsShort: Record<string, string>;
};

type Props = {
  mode: "create" | "update";
  initial: ProductFormState;
  categories: Choice[];
  collections: Choice[];
  materials: (Choice & { short: string })[];
  commerce: { freeShippingThreshold: number; installments: number; returnDays: number };
  lowStockThreshold: number;
  /** Política de precios y productos comparables para el precio sugerido. */
  pricing: { params: PricingParams; comparables: Comparable[] };
  meta?: { id: string; updatedAt: string };
};

const OPTION_PRESETS: { label: string; name: string; values: string[] }[] = [
  { label: "Tallas de anillo", name: "Talla", values: ["6", "7", "8", "9"] },
  { label: "Largos de collar", name: "Largo", values: ["40 cm", "45 cm", "50 cm"] },
  { label: "Largos de pulsera", name: "Largo", values: ["16 cm", "18 cm"] },
  { label: "Tamaños de argolla", name: "Tamaño", values: ["12 mm", "18 mm"] },
];

const num = (v: string) => (v.trim() === "" ? Number.NaN : Number(v.replace(",", ".")));

export function ProductEditor({ mode, initial, categories, collections, materials, commerce, lowStockThreshold, pricing, meta }: Props) {
  const router = useRouter();
  const [form, setForm] = useState<ProductFormState>(initial);
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string>();
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [slugTouched, setSlugTouched] = useState(mode === "update");
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<"duplicate" | "archive" | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [optionDraft, setOptionDraft] = useState("");
  const topRef = useRef<HTMLDivElement>(null);
  const [baseStock, setBaseStock] = useState(() => inputFromForm(initial).stock);

  const choices: ProductChoices = useMemo(
    () => ({
      categories: categories.map((c) => c.value),
      collections: collections.map((c) => c.value),
      materials: materials.map((m) => m.value),
    }),
    [categories, collections, materials],
  );
  const labels: ProductChoiceLabels = useMemo(
    () => ({
      collections: Object.fromEntries(collections.map((c) => [c.value, c.label])),
      materialsShort: Object.fromEntries(materials.map((m) => [m.value, m.short])),
    }),
    [collections, materials],
  );

  const dirty = JSON.stringify(form) !== baseline;
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const set = <K extends keyof ProductFormState>(key: K, value: ProductFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => {
      if (!(key in e)) return e;
      const { [key as string]: _drop, ...rest } = e;
      return rest;
    });
  };
  const err = (path: string) => errors[path];

  const price = num(form.price);
  const compare = num(form.compareAtPrice);
  const discountPct = Number.isFinite(price) && Number.isFinite(compare) && compare > price ? Math.round((1 - price / compare) * 100) : 0;

  // Opciones y stock ———————————————————————————
  const addOptionValue = (raw: string) => {
    const values = raw
      .split(/[,\n]/)
      .map((v) => v.trim())
      .filter((v) => v && !form.optionValues.some((x) => x.toLowerCase() === v.toLowerCase()));
    if (!values.length) return;
    setForm((f) => ({
      ...f,
      optionValues: [...f.optionValues, ...values],
      stock: { ...f.stock, ...Object.fromEntries(values.map((v) => [v, "0"])) },
    }));
    setOptionDraft("");
  };
  const removeOptionValue = (value: string) =>
    setForm((f) => {
      const { [value]: _drop, ...stock } = f.stock;
      return { ...f, optionValues: f.optionValues.filter((v) => v !== value), stock };
    });
  const toggleOption = (on: boolean) =>
    setForm((f) => {
      if (on) {
        const total = Number(f.stock._ ?? 0) || 0;
        return { ...f, hasOption: true, stock: { ...f.stock, ...Object.fromEntries(f.optionValues.map((v) => [v, f.stock[v] ?? String(total)])) } };
      }
      const total = f.optionValues.reduce((a, v) => a + (Number(f.stock[v]) || 0), 0);
      return { ...f, hasOption: false, stock: { _: String(total) } };
    });

  const totalStock = form.hasOption
    ? form.optionValues.reduce((a, v) => a + (Number(form.stock[v]) || 0), 0)
    : Number(form.stock._) || 0;

  // Guardar ————————————————————————————————————
  const onSave = () => {
    setBanner(undefined);
    const parsed = productInputSchema(choices).safeParse(inputFromForm(form));
    if (!parsed.success) {
      const flat = flattenIssues(parsed.error);
      setErrors(flat);
      setBanner(`Revisa ${Object.keys(flat).length === 1 ? "el campo marcado" : `los ${Object.keys(flat).length} campos marcados`} antes de guardar.`);
      setTab("edit");
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    startTransition(async () => {
      const res = await saveProductAction(inputFromForm(form), mode, baseStock);
      if (!res.ok) {
        setErrors(res.errors ?? {});
        setBanner(res.message);
        topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      setErrors({});
      setBaseline(JSON.stringify(form));
      setBaseStock(parsed.data.stock);
      toast.success(mode === "create" ? "Producto creado" : "Cambios guardados");
      if (mode === "create") router.replace(`/admin/productos/${res.slug}`);
      else router.refresh();
    });
  };

  const onDuplicate = async () => {
    setBusy("duplicate");
    const res = await duplicateProductAction(form.slug);
    setBusy(null);
    if (res.ok) {
      toast.success("Copia creada como borrador");
      router.push(`/admin/productos/${res.slug}`);
    } else toast.error(res.message);
  };

  const onArchive = async () => {
    const archive = form.status !== "archived";
    setBusy("archive");
    const res = await archiveProductAction(form.slug, archive);
    setBusy(null);
    setConfirmArchive(false);
    if (res.ok) {
      toast.success(archive ? "Producto archivado" : "Producto restaurado como borrador");
      setForm((f) => ({ ...f, status: archive ? "archived" : "draft" }));
      setBaseline(JSON.stringify({ ...form, status: archive ? "archived" : "draft" }));
      router.refresh();
    } else toast.error(res.message);
  };

  const isArchived = form.status === "archived";

  return (
    <div ref={topRef} className="scroll-mt-24">
      <PageTitle
        eyebrow={mode === "create" ? "Nueva joya" : "Editar joya"}
        title={form.name.trim() || (mode === "create" ? "Producto nuevo" : initial.name)}
        description={
          mode === "update" && meta ? (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-mono text-[0.75rem]">/joyas/{form.slug}</span>
              <Pill tone={form.status === "active" ? "green" : form.status === "draft" ? "amber" : "neutral"}>
                {STATUS_OPTIONS.find((s) => s.value === form.status)?.label}
              </Pill>
              {dirty && <Pill tone="gold">Cambios sin guardar</Pill>}
            </span>
          ) : (
            "Completa la ficha. Puedes guardarla como borrador y publicarla cuando esté lista."
          )
        }
        actions={
          <>
            {mode === "update" && form.status === "active" && (
              <Link href={`/joyas/${form.slug}`} target="_blank" className="inline-flex h-10 items-center gap-2 px-3 text-[0.6875rem] font-medium tracking-[0.18em] text-bronze uppercase hover:text-ink">
                <ExternalLink aria-hidden className="size-3.5" /> Ver en tienda
              </Link>
            )}
            {mode === "update" && (
              <>
                <Btn variant="outline" onClick={onDuplicate} loading={busy === "duplicate"} disabled={dirty || pending}>
                  <Copy aria-hidden /> Duplicar
                </Btn>
                <Btn variant="outline" onClick={() => (isArchived ? onArchive() : setConfirmArchive(true))} loading={busy === "archive"} disabled={pending}>
                  {isArchived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />} {isArchived ? "Restaurar" : "Archivar"}
                </Btn>
              </>
            )}
            <Btn onClick={onSave} loading={pending} disabled={(!dirty && mode === "update") || busy !== null}>
              <Save aria-hidden /> {mode === "create" ? "Crear producto" : "Guardar"}
            </Btn>
          </>
        }
      />

      {banner && <Notice tone="error" className="mb-5" onDismiss={() => setBanner(undefined)}>{banner}</Notice>}
      {mode === "update" && dirty && busy === null && (
        <p className="sr-only" role="status">Tienes cambios sin guardar</p>
      )}

      <div role="tablist" aria-label="Modo del editor" className="mb-5 flex gap-1 border-b border-line">
        {([
          ["edit", "Editar", Pencil],
          ["preview", "Vista previa", Eye],
        ] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "eyebrow -mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-[0.625rem] transition-colors",
              tab === id ? "border-ink text-ink" : "border-transparent text-taupe hover:text-ink",
            )}
          >
            <Icon aria-hidden className="size-3.5" /> {label}
          </button>
        ))}
      </div>

      {tab === "preview" ? (
        <ProductPreview
          form={form}
          labels={labels}
          freeShippingThreshold={commerce.freeShippingThreshold}
          installments={commerce.installments}
          returnDays={commerce.returnDays}
        />
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="space-y-5">
            <Panel title="Información">
              <div className="grid gap-4">
                <FormField label="Nombre" htmlFor="p-name" required error={err("name")}>
                  <TextInput
                    id="p-name"
                    value={form.name}
                    aria-invalid={!!err("name")}
                    maxLength={120}
                    onChange={(e) => {
                      const name = e.target.value;
                      setForm((f) => ({ ...f, name, slug: slugTouched ? f.slug : slugify(name) }));
                      setErrors(({ name: _n, slug: _s, ...rest }) => rest);
                    }}
                    placeholder="Collar Estrella del Norte"
                  />
                </FormField>
                <FormField
                  label="Slug (dirección web)"
                  htmlFor="p-slug"
                  required
                  error={err("slug")}
                  hint={mode === "update" ? "No se puede cambiar: es la dirección pública de la ficha." : `carosaez.cl/joyas/${form.slug || "…"}`}
                >
                  <TextInput
                    id="p-slug"
                    value={form.slug}
                    readOnly={mode === "update"}
                    disabled={mode === "update"}
                    aria-invalid={!!err("slug")}
                    onChange={(e) => {
                      setSlugTouched(true);
                      set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"));
                    }}
                    className="font-mono"
                    maxLength={80}
                  />
                </FormField>
                <FormField label="Frase corta" htmlFor="p-tagline" error={err("tagline")} hint="Aparece en cursiva bajo el precio.">
                  <TextInput id="p-tagline" value={form.tagline} aria-invalid={!!err("tagline")} maxLength={140} onChange={(e) => set("tagline", e.target.value)} />
                </FormField>
                <FormField
                  label="Descripción"
                  htmlFor="p-desc"
                  error={err("description")}
                  aside={<span className="text-[0.6875rem] text-taupe tabular-nums">{form.description.length}/3000</span>}
                >
                  <TextArea id="p-desc" rows={5} value={form.description} aria-invalid={!!err("description")} maxLength={3000} onChange={(e) => set("description", e.target.value)} />
                </FormField>
              </div>
            </Panel>

            <Panel title="Imágenes" description="Arrastra para reordenar. La primera es la principal y la que se ve en las tarjetas.">
              <GalleryUploader
                items={form.images}
                onChange={(images) => set("images", images)}
                error={err("images")}
                ai={{ slug: form.slug, name: form.name, category: form.category, unsaved: mode === "create" }}
              />
              {Object.keys(errors).filter((k) => k.startsWith("images.")).map((k) => (
                <p key={k} role="alert" className="mt-2 text-[0.75rem] text-(--adm-bad)">{errors[k]}</p>
              ))}
            </Panel>

            <Panel title="Precio">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Precio de venta (CLP)" htmlFor="p-price" required error={err("price")}
                  hint={Number.isFinite(price) && price > 0 ? `o 3 cuotas de ${formatPrice(installment(price, commerce.installments))}` : undefined}>
                  <TextInput id="p-price" inputMode="numeric" value={form.price} aria-invalid={!!err("price")} onChange={(e) => set("price", e.target.value.replace(/[^\d]/g, ""))} placeholder="24990" />
                </FormField>
                <FormField label="Precio comparativo (opcional)" htmlFor="p-compare" error={err("compareAtPrice")}
                  hint={discountPct > 0 ? `Se mostrará tachado: ${discountPct}% menos.` : "Precio antes de la oferta; debe ser mayor al de venta."}>
                  <TextInput id="p-compare" inputMode="numeric" value={form.compareAtPrice} aria-invalid={!!err("compareAtPrice")} onChange={(e) => set("compareAtPrice", e.target.value.replace(/[^\d]/g, ""))} />
                </FormField>
              </div>
            </Panel>

            <PriceSuggestionCard
              params={pricing.params}
              comparables={pricing.comparables}
              value={{ slug: form.slug, category: form.category, material: form.material, weightGrams: form.weightGrams, price: form.price, costPrice: form.costPrice }}
              error={err("costPrice")}
              onCostChange={(v) => set("costPrice", v)}
              onApply={(p) => set("price", String(p))}
            />

            <Panel
              title="Opciones y stock"
              description={`Stock total: ${totalStock} ${totalStock === 1 ? "unidad" : "unidades"}${totalStock <= lowStockThreshold ? " · stock bajo" : ""}`}
              actions={
                <label className="flex items-center gap-2.5 text-[0.75rem] text-ink">
                  <Toggle checked={form.hasOption} onCheckedChange={toggleOption} label="Esta joya tiene opciones (talla, largo…)" />
                  Tiene opciones
                </label>
              }
            >
              {form.hasOption ? (
                <div className="grid gap-5">
                  <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
                    <FormField label="Nombre de la opción" htmlFor="p-optname" error={err("option.name")}>
                      <TextInput id="p-optname" value={form.optionName} aria-invalid={!!err("option.name")} maxLength={30} onChange={(e) => set("optionName", e.target.value)} />
                    </FormField>
                    <FormField label="Valores" htmlFor="p-optval" error={err("option.values")} hint="Escribe un valor y presiona Enter (o separa con comas).">
                      <div className="flex gap-2">
                        <TextInput
                          id="p-optval"
                          value={optionDraft}
                          placeholder="Ej. 45 cm"
                          onChange={(e) => setOptionDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === ",") {
                              e.preventDefault();
                              addOptionValue(optionDraft);
                            }
                          }}
                          onBlur={() => optionDraft && addOptionValue(optionDraft)}
                        />
                        <Btn variant="outline" onClick={() => addOptionValue(optionDraft)} aria-label="Agregar valor"><Plus aria-hidden /></Btn>
                      </div>
                    </FormField>
                  </div>
                  <div className="flex flex-wrap gap-1.5" aria-label="Atajos de opciones">
                    {OPTION_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setForm((f) => {
                            const merged = [...f.optionValues, ...p.values.filter((v) => !f.optionValues.includes(v))];
                            return { ...f, optionName: f.optionValues.length ? f.optionName : p.name, optionValues: merged, stock: { ...f.stock, ...Object.fromEntries(p.values.filter((v) => !(v in f.stock)).map((v) => [v, "0"])) } };
                          });
                        }}
                        className="rounded-full border border-line px-3 py-1 text-[0.6875rem] text-taupe transition hover:border-ink hover:text-ink"
                      >
                        + {p.label}
                      </button>
                    ))}
                  </div>
                  {form.optionValues.length === 0 ? (
                    <p className="rounded-[2px] border border-dashed border-beige px-4 py-6 text-center text-[0.8125rem] text-taupe">Agrega los valores para asignarles stock.</p>
                  ) : (
                    <table className="w-full text-[0.8125rem]">
                      <caption className="sr-only">Stock por {form.optionName}</caption>
                      <thead>
                        <tr className="eyebrow border-b border-line text-left text-[0.5625rem] text-taupe">
                          <th scope="col" className="py-2 font-medium">{form.optionName || "Opción"}</th>
                          <th scope="col" className="w-32 py-2 font-medium">Stock</th>
                          <th scope="col" className="w-10 py-2"><span className="sr-only">Quitar</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {form.optionValues.map((v, i) => (
                          <tr key={v} className="border-b border-line/70">
                            <td className="py-2 pr-3">
                              <span className="text-ink">{v}</span>
                              {err(`option.values.${i}`) && <span role="alert" className="ml-2 text-[0.75rem] text-(--adm-bad)">{err(`option.values.${i}`)}</span>}
                            </td>
                            <td className="py-1.5 pr-3">
                              <TextInput
                                inputMode="numeric"
                                aria-label={`Stock de ${v}`}
                                aria-invalid={!!err(`stock.${v}`)}
                                value={form.stock[v] ?? "0"}
                                onChange={(e) => setForm((f) => ({ ...f, stock: { ...f.stock, [v]: e.target.value.replace(/[^\d]/g, "") } }))}
                                className="h-9 w-28"
                              />
                              {err(`stock.${v}`) && <p role="alert" className="mt-1 text-[0.75rem] text-(--adm-bad)">{err(`stock.${v}`)}</p>}
                            </td>
                            <td className="py-1.5 text-right">
                              <button type="button" aria-label={`Quitar ${v}`} onClick={() => removeOptionValue(v)} className="grid size-8 place-items-center rounded-[2px] text-taupe hover:bg-sand hover:text-ink">
                                <X aria-hidden className="size-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : (
                <FormField label="Unidades disponibles" htmlFor="p-stock" error={err("stock._")} className="max-w-48">
                  <TextInput id="p-stock" inputMode="numeric" value={form.stock._ ?? "0"} aria-invalid={!!err("stock._")} onChange={(e) => set("stock", { _: e.target.value.replace(/[^\d]/g, "") })} />
                </FormField>
              )}
              <p className="mt-4 text-[0.75rem] text-taupe">Para ajustes con motivo y trazabilidad usa <Link href="/admin/inventario" className="text-bronze underline underline-offset-2">Inventario</Link>.</p>
            </Panel>

            <Panel title="Envío" description="Se usa para cotizar con Chilexpress y Blue Express.">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Peso (gramos)" htmlFor="p-weight" error={err("weightGrams")} required>
                  <TextInput id="p-weight" inputMode="numeric" value={form.weightGrams} aria-invalid={!!err("weightGrams")} onChange={(e) => set("weightGrams", e.target.value.replace(/[^\d]/g, ""))} />
                </FormField>
                <div className="flex items-end">
                  <label className="flex items-center gap-2.5 text-[0.8125rem] text-ink">
                    <Toggle checked={form.hasDimensions} onCheckedChange={(v) => set("hasDimensions", v)} label="Definir dimensiones propias" />
                    Dimensiones propias del paquete
                  </label>
                </div>
                {form.hasDimensions && (
                  <div className="grid grid-cols-3 gap-3 sm:col-span-2">
                    {(["l", "w", "h"] as const).map((k) => (
                      <FormField key={k} label={{ l: "Largo (cm)", w: "Ancho (cm)", h: "Alto (cm)" }[k]} htmlFor={`p-dim-${k}`} error={err(`dimensions.${k}`)}>
                        <TextInput id={`p-dim-${k}`} inputMode="decimal" value={form.dims[k]} aria-invalid={!!err(`dimensions.${k}`)} onChange={(e) => set("dims", { ...form.dims, [k]: e.target.value.replace(/[^\d]/g, "") })} />
                      </FormField>
                    ))}
                  </div>
                )}
              </div>
            </Panel>

            <Panel
              title="Detalles"
              description="Lista de etiqueta y valor que aparece en la ficha (material, largo, cierre…)."
              actions={<Btn variant="outline" size="sm" onClick={() => set("details", [...form.details, { label: "", value: "" }])} disabled={form.details.length >= 14}><Plus aria-hidden /> Agregar</Btn>}
            >
              {err("details") && <p role="alert" className="mb-3 text-[0.75rem] text-(--adm-bad)">{err("details")}</p>}
              <ul className="grid gap-3">
                {form.details.map((d, i) => (
                  <li key={i} className="grid grid-cols-[1fr_auto] items-start gap-2 sm:grid-cols-[11rem_1fr_auto]">
                    <div className="col-span-1">
                      <TextInput aria-label={`Etiqueta ${i + 1}`} aria-invalid={!!err(`details.${i}.label`)} placeholder={i === 0 ? "Ej. Material" : "Etiqueta"} value={d.label} onChange={(e) => set("details", form.details.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                      {err(`details.${i}.label`) && <p role="alert" className="mt-1 text-[0.75rem] text-(--adm-bad)">{err(`details.${i}.label`)}</p>}
                    </div>
                    <div className="order-3 col-span-2 sm:order-none sm:col-span-1">
                      <TextInput aria-label={`Valor ${i + 1}`} aria-invalid={!!err(`details.${i}.value`)} placeholder={i === 0 ? "Ej. Plata 925 rodinada" : "Valor"} value={d.value} onChange={(e) => set("details", form.details.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
                      {err(`details.${i}.value`) && <p role="alert" className="mt-1 text-[0.75rem] text-(--adm-bad)">{err(`details.${i}.value`)}</p>}
                    </div>
                    <button type="button" aria-label={`Quitar detalle ${i + 1}`} onClick={() => set("details", form.details.filter((_, j) => j !== i))} className="grid size-10 place-items-center rounded-[2px] text-taupe hover:bg-sand hover:text-ink">
                      <Trash2 aria-hidden strokeWidth={1.3} className="size-4" />
                    </button>
                  </li>
                ))}
                {form.details.length === 0 && <li className="text-[0.8125rem] text-taupe">Sin detalles. Agrega al menos el material.</li>}
              </ul>
            </Panel>
          </div>

          <aside className="space-y-5 xl:sticky xl:top-20">
            <Panel title="Estado">
              <fieldset className="grid gap-2">
                <legend className="sr-only">Estado del producto</legend>
                {STATUS_OPTIONS.map((s) => (
                  <label key={s.value} className={cn("flex cursor-pointer items-start gap-3 rounded-[2px] border p-3 transition-colors", form.status === s.value ? "border-ink bg-sand/50" : "border-line hover:border-beige")}>
                    <input type="radio" name="status" value={s.value} checked={form.status === s.value} onChange={() => set("status", s.value)} className="mt-1 accent-[var(--color-bronze)]" />
                    <span>
                      <span className="block text-[0.8125rem] font-medium text-ink">{s.label}</span>
                      <span className="block text-[0.75rem] text-taupe">{s.hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <FormField label="Fecha de lanzamiento" htmlFor="p-date" error={err("releasedAt")} className="mt-4">
                <TextInput id="p-date" type="date" value={form.releasedAt} aria-invalid={!!err("releasedAt")} onChange={(e) => set("releasedAt", e.target.value)} />
              </FormField>
              <label className="mt-4 flex items-center justify-between gap-3 text-[0.8125rem] text-ink">
                <span>
                  Destacado en portada
                  <span className="block text-[0.75rem] text-taupe">Aparece en «Nuestros favoritos».</span>
                </span>
                <Toggle checked={form.featured} onCheckedChange={(v) => set("featured", v)} label="Destacado en portada" />
              </label>
            </Panel>

            <Panel title="Organización">
              <div className="grid gap-4">
                <FormField label="Categoría" htmlFor="p-cat" error={err("category")}>
                  <SelectInput id="p-cat" value={form.category} onChange={(e) => set("category", e.target.value)}>
                    {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </SelectInput>
                </FormField>
                <FormField label="Colección" htmlFor="p-col" error={err("collection")}>
                  <SelectInput id="p-col" value={form.collection} onChange={(e) => set("collection", e.target.value)}>
                    {collections.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </SelectInput>
                </FormField>
                <FormField label="Material" htmlFor="p-mat" error={err("material")}>
                  <SelectInput id="p-mat" value={form.material} onChange={(e) => set("material", e.target.value)}>
                    {materials.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </SelectInput>
                </FormField>
                <FormField label="Tono" htmlFor="p-tone" error={err("tone")}>
                  <SelectInput id="p-tone" value={form.tone} onChange={(e) => set("tone", e.target.value as ProductFormState["tone"])}>
                    <option value="dorado">Dorado</option>
                    <option value="plateado">Plateado</option>
                  </SelectInput>
                </FormField>
              </div>
            </Panel>

            <Panel title="Códigos" description="SKU y EAN-13 propios de la tienda, para inventario y marketplaces (Falabella, Paris…).">
              <div className="grid gap-4">
                <FormField label="SKU" htmlFor="p-sku" error={err("sku")} hint={mode === "create" ? "Déjalo vacío y se asigna solo al guardar (ej. CS-COL-0001)." : undefined}>
                  <TextInput id="p-sku" value={form.sku} placeholder="Automático" maxLength={40} aria-invalid={!!err("sku")} onChange={(e) => set("sku", e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} className="font-mono" />
                </FormField>
                {form.hasOption ? (
                  <div>
                    <p className="eyebrow mb-1.5 text-[0.625rem] text-taupe">SKU y EAN-13 por variante</p>
                    <ul className="divide-y divide-line rounded-[3px] border border-line text-[0.75rem]">
                      {form.optionValues.map((v) => {
                        const c = form.variantCodes[v];
                        return (
                          <li key={v} className="flex items-baseline justify-between gap-3 px-3 py-2">
                            <span className="font-medium text-ink">{v}</span>
                            {c ? (
                              <span className="text-right font-mono text-[0.6875rem] text-taupe">{c.sku}<br />{c.ean}</span>
                            ) : (
                              <span className="text-[0.6875rem] text-taupe">Se asigna al guardar</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : (
                  <FormField
                    label="EAN-13"
                    htmlFor="p-ean"
                    error={err("ean")}
                    hint={
                      form.ean && isValidEan13(form.ean) && isInternalEan(form.ean)
                        ? "EAN interno (rango 200): sirve para tu inventario. Para marketplaces, registra tu prefijo GS1 en Ajustes y asigna un EAN nuevo."
                        : "Vacío = se asigna solo al guardar. Si ya tienes un EAN registrado en GS1, pégalo aquí."
                    }
                  >
                    <TextInput id="p-ean" inputMode="numeric" value={form.ean} placeholder="Automático" maxLength={13} aria-invalid={!!err("ean")} onChange={(e) => set("ean", e.target.value.replace(/[^\d]/g, ""))} className="font-mono" />
                    {form.ean.length === 13 && isValidEan13(form.ean) && (
                      <EanBarcode code={form.ean} className="mt-3 h-auto w-full max-w-56 rounded-[2px] border border-line" />
                    )}
                  </FormField>
                )}
                <FormField label="Código del fabricante" htmlFor="p-supplier" error={err("supplierCode")} hint={<span className="inline-flex items-center gap-1.5"><EyeOff aria-hidden className="size-3.5" /> Privado: solo lo ves tú en el admin, nunca se publica.</span>}>
                  <TextInput id="p-supplier" value={form.supplierCode} maxLength={60} aria-invalid={!!err("supplierCode")} onChange={(e) => set("supplierCode", e.target.value)} className="font-mono" />
                </FormField>
              </div>
            </Panel>

            <Panel title="Insignias">
              <div className="grid gap-2">
                {BADGE_OPTIONS.map((b) => (
                  <label key={b.value} className="flex items-center gap-3 text-[0.8125rem] text-ink">
                    <input
                      type="checkbox"
                      checked={form.badges.includes(b.value)}
                      onChange={(e) => set("badges", e.target.checked ? [...form.badges, b.value] : form.badges.filter((x) => x !== b.value))}
                      className="size-4 accent-[var(--color-bronze)]"
                    />
                    {b.label}
                  </label>
                ))}
              </div>
            </Panel>

            <Panel title="Valoraciones" description="Contenido de ejemplo: edítalo según tus reseñas reales.">
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Nota (0–5)" htmlFor="p-rating" error={err("rating")}>
                  <TextInput id="p-rating" inputMode="decimal" value={form.rating} aria-invalid={!!err("rating")} onChange={(e) => set("rating", e.target.value.replace(/[^\d.,]/g, ""))} />
                </FormField>
                <FormField label="Reseñas" htmlFor="p-reviews" error={err("reviewCount")}>
                  <TextInput id="p-reviews" inputMode="numeric" value={form.reviewCount} aria-invalid={!!err("reviewCount")} onChange={(e) => set("reviewCount", e.target.value.replace(/[^\d]/g, ""))} />
                </FormField>
              </div>
            </Panel>
            {meta && (
              <p className="px-1 text-[0.6875rem] text-taupe">
                ID {meta.id}{meta.updatedAt ? ` · actualizado ${new Date(meta.updatedAt).toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short" })}` : ""}
              </p>
            )}
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={confirmArchive}
        onOpenChange={setConfirmArchive}
        title="¿Archivar esta joya?"
        description="Dejará de verse en la tienda, pero conservas su historial y los pedidos anteriores. Puedes restaurarla cuando quieras."
        confirmLabel="Archivar"
        danger
        loading={busy === "archive"}
        onConfirm={onArchive}
      />
    </div>
  );
}
