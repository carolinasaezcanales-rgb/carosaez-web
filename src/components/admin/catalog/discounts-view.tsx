"use client";

import { Copy, Pencil, Percent, Plus, Tag, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  deleteDiscountAction,
  saveDiscountAction,
  testDiscountAction,
  toggleDiscountAction,
} from "@/app/admin/(panel)/descuentos/actions";
import { Badge } from "@/components/admin/ui/badge";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import { DataTable, type Column } from "@/components/admin/ui/data-table";
import { Drawer } from "@/components/admin/ui/drawer";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { formatDate } from "@/components/admin/ui/format";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DiscountCode } from "@/server/types";
import {
  dayOf,
  discountInputSchema,
  discountStatus,
  discountStatusMeta,
  type DiscountInput,
} from "./discount-rules";
import { Btn, FormField, Notice, Panel, SelectInput, TextInput, Toggle } from "./kit";
import { flattenIssues } from "./product-schema";

type Draft = {
  mode: "create" | "update";
  code: string;
  label: string;
  kind: "percent" | "fixed";
  value: string;
  minSubtotal: string;
  maxUses: string;
  startsAt: string;
  endsAt: string;
  active: boolean;
};

const blank: Draft = { mode: "create", code: "", label: "", kind: "percent", value: "10", minSubtotal: "", maxUses: "", startsAt: "", endsAt: "", active: true };

const fromDiscount = (d: DiscountCode, mode: Draft["mode"]): Draft => ({
  mode,
  code: mode === "create" ? "" : d.code,
  label: d.label,
  kind: d.kind,
  value: String(d.value),
  minSubtotal: d.minSubtotal ? String(d.minSubtotal) : "",
  maxUses: d.maxUses != null ? String(d.maxUses) : "",
  startsAt: dayOf(d.startsAt),
  endsAt: dayOf(d.endsAt),
  active: mode === "create" ? true : d.active,
});

const toInput = (d: Draft): DiscountInput => ({
  code: d.code,
  label: d.label,
  kind: d.kind,
  value: d.value.trim() === "" ? Number.NaN : Number(d.value),
  minSubtotal: d.minSubtotal.trim() === "" ? null : Number(d.minSubtotal),
  maxUses: d.maxUses.trim() === "" ? null : Number(d.maxUses),
  startsAt: d.startsAt,
  endsAt: d.endsAt,
  active: d.active,
});

const valueText = (d: DiscountCode) => (d.kind === "percent" ? `${d.value}%` : formatPrice(d.value));

