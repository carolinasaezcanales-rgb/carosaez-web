"use client";

import { Archive, ArchiveRestore, Check, Copy, ExternalLink, MoreHorizontal, Pencil, Plus, Search, X } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseAsString, useQueryStates } from "nuqs";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { archiveProductAction, duplicateProductAction, quickUpdateAction } from "@/app/admin/(panel)/productos/actions";
import { formatPrice } from "@/lib/format";
import { normalize, cn } from "@/lib/utils";
import { Btn, EmptyBlock, Pill, SelectInput, Spinner, TextInput, btn } from "./kit";
import { STATUS_OPTIONS } from "./product-schema";

/** Precio sugerido con su diferencia respecto del precio actual (en vivo: sigue la edición en línea). */
function SuggestedCell({ r }: { r: ProductRow }) {
  if (!r.suggested) return <span className="text-taupe">—</span>;
  const diff = r.price > 0 ? (r.suggested - r.price) / r.price : 0;
  const pct = Math.round(diff * 100);
  return (
    <Link href={`/admin/productos/${r.slug}`} className="group block" title={r.suggestedLowConfidence ? "Estimación sin costo (baja confianza). Ingresa el costo en la ficha." : "Precio sugerido según tu política de precios"}>
      <span className="tabular-nums text-ink">{formatPrice(r.suggested)}</span>
      <span className={cn("block text-[0.6875rem] tabular-nums", pct === 0 ? "text-(--adm-ok)" : "text-taupe")}>
        {pct === 0 ? "= actual" : `${pct > 0 ? "+" : ""}${pct} % vs actual`}
        {r.suggestedLowConfidence ? " · sin costo" : ""}
      </span>
    </Link>
  );
}

export type ProductRow = {
  slug: string;
  name: string;
  /** SKU propio (se muestra bajo el nombre). */
  sku?: string;
  /** Texto buscable: SKU, EAN, variantes y código del fabricante (este último solo existe en el admin). */
  codes?: string;
  image: string;
  price: number;
  compareAtPrice?: number;
  status: "active" | "draft" | "archived";
  category: string;
  collection: string;
  material: string;
  hasOption: boolean;
  stock: number;
  featured: boolean;
  updatedAt: string;
  /** Precio sugerido (política de precios); ausente si no hay base para sugerir. */
  suggested?: number;
  /** true = estimación sin costo (baja confianza). */
  suggestedLowConfidence?: boolean;
};

type Choice = { value: string; label: string };

const statusLabel = Object.fromEntries(STATUS_OPTIONS.map((s) => [s.value, s.label])) as Record<string, string>;

