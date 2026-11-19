"use client";

import { Download, Mail, Search, UserMinus, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { addSubscriberAction, unsubscribeSubscriberAction } from "@/app/admin/(panel)/newsletter/actions";
import { downloadCsv } from "@/components/admin/catalog/csv";
import { Btn, FormField, Pill, SelectInput, TextInput } from "@/components/admin/catalog/kit";
import { Badge } from "@/components/admin/ui/badge";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import { DataTable, type Column } from "@/components/admin/ui/data-table";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { formatDate } from "@/components/admin/ui/format";
import { normalize } from "@/lib/utils";
import type { Subscriber } from "@/server/types";

const sourceLabel: Record<Subscriber["source"], string> = { footer: "Pie de página", checkout: "Checkout", registro: "Registro", admin: "Agregado en el admin", bienvenida: "Modal de bienvenida" };

export function SubscribersView({ items: initial, total, truncated }: { items: Subscriber[]; total: { subscribed: number; unsubscribed: number }; truncated: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"" | Subscriber["status"]>("");
  const [source, setSource] = useState("");
  const [email, setEmail] = useState("");
  const [adding, setAdding] = useState(false);
  const [toRemove, setToRemove] = useState<Subscriber | null>(null);

  const visible = useMemo(() => {
    const term = normalize(q);
    return items.filter((s) => (!term || normalize(s.email).includes(term)) && (!status || s.status === status) && (!source || s.source === source));
  }, [items, q, status, source]);

  const add = async () => {
    setAdding(true);
    const res = await addSubscriberAction(email);
    setAdding(false);
    if (!res.ok) return void toast.error(res.message);
    toast.success(res.created ? "Suscriptor agregado" : "Ese correo ya estaba suscrito");
    setEmail("");
    router.refresh();
    const now = new Date().toISOString();
    const normalized = email.trim().toLowerCase();
    setItems((l) => (l.some((s) => s.email === normalized) ? l.map((s) => (s.email === normalized ? { ...s, status: "subscribed", unsubscribedAt: undefined } : s)) : [{ email: normalized, status: "subscribed", source: "admin", subscribedAt: now, unsubscribeToken: "" }, ...l]));
  };

  const columns: Column<Subscriber>[] = [
    { key: "email", header: "Correo", sortValue: (s) => s.email, cell: (s) => <span className="text-ink">{s.email}</span> },
    { key: "status", header: "Estado", sortValue: (s) => s.status, cell: (s) => (s.status === "subscribed" ? <Badge tone="ok">Suscrito</Badge> : <Badge>De baja</Badge>) },
    { key: "source", header: "Origen", hideBelow: "md", sortValue: (s) => s.source, cell: (s) => <span className="text-taupe">{sourceLabel[s.source] ?? s.source}</span> },
    { key: "at", header: "Alta", hideBelow: "sm", sortValue: (s) => s.subscribedAt, cell: (s) => <span className="text-taupe">{formatDate(s.subscribedAt, "date")}</span> },
    {
      key: "actions",
      header: "",
      srHeader: "Acciones",
      align: "right",
      cell: (s) =>
        s.status === "subscribed" ? (
          <button type="button" onClick={() => setToRemove(s)} className="inline-flex items-center gap-1.5 rounded-[2px] px-2 py-1.5 text-[0.75rem] text-taupe hover:bg-sand hover:text-(--adm-bad)">
            <UserMinus aria-hidden className="size-3.5" /> Dar de baja
          </button>
        ) : (
          <button type="button" onClick={async () => { const r = await addSubscriberAction(s.email); if (r.ok) { toast.success("Suscripción reactivada"); setItems((l) => l.map((x) => (x.email === s.email ? { ...x, status: "subscribed" } : x))); router.refresh(); } else toast.error(r.message); }} className="inline-flex items-center gap-1.5 rounded-[2px] px-2 py-1.5 text-[0.75rem] text-taupe hover:bg-sand hover:text-ink">
            <UserPlus aria-hidden className="size-3.5" /> Reactivar
          </button>
        ),
    },
  ];

  const exportCsv = () => {
    downloadCsv("suscriptores-carosaez.csv", [
      ["correo", "estado", "origen", "fecha_alta", "fecha_baja"],
      ...visible.map((s) => [s.email, s.status === "subscribed" ? "suscrito" : "de baja", s.source, s.subscribedAt, s.unsubscribedAt ?? ""]),
    ]);
    toast.success(`${visible.length} suscriptores exportados`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex flex-wrap gap-2">
          <Pill tone="green">{total.subscribed} suscritos</Pill>
          <Pill>{total.unsubscribed} de baja</Pill>
        </p>
        <Btn variant="outline" onClick={exportCsv} disabled={visible.length === 0}>
          <Download aria-hidden /> Exportar CSV ({visible.length})
        </Btn>
      </div>

      <form className="flex flex-wrap items-end gap-3 rounded-[3px] border border-line bg-ivory p-4" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <FormField label="Agregar suscriptor" htmlFor="sub-email" className="min-w-64 flex-1" hint="Solo agrega personas que aceptaron recibir tus correos.">
          <TextInput id="sub-email" type="email" placeholder="correo@ejemplo.cl" value={email} onChange={(e) => setEmail(e.target.value)} />
        </FormField>
        <Btn type="submit" loading={adding} disabled={!email.includes("@")}><UserPlus aria-hidden /> Agregar</Btn>
      </form>

      <div className="flex flex-wrap items-center gap-2 rounded-[3px] border border-line bg-ivory/70 p-3">
        <div className="relative min-w-56 flex-1">
          <Search aria-hidden strokeWidth={1.4} className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-taupe" />
          <TextInput type="search" aria-label="Buscar suscriptor" placeholder="Buscar por correo" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        <SelectInput aria-label="Estado" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-40">
          <option value="">Todos</option>
          <option value="subscribed">Suscritos</option>
          <option value="unsubscribed">De baja</option>
        </SelectInput>
        <SelectInput aria-label="Origen" value={source} onChange={(e) => setSource(e.target.value)} className="w-52">
          <option value="">Todos los orígenes</option>
          {Object.entries(sourceLabel).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </SelectInput>
      </div>

      {truncated && <p className="text-[0.75rem] text-taupe">Mostrando los primeros {items.length} suscriptores; la exportación incluye solo los visibles.</p>}

      <div className="rounded-[3px] border border-line bg-ivory">
        <DataTable
          caption="Suscriptores del newsletter"
          columns={columns}
          rows={visible}
          rowKey={(s) => s.email}
          pageSize={25}
          defaultSort={{ key: "at", dir: "desc" }}
          empty={<EmptyState icon={Mail} title={items.length === 0 ? "Aún no hay suscriptores" : "Sin resultados"} description={items.length === 0 ? "Aparecerán aquí cuando alguien se suscriba desde la tienda." : "Prueba con otro filtro."} />}
        />
      </div>

      <ConfirmDialog
        open={toRemove !== null}
        onOpenChange={(o) => !o && setToRemove(null)}
        title="¿Dar de baja a este suscriptor?"
        description={<>Dejará de recibir campañas. <span className="text-ink">{toRemove?.email}</span></>}
        confirmLabel="Dar de baja"
        destructive
        onConfirm={async () => {
          if (!toRemove) return;
          const r = await unsubscribeSubscriberAction(toRemove.email);
          if (!r.ok) { toast.error(r.message); return false; }
          setItems((l) => l.map((x) => (x.email === toRemove.email ? { ...x, status: "unsubscribed", unsubscribedAt: new Date().toISOString() } : x)));
          toast.success("Suscriptor dado de baja");
          router.refresh();
        }}
      />
    </div>
  );
}