export function DiscountsView({ discounts: initial, nowMs }: { discounts: DiscountCode[]; nowMs: number }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toDelete, setToDelete] = useState<DiscountCode | null>(null);

  const upsert = (d: DiscountCode) =>
    setItems((list) => (list.some((x) => x.code === d.code) ? list.map((x) => (x.code === d.code ? d : x)) : [d, ...list]));

  const toggle = async (d: DiscountCode, active: boolean) => {
    setItems((l) => l.map((x) => (x.code === d.code ? { ...x, active } : x)));
    const res = await toggleDiscountAction(d.code, active);
    if (!res.ok) {
      setItems((l) => l.map((x) => (x.code === d.code ? d : x)));
      toast.error(res.message);
    } else {
      upsert(res.discount);
      toast.success(active ? "Código activado" : "Código desactivado");
    }
  };

  const columns: Column<DiscountCode>[] = useMemo(
    () => [
      {
        key: "code",
        header: "Código",
        sortValue: (d) => d.code,
        cell: (d) => (
          <div className="min-w-0">
            <p className="font-mono text-[0.8125rem] font-medium tracking-wide text-ink">{d.code}</p>
            <p className="truncate text-[0.75rem] text-taupe">{d.label}</p>
          </div>
        ),
      },
      { key: "value", header: "Descuento", sortValue: (d) => (d.kind === "percent" ? d.value : d.value / 1000), cell: (d) => <span className="tabular-nums">{valueText(d)}</span> },
      {
        key: "min",
        header: "Compra mínima",
        hideBelow: "lg",
        sortValue: (d) => d.minSubtotal ?? 0,
        cell: (d) => (d.minSubtotal ? <span className="tabular-nums">{formatPrice(d.minSubtotal)}</span> : <span className="text-taupe">—</span>),
      },
      {
        key: "uses",
        header: "Usos",
        sortValue: (d) => d.uses,
        cell: (d) => (
          <span className="tabular-nums">
            {d.uses}
            <span className="text-taupe"> / {d.maxUses ?? "∞"}</span>
          </span>
        ),
      },
      {
        key: "valid",
        header: "Vigencia",
        hideBelow: "md",
        cell: (d) =>
          d.startsAt || d.endsAt ? (
            <span className="text-[0.75rem] text-taupe">
              {d.startsAt ? formatDate(d.startsAt, "date") : "Ya"} → {d.endsAt ? formatDate(d.endsAt, "date") : "sin fin"}
            </span>
          ) : (
            <span className="text-taupe">Sin límite</span>
          ),
      },
      {
        key: "status",
        header: "Estado",
        sortValue: (d) => discountStatus(d, nowMs),
        cell: (d) => {
          const meta = discountStatusMeta[discountStatus(d, nowMs)];
          return <Badge tone={meta.tone}>{meta.label}</Badge>;
        },
      },
      {
        key: "on",
        header: "Activo",
        srHeader: "Activar o desactivar",
        cell: (d) => <Toggle checked={d.active} onCheckedChange={(v) => void toggle(d, v)} label={`${d.active ? "Desactivar" : "Activar"} ${d.code}`} />,
      },
      {
        key: "actions",
        header: "",
        srHeader: "Acciones",
        align: "right",
        cell: (d) => (
          <span className="flex justify-end gap-0.5">
            <button type="button" aria-label={`Editar ${d.code}`} onClick={() => setDraft(fromDiscount(d, "update"))} className="grid size-8 place-items-center rounded-[2px] text-taupe hover:bg-sand hover:text-ink"><Pencil aria-hidden className="size-4" /></button>
            <button type="button" aria-label={`Duplicar ${d.code}`} onClick={() => setDraft(fromDiscount(d, "create"))} className="grid size-8 place-items-center rounded-[2px] text-taupe hover:bg-sand hover:text-ink"><Copy aria-hidden className="size-4" /></button>
            <button type="button" aria-label={`Eliminar ${d.code}`} onClick={() => setToDelete(d)} className="grid size-8 place-items-center rounded-[2px] text-taupe hover:bg-sand hover:text-(--adm-bad)"><Trash2 aria-hidden className="size-4" /></button>
          </span>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nowMs],
  );

  const activeNow = items.filter((d) => discountStatus(d, nowMs) === "active").length;
  const totalUses = items.reduce((a, d) => a + d.uses, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex flex-wrap gap-2">
          <Badge tone="ok">{activeNow} vigentes</Badge>
          <Badge>{items.length} códigos</Badge>
          <Badge tone="gold">{totalUses} usos en total</Badge>
        </p>
        <Btn onClick={() => setDraft({ ...blank })}><Plus aria-hidden /> Nuevo código</Btn>
      </div>

      <div className="rounded-[3px] border border-line bg-ivory">
        <DataTable
          caption="Códigos de descuento"
          columns={columns}
          rows={items}
          rowKey={(d) => d.code}
          pageSize={20}
          defaultSort={{ key: "status", dir: "asc" }}
          empty={
            <EmptyState
              icon={Percent}
              title="Aún no hay códigos"
              description="Crea tu primer código para campañas, ferias o regalos."
              action={<Btn onClick={() => setDraft({ ...blank })}><Plus aria-hidden /> Crear código</Btn>}
            />
          }
        />
      </div>

      <TestPanel codes={items} />

      <Drawer
        open={draft !== null}
        onOpenChange={(o) => !o && setDraft(null)}
        title={draft?.mode === "update" ? `Editar ${draft.code}` : "Nuevo código de descuento"}
        description="El checkout aplica estas reglas al validar el código."
        className="w-[min(94vw,30rem)]"
      >
        {draft && (
          <DiscountForm
            key={`${draft.mode}:${draft.code}`}
            initial={draft}
            onCancel={() => setDraft(null)}
            onSaved={(d) => {
              upsert(d);
              setDraft(null);
              router.refresh();
            }}
          />
        )}
      </Drawer>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`¿Eliminar ${toDelete?.code}?`}
        description={
          toDelete && toDelete.uses > 0
            ? "Este código ya se usó en pedidos. Para conservar el historial, desactívalo en lugar de eliminarlo."
            : "El código dejará de funcionar de inmediato. Esta acción no se puede deshacer."
        }
        confirmLabel="Eliminar"
        destructive
        onConfirm={async () => {
          if (!toDelete) return;
          const res = await deleteDiscountAction(toDelete.code);
          if (!res.ok) {
            toast.error(res.message);
            return false;
          }
          setItems((l) => l.filter((x) => x.code !== toDelete.code));
          toast.success("Código eliminado");
          router.refresh();
        }}
      />
    </div>
  );
}