export function ProductsTable({
  rows: initialRows,
  categories,
  collections,
  materials,
  lowStockThreshold,
}: {
  rows: ProductRow[];
  categories: Choice[];
  collections: Choice[];
  materials: Choice[];
  lowStockThreshold: number;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [q, setQ] = useQueryStates({
    q: parseAsString.withDefault(""),
    cat: parseAsString.withDefault(""),
    col: parseAsString.withDefault(""),
    mat: parseAsString.withDefault(""),
    estado: parseAsString.withDefault(""),
    stock: parseAsString.withDefault(""),
    orden: parseAsString.withDefault("recientes"),
  });
  const [busy, setBusy] = useState<string | null>(null);

  const label = (list: Choice[], v: string) => list.find((c) => c.value === v)?.label ?? v;

  const visible = useMemo(() => {
    const term = normalize(q.q);
    const list = rows.filter((r) => {
      if (term && !normalize(`${r.name} ${r.slug} ${r.codes ?? ""}`).includes(term)) return false;
      if (q.cat && r.category !== q.cat) return false;
      if (q.col && r.collection !== q.col) return false;
      if (q.mat && r.material !== q.mat) return false;
      if (q.estado && r.status !== q.estado) return false;
      if (q.stock === "agotado" && r.stock > 0) return false;
      if (q.stock === "bajo" && !(r.stock > 0 && r.stock <= lowStockThreshold)) return false;
      if (q.stock === "ok" && r.stock <= lowStockThreshold) return false;
      return true;
    });
    const sorters: Record<string, (a: ProductRow, b: ProductRow) => number> = {
      recientes: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
      nombre: (a, b) => a.name.localeCompare(b.name, "es"),
      "precio-asc": (a, b) => a.price - b.price,
      "precio-desc": (a, b) => b.price - a.price,
      "stock-asc": (a, b) => a.stock - b.stock,
      "stock-desc": (a, b) => b.stock - a.stock,
    };
    return [...list].sort(sorters[q.orden] ?? sorters.recientes);
  }, [rows, q, lowStockThreshold]);

  const filtersActive = Boolean(q.q || q.cat || q.col || q.mat || q.estado || q.stock);
  const patchRow = (slug: string, patch: Partial<ProductRow>) =>
    setRows((rs) => rs.map((r) => (r.slug === slug ? { ...r, ...patch } : r)));

  async function quick(slug: string, patch: Parameters<typeof quickUpdateAction>[1]) {
    setBusy(slug);
    const res = await quickUpdateAction(slug, patch);
    setBusy(null);
    if (!res.ok) {
      toast.error(res.message);
      return false;
    }
    const total = Object.values(res.product.stockByOption).reduce((a, b) => a + b, 0);
    patchRow(slug, { price: res.product.price, status: res.product.status, stock: total });
    toast.success("Cambio guardado");
    return true;
  }

  async function duplicate(slug: string) {
    setBusy(slug);
    const res = await duplicateProductAction(slug);
    setBusy(null);
    if (res.ok) {
      toast.success("Copia creada como borrador");
      router.push(`/admin/productos/${res.slug}`);
    } else toast.error(res.message);
  }

  async function archive(row: ProductRow) {
    const doArchive = row.status !== "archived";
    setBusy(row.slug);
    const res = await archiveProductAction(row.slug, doArchive);
    setBusy(null);
    if (res.ok) {
      patchRow(row.slug, { status: doArchive ? "archived" : "draft" });
      toast.success(doArchive ? "Producto archivado" : "Restaurado como borrador");
    } else toast.error(res.message);
  }

  const counts = useMemo(
    () => ({
      active: rows.filter((r) => r.status === "active").length,
      draft: rows.filter((r) => r.status === "draft").length,
      archived: rows.filter((r) => r.status === "archived").length,
      low: rows.filter((r) => r.status === "active" && r.stock <= lowStockThreshold).length,
    }),
    [rows, lowStockThreshold],
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2 text-[0.75rem] text-taupe">
        <Pill tone="green">{counts.active} activos</Pill>
        <Pill tone="amber">{counts.draft} borradores</Pill>
        <Pill>{counts.archived} archivados</Pill>
        {counts.low > 0 && <Pill tone="red">{counts.low} con stock bajo</Pill>}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 rounded-[3px] border border-line bg-ivory/70 p-3 lg:grid-cols-5">
        <div className="relative col-span-2 lg:col-span-5">
          <Search aria-hidden strokeWidth={1.4} className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-taupe" />
          <TextInput
            type="search"
            aria-label="Buscar productos"
            placeholder="Buscar por nombre, SKU, EAN o código"
            value={q.q}
            onChange={(e) => setQ({ q: e.target.value || null })}
            className="pl-9"
          />
        </div>
        <SelectInput aria-label="Categoría" value={q.cat} onChange={(e) => setQ({ cat: e.target.value || null })}>
          <option value="">Categoría</option>
          {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </SelectInput>
        <SelectInput aria-label="Colección" value={q.col} onChange={(e) => setQ({ col: e.target.value || null })}>
          <option value="">Colección</option>
          {collections.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </SelectInput>
        <SelectInput aria-label="Material" value={q.mat} onChange={(e) => setQ({ mat: e.target.value || null })}>
          <option value="">Material</option>
          {materials.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </SelectInput>
        <SelectInput aria-label="Estado" value={q.estado} onChange={(e) => setQ({ estado: e.target.value || null })}>
          <option value="">Estado</option>
          {STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </SelectInput>
        <SelectInput aria-label="Stock" value={q.stock} onChange={(e) => setQ({ stock: e.target.value || null })}>
          <option value="">Stock</option>
          <option value="ok">Stock suficiente</option>
          <option value="bajo">Stock bajo</option>
          <option value="agotado">Agotado</option>
        </SelectInput>
        <div className="col-span-2 flex flex-wrap items-center gap-2 lg:col-span-5">
          <label className="eyebrow text-[0.5625rem] text-taupe" htmlFor="orden">Ordenar</label>
          <SelectInput id="orden" value={q.orden} onChange={(e) => setQ({ orden: e.target.value === "recientes" ? null : e.target.value })} className="max-w-56">
            <option value="recientes">Modificados recientemente</option>
            <option value="nombre">Nombre (A–Z)</option>
            <option value="precio-asc">Precio: menor a mayor</option>
            <option value="precio-desc">Precio: mayor a menor</option>
            <option value="stock-asc">Stock: menor a mayor</option>
            <option value="stock-desc">Stock: mayor a menor</option>
          </SelectInput>
          <span className="ml-auto text-[0.75rem] text-taupe" role="status" aria-live="polite">
            {visible.length} de {rows.length}
          </span>
          {filtersActive && (
            <Btn variant="ghost" size="sm" onClick={() => setQ({ q: null, cat: null, col: null, mat: null, estado: null, stock: null })}>
              <X aria-hidden /> Limpiar
            </Btn>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-[3px] border border-line bg-ivory/70">
        {visible.length === 0 ? (
          <EmptyBlock
            icon={<Search aria-hidden strokeWidth={1.2} className="size-5" />}
            title={rows.length === 0 ? "Aún no hay productos" : "Sin resultados"}
            action={
              rows.length === 0 ? (
                <Link href="/admin/productos/nuevo" className={btn("primary")}><Plus aria-hidden /> Crear el primero</Link>
              ) : (
                <Btn variant="outline" size="sm" onClick={() => setQ({ q: null, cat: null, col: null, mat: null, estado: null, stock: null })}>Limpiar filtros</Btn>
              )
            }
          >
            {rows.length === 0 ? "Crea tu primera joya para empezar a vender." : "Prueba con otros filtros o con otra búsqueda."}
          </EmptyBlock>
        ) : (
          <>
          <ul className="divide-y divide-line/70 md:hidden" aria-label="Productos">
            {visible.map((r) => (
              <li key={r.slug} className={cn("p-4", busy === r.slug && "opacity-60")}>
                <div className="flex items-start gap-3">
                  <Link href={`/admin/productos/${r.slug}`} className="size-16 shrink-0 overflow-hidden rounded-[2px] bg-sand">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {r.image ? <img src={r.image} alt="" loading="lazy" className="size-full object-cover" /> : null}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/productos/${r.slug}`} className="block truncate font-medium text-ink">{r.name}</Link>
                    <p className="truncate font-mono text-[0.6875rem] text-taupe">{r.sku ?? r.slug}</p>
                    <p className="mt-1 text-[0.75rem] text-taupe">{label(categories, r.category)} · {label(collections, r.collection)}</p>
                  </div>
                  <ActionsMenu r={r} busy={busy === r.slug} onDuplicate={() => duplicate(r.slug)} onArchive={() => archive(r)} />
                </div>
                <div className="mt-3 grid grid-cols-[1fr_1fr] gap-3">
                  <div>
                    <p className="eyebrow mb-1 text-[0.5rem] text-taupe">Precio</p>
                    <InlineNumber value={r.price} format={formatPrice} label={`Precio de ${r.name}`} onSave={(n) => quick(r.slug, { price: n })} suffix={r.compareAtPrice ? <span className="text-[0.6875rem] text-taupe line-through">{formatPrice(r.compareAtPrice)}</span> : null} />
                  </div>
                  <div>
                    <p className="eyebrow mb-1 text-[0.5rem] text-taupe">Stock</p>
                    {r.hasOption ? (
                      <Link href={`/admin/inventario?q=${encodeURIComponent(r.slug)}`} className={cn("tabular-nums underline-offset-2 hover:underline", r.stock <= 0 ? "text-(--adm-bad)" : r.stock <= lowStockThreshold ? "text-bronze" : "text-ink")}>
                        {r.stock} <span className="text-[0.6875rem] text-taupe">en total</span>
                      </Link>
                    ) : (
                      <InlineNumber value={r.stock} label={`Stock de ${r.name}`} tone={r.stock <= 0 ? "bad" : r.stock <= lowStockThreshold ? "warn" : undefined} onSave={(n) => quick(r.slug, { stock: n })} />
                    )}
                  </div>
                </div>
                {r.suggested ? (
                  <div className="mt-3">
                    <p className="eyebrow mb-1 text-[0.5rem] text-taupe">Sugerido</p>
                    <SuggestedCell r={r} />
                  </div>
                ) : null}
                <div className="mt-3">
                  <SelectInput aria-label={`Estado de ${r.name}`} value={r.status} onChange={(e) => quick(r.slug, { status: e.target.value as ProductRow["status"] })} className="h-9 text-[0.75rem]">
                    {STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </SelectInput>
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[46rem] text-[0.8125rem]">
              <caption className="sr-only">Productos del catálogo</caption>
              <thead>
                <tr className="eyebrow border-b border-line bg-sand/50 text-left text-[0.5625rem] text-taupe">
                  <th scope="col" className="px-4 py-3 font-medium">Producto</th>
                  <th scope="col" className="hidden px-3 py-3 font-medium lg:table-cell">Clasificación</th>
                  <th scope="col" className="w-36 px-3 py-3 font-medium">Precio</th>
                  <th scope="col" className="hidden w-36 px-3 py-3 font-medium lg:table-cell">Sugerido</th>
                  <th scope="col" className="w-28 px-3 py-3 font-medium">Stock</th>
                  <th scope="col" className="w-36 px-3 py-3 font-medium">Estado</th>
                  <th scope="col" className="w-12 px-3 py-3"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.slug} className={cn("border-b border-line/70 align-middle last:border-0 hover:bg-sand/30", busy === r.slug && "opacity-60")}>
                    <td className="px-4 py-3">
                      <Link href={`/admin/productos/${r.slug}`} className="group flex min-w-0 items-center gap-3">
                        <span className="relative size-12 shrink-0 overflow-hidden rounded-[2px] bg-sand">
                          {r.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={r.image} alt="" loading="lazy" className="size-full object-cover" />
                          ) : null}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-ink group-hover:text-bronze">{r.name}</span>
                          <span className="block truncate font-mono text-[0.6875rem] text-taupe">{r.sku ?? r.slug}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="hidden px-3 py-3 text-taupe lg:table-cell">
                      <span className="block text-ink">{label(categories, r.category)}</span>
                      <span className="block text-[0.75rem]">{label(collections, r.collection)} · {label(materials, r.material)}</span>
                    </td>
                    <td className="px-3 py-3">
                      <InlineNumber
                        value={r.price}
                        format={formatPrice}
                        label={`Precio de ${r.name}`}
                        onSave={(n) => quick(r.slug, { price: n })}
                        suffix={r.compareAtPrice ? <span className="text-[0.6875rem] text-taupe line-through">{formatPrice(r.compareAtPrice)}</span> : null}
                      />
                    </td>
                    <td className="hidden px-3 py-3 lg:table-cell"><SuggestedCell r={r} /></td>
                    <td className="px-3 py-3">
                      {r.hasOption ? (
                        <Link href={`/admin/inventario?q=${encodeURIComponent(r.slug)}`} className={cn("tabular-nums underline-offset-2 hover:underline", r.stock <= 0 ? "text-(--adm-bad)" : r.stock <= lowStockThreshold ? "text-bronze" : "text-ink")} title="Tiene opciones: ajusta el stock en Inventario">
                          {r.stock} <span className="text-[0.6875rem] text-taupe">en total</span>
                        </Link>
                      ) : (
                        <InlineNumber
                          value={r.stock}
                          label={`Stock de ${r.name}`}
                          tone={r.stock <= 0 ? "bad" : r.stock <= lowStockThreshold ? "warn" : undefined}
                          onSave={(n) => quick(r.slug, { stock: n })}
                        />
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <SelectInput
                        aria-label={`Estado de ${r.name}`}
                        value={r.status}
                        onChange={(e) => quick(r.slug, { status: e.target.value as ProductRow["status"] })}
                        className={cn("h-8 text-[0.75rem]", r.status === "active" ? "text-(--adm-ok)" : r.status === "draft" ? "text-(--adm-warn)" : "text-taupe")}
                      >
                        {STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </SelectInput>
                      {r.featured && <span className="eyebrow mt-1 block text-[0.5rem] text-bronze">Destacado</span>}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <ActionsMenu r={r} busy={busy === r.slug} onDuplicate={() => duplicate(r.slug)} onArchive={() => archive(r)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
      <p className="mt-3 text-[0.75rem] text-taupe">Haz clic en un precio o en un stock para editarlo en línea. Estado: {Object.values(statusLabel).join(", ").toLowerCase()}.</p>
    </div>
  );
}

function ActionsMenu({ r, busy, onDuplicate, onArchive }: { r: ProductRow; busy: boolean; onDuplicate: () => void; onArchive: () => void }) {
  if (busy) return <Spinner className="ml-auto text-taupe" />;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" aria-label={`Acciones para ${r.name}`} className="grid size-8 place-items-center rounded-[2px] text-taupe hover:bg-sand hover:text-ink">
          <MoreHorizontal aria-hidden className="size-4" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className="z-[70] min-w-44 rounded-[3px] border border-line bg-ivory p-1 text-[0.8125rem] shadow-xl">
          <MenuLink href={`/admin/productos/${r.slug}`} icon={<Pencil aria-hidden className="size-4" />}>Editar</MenuLink>
          {r.status === "active" && <MenuLink href={`/joyas/${r.slug}`} external icon={<ExternalLink aria-hidden className="size-4" />}>Ver en tienda</MenuLink>}
          <MenuItem onSelect={onDuplicate} icon={<Copy aria-hidden className="size-4" />}>Duplicar</MenuItem>
          <MenuItem onSelect={onArchive} icon={r.status === "archived" ? <ArchiveRestore aria-hidden className="size-4" /> : <Archive aria-hidden className="size-4" />}>
            {r.status === "archived" ? "Restaurar" : "Archivar"}
          </MenuItem>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const menuItemCls = "flex w-full cursor-pointer items-center gap-2.5 rounded-[2px] px-3 py-2 text-left text-ink outline-none data-[highlighted]:bg-sand";

function MenuItem({ children, icon, onSelect }: { children: React.ReactNode; icon: React.ReactNode; onSelect: () => void }) {
  return (
    <DropdownMenu.Item onSelect={onSelect} className={menuItemCls}>
      <span className="text-taupe">{icon}</span>
      {children}
    </DropdownMenu.Item>
  );
}
function MenuLink({ children, icon, href, external }: { children: React.ReactNode; icon: React.ReactNode; href: string; external?: boolean }) {
  return (
    <DropdownMenu.Item asChild className={menuItemCls}>
      <Link href={href} target={external ? "_blank" : undefined}>
        <span className="text-taupe">{icon}</span>
        {children}
      </Link>
    </DropdownMenu.Item>
  );
}

/** Número editable en línea: clic para editar, Enter guarda, Esc cancela. */
function InlineNumber({
  value,
  onSave,
  format = (n) => String(n),
  label,
  tone,
  suffix,
}: {
  value: number;
  onSave: (n: number) => Promise<boolean>;
  format?: (n: number) => string;
  label: string;
  tone?: "warn" | "bad";
  suffix?: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const commit = async () => {
    const n = Number(draft);
    if (draft.trim() === "" || !Number.isInteger(n) || n < 0) {
      toast.error("Ingresa un número entero válido.");
      return;
    }
    if (n === value) return setEditing(false);
    setSaving(true);
    const ok = await onSave(n);
    setSaving(false);
    if (ok) setEditing(false);
  };

  if (editing) {
    return (
      <span className="flex items-center gap-1">
        <input
          autoFocus
          inputMode="numeric"
          aria-label={label}
          value={draft}
          disabled={saving}
          onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ""))}
          onKeyDown={(e) => {
            if (e.key === "Enter") void commit();
            if (e.key === "Escape") setEditing(false);
          }}
          className="h-8 w-24 rounded-[2px] border border-gold-deep bg-ivory px-2 text-[0.8125rem] tabular-nums focus:outline-none"
        />
        <button type="button" aria-label="Guardar" disabled={saving} onClick={() => void commit()} className="grid size-7 place-items-center rounded-[2px] text-(--adm-ok) hover:bg-sand">
          {saving ? <Spinner className="size-3.5" /> : <Check aria-hidden className="size-4" />}
        </button>
        <button type="button" aria-label="Cancelar" disabled={saving} onClick={() => setEditing(false)} className="grid size-7 place-items-center rounded-[2px] text-taupe hover:bg-sand">
          <X aria-hidden className="size-4" />
        </button>
      </span>
    );
  }
  return (
    <span className="flex flex-col items-start">
      <button
        type="button"
        aria-label={`${label}: ${format(value)}. Editar`}
        onClick={() => {
          setDraft(String(value));
          setEditing(true);
        }}
        className={cn(
          "-mx-1.5 rounded-[2px] px-1.5 py-0.5 tabular-nums transition-colors hover:bg-sand",
          tone === "bad" ? "text-(--adm-bad)" : tone === "warn" ? "text-bronze" : "text-ink",
        )}
      >
        {format(value)}
      </button>
      {suffix}
    </span>
  );
}