function DiscountForm({ initial, onCancel, onSaved }: { initial: Draft; onCancel: () => void; onSaved: (d: DiscountCode) => void }) {
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string>();
  const [busy, setBusy] = useState(false);
  const editing = f.mode === "update";
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => {
      const { [k as string]: _d, ...rest } = e;
      return rest;
    });
  };

  const submit = async () => {
    setBanner(undefined);
    const input = toInput(f);
    const parsed = discountInputSchema.safeParse(input);
    if (!parsed.success) return setErrors(flattenIssues(parsed.error));
    setBusy(true);
    const res = await saveDiscountAction(input, f.mode);
    setBusy(false);
    if (!res.ok) {
      setErrors(res.errors ?? {});
      return setBanner(res.message);
    }
    toast.success(editing ? "Código actualizado" : "Código creado");
    onSaved(res.discount);
  };

  return (
    <form
      className="flex min-h-full flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="grid flex-1 content-start gap-4 px-5 py-5">
        {banner && <Notice tone="error">{banner}</Notice>}
        <FormField label="Código" htmlFor="d-code" required error={errors.code} hint={editing ? "El código no se puede cambiar." : "Se guarda en mayúsculas. Ej. VERANO15"}>
          <TextInput id="d-code" value={f.code} disabled={editing} aria-invalid={!!errors.code} maxLength={24} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))} className="font-mono tracking-wide" autoFocus={!editing} />
        </FormField>
        <FormField label="Descripción" htmlFor="d-label" required error={errors.label} hint="Es lo que ve la clienta al aplicarlo.">
          <TextInput id="d-label" value={f.label} aria-invalid={!!errors.label} maxLength={120} onChange={(e) => set("label", e.target.value)} placeholder="15% de verano" />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Tipo" htmlFor="d-kind">
            <SelectInput id="d-kind" value={f.kind} onChange={(e) => set("kind", e.target.value as Draft["kind"])}>
              <option value="percent">Porcentaje (%)</option>
              <option value="fixed">Monto fijo (CLP)</option>
            </SelectInput>
          </FormField>
          <FormField label={f.kind === "percent" ? "Porcentaje" : "Monto (CLP)"} htmlFor="d-value" required error={errors.value}>
            <TextInput id="d-value" inputMode="numeric" value={f.value} aria-invalid={!!errors.value} onChange={(e) => set("value", e.target.value.replace(/[^\d]/g, ""))} />
          </FormField>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Compra mínima (CLP)" htmlFor="d-min" error={errors.minSubtotal} hint="Vacío = sin mínimo.">
            <TextInput id="d-min" inputMode="numeric" value={f.minSubtotal} aria-invalid={!!errors.minSubtotal} onChange={(e) => set("minSubtotal", e.target.value.replace(/[^\d]/g, ""))} />
          </FormField>
          <FormField label="Usos máximos" htmlFor="d-max" error={errors.maxUses} hint="Vacío = ilimitado.">
            <TextInput id="d-max" inputMode="numeric" value={f.maxUses} aria-invalid={!!errors.maxUses} onChange={(e) => set("maxUses", e.target.value.replace(/[^\d]/g, ""))} />
          </FormField>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Válido desde" htmlFor="d-from" error={errors.startsAt}>
            <TextInput id="d-from" type="date" value={f.startsAt} aria-invalid={!!errors.startsAt} onChange={(e) => set("startsAt", e.target.value)} />
          </FormField>
          <FormField label="Válido hasta" htmlFor="d-to" error={errors.endsAt} hint="Incluye todo ese día.">
            <TextInput id="d-to" type="date" value={f.endsAt} aria-invalid={!!errors.endsAt} onChange={(e) => set("endsAt", e.target.value)} />
          </FormField>
        </div>
        <label className="flex items-center justify-between gap-3 rounded-[2px] border border-line px-3.5 py-3 text-[0.8125rem] text-ink">
          <span>
            Código activo
            <span className="block text-[0.75rem] text-taupe">Si lo apagas, el checkout lo rechaza.</span>
          </span>
          <Toggle checked={f.active} onCheckedChange={(v) => set("active", v)} label="Código activo" />
        </label>
      </div>
      <div className="sticky bottom-0 flex justify-end gap-2 border-t border-line bg-ivory px-5 py-3.5">
        <Btn variant="ghost" onClick={onCancel}>Cancelar</Btn>
        <Btn type="submit" loading={busy}>{editing ? "Guardar cambios" : "Crear código"}</Btn>
      </div>
    </form>
  );
}

function TestPanel({ codes }: { codes: DiscountCode[] }) {
  const [code, setCode] = useState("");
  const [subtotal, setSubtotal] = useState("50000");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const run = async () => {
    setBusy(true);
    const res = await testDiscountAction({ code, subtotal: Number(subtotal || 0) });
    setBusy(false);
    setResult({ ok: res.ok, message: res.message });
  };

  return (
    <Panel title="Probar un código" description="Simula el checkout con las mismas reglas que usa la tienda (vigencia, mínimo, usos).">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <FormField label="Código" htmlFor="t-code" className="w-48">
          <TextInput id="t-code" list="discount-codes" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="font-mono" />
          <datalist id="discount-codes">{codes.map((c) => <option key={c.code} value={c.code} />)}</datalist>
        </FormField>
        <FormField label="Subtotal (CLP)" htmlFor="t-sub" className="w-40">
          <TextInput id="t-sub" inputMode="numeric" value={subtotal} onChange={(e) => setSubtotal(e.target.value.replace(/[^\d]/g, ""))} />
        </FormField>
        <Btn type="submit" variant="outline" loading={busy} disabled={!code}><Tag aria-hidden /> Probar</Btn>
        {result && <p role="status" className={cn("pb-2.5 text-[0.8125rem]", result.ok ? "text-(--adm-ok)" : "text-(--adm-bad)")}>{result.message}</p>}
      </form>
    </Panel>
  );
}
