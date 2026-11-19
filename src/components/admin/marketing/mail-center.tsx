"use client";

import { Eye, FlaskConical, Mail, RefreshCcw, Search, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { previewTemplateAction, sendTemplateTestAction } from "@/app/admin/(panel)/correos/actions";
import { Btn, FormField, Notice, SelectInput, Spinner, TextInput } from "@/components/admin/catalog/kit";
import { Badge } from "@/components/admin/ui/badge";
import { DataTable, type Column } from "@/components/admin/ui/data-table";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { formatDate } from "@/components/admin/ui/format";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/admin/ui/tabs";
import { cn, normalize } from "@/lib/utils";

export type TemplateInfo = { kind: string; label: string; audience: "cliente" | "interno" | "marketing"; description: string };
export type MailLogRow = { id: string; to: string; kind: string; subject?: string; at: string; status: "sent" | "failed" | "blocked"; error?: string };

const audienceTone = { cliente: "info", interno: "neutral", marketing: "gold" } as const;
const statusMeta = { sent: { label: "Enviado", tone: "ok" }, failed: { label: "Fallido", tone: "bad" }, blocked: { label: "Bloqueado (local)", tone: "warn" } } as const;

export function MailCenter({ templates, log, testRecipient, localOnly }: { templates: TemplateInfo[]; log: MailLogRow[]; testRecipient: string; localOnly: boolean }) {
  return (
    <Tabs defaultValue="plantillas">
      <TabsList>
        <TabsTrigger value="plantillas">Plantillas <span className="tnum rounded-[2px] bg-sand px-1.5 text-[0.6875rem] text-taupe">{templates.length}</span></TabsTrigger>
        <TabsTrigger value="historial">Historial de envíos <span className="tnum rounded-[2px] bg-sand px-1.5 text-[0.6875rem] text-taupe">{log.length}</span></TabsTrigger>
      </TabsList>
      <TabsContent value="plantillas">
        <Templates templates={templates} testRecipient={testRecipient} localOnly={localOnly} />
      </TabsContent>
      <TabsContent value="historial">
        <History log={log} templates={templates} testRecipient={testRecipient} />
      </TabsContent>
    </Tabs>
  );
}

function Templates({ templates, testRecipient, localOnly }: { templates: TemplateInfo[]; testRecipient: string; localOnly: boolean }) {
  const router = useRouter();
  const [active, setActive] = useState(templates[0]?.kind ?? "");
  const [result, setResult] = useState<{ kind: string; ok: true; data: { subject: string; html: string; text: string } } | { kind: string; ok: false; error: string } | null>(null);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [view, setView] = useState<"html" | "text">("html");
  const [to, setTo] = useState(testRecipient);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let alive = true;
    previewTemplateAction(active)
      .then((r) => alive && setResult(r.ok ? { kind: active, ok: true, data: r } : { kind: active, ok: false, error: r.message }))
      .catch(() => alive && setResult({ kind: active, ok: false, error: "No pudimos cargar la vista previa." }));
    return () => {
      alive = false;
    };
  }, [active]);

  const fresh = result?.kind === active ? result : null;
  const state: "loading" | "idle" | "error" = !fresh ? "loading" : fresh.ok ? "idle" : "error";
  const data = fresh?.ok ? fresh.data : null;
  const error = fresh && !fresh.ok ? fresh.error : undefined;

  const current = templates.find((t) => t.kind === active);
  const send = async () => {
    setSending(true);
    const r = await sendTemplateTestAction(active, to);
    setSending(false);
    if (!r.ok) return void toast.error(r.message);
    if (r.blocked) toast.error(`Bloqueado en local: ${r.to} no está en la lista permitida`);
    else toast.success(`Prueba enviada a ${r.to}`);
    router.refresh();
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <ul className="space-y-1.5" aria-label="Plantillas de correo">
        {templates.map((t) => (
          <li key={t.kind}>
            <button type="button" aria-current={active === t.kind} onClick={() => setActive(t.kind)} className={cn("w-full rounded-[3px] border p-3 text-left transition-colors", active === t.kind ? "border-ink bg-ivory" : "border-line bg-ivory/60 hover:border-beige")}>
              <span className="flex items-center justify-between gap-2">
                <span className="text-[0.8125rem] font-medium text-ink">{t.label}</span>
                <Badge tone={audienceTone[t.audience]} dot={false}>{t.audience}</Badge>
              </span>
              <span className="mt-1 block text-[0.75rem] leading-snug text-taupe">{t.description}</span>
            </button>
          </li>
        ))}
      </ul>

      <div>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[0.75rem] text-taupe"><Eye aria-hidden className="size-4" /> {current?.label} {state === "loading" && <Spinner className="size-3.5" />}</p>
            {data && <p className="mt-0.5 truncate text-[0.8125rem] text-ink"><span className="text-taupe">Asunto:</span> {data.subject}</p>}
          </div>
          <div className="flex items-center gap-2">
            <div role="group" aria-label="Formato" className="flex rounded-[2px] border border-line p-0.5">
              {(["html", "text"] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn("eyebrow rounded-[2px] px-3 py-1.5 text-[0.5625rem]", view === v ? "bg-ink text-cream" : "text-taupe hover:text-ink")}>{v === "html" ? "HTML" : "Texto plano"}</button>
              ))}
            </div>
            <div role="group" aria-label="Dispositivo" className="flex rounded-[2px] border border-line p-0.5">
              {(["desktop", "mobile"] as const).map((d) => (
                <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} className={cn("eyebrow rounded-[2px] px-3 py-1.5 text-[0.5625rem]", device === d ? "bg-ink text-cream" : "text-taupe hover:text-ink")}>{d === "desktop" ? "Escritorio" : "Móvil"}</button>
              ))}
            </div>
          </div>
        </div>
        {state === "error" && <Notice tone="error" className="mb-3">{error}</Notice>}
        <div className="overflow-hidden rounded-[3px] border border-line bg-sand/50 p-2">
          {view === "html" ? (
            <iframe title={`Vista previa: ${current?.label}`} srcDoc={data?.html ?? ""} sandbox="" className={cn("mx-auto block h-[min(72dvh,52rem)] w-full rounded-[2px] border-0 bg-white transition-[max-width] duration-500 ease-luxe", device === "mobile" ? "max-w-[375px]" : "max-w-full")} />
          ) : (
            <pre data-lenis-prevent className="mx-auto h-[min(72dvh,52rem)] max-w-2xl overflow-auto rounded-[2px] bg-ivory p-5 text-[0.8125rem] leading-relaxed whitespace-pre-wrap text-ink">{data?.text}</pre>
          )}
        </div>
        <form className="mt-4 flex flex-wrap items-end gap-3 rounded-[3px] border border-line bg-ivory p-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <FormField label="Enviar prueba a" htmlFor="tpl-to" className="min-w-64 flex-1" hint={localOnly ? "Entorno local: solo se entrega a direcciones de la lista permitida." : "Usa datos de ejemplo; el asunto lleva «[PRUEBA]»."}>
            <TextInput id="tpl-to" type="email" value={to} onChange={(e) => setTo(e.target.value)} />
          </FormField>
          <Btn type="submit" loading={sending} disabled={!to.includes("@")}><FlaskConical aria-hidden /> Enviar prueba</Btn>
        </form>
      </div>
    </div>
  );
}

function History({ log, templates, testRecipient }: { log: MailLogRow[]; templates: TemplateInfo[]; testRecipient: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const label = useMemo(() => Object.fromEntries(templates.map((t) => [t.kind, t.label])), [templates]);
  const rows = useMemo(() => log.filter((r) => (!q || normalize(`${r.to} ${r.subject ?? ""}`).includes(normalize(q))) && (!status || r.status === status) && (!kind || r.kind === kind)), [log, q, status, kind]);

  const resend = async (r: MailLogRow) => {
    if (!label[r.kind]) return void toast.error("Esta plantilla ya no existe.");
    setBusy(r.id);
    const res = await sendTemplateTestAction(r.kind, testRecipient);
    setBusy(null);
    if (!res.ok) return void toast.error(res.message);
    toast[res.blocked ? "error" : "success"](res.blocked ? "Bloqueado en local" : `Prueba enviada a ${res.to}`);
    router.refresh();
  };

  const columns: Column<MailLogRow>[] = [
    { key: "at", header: "Fecha", sortValue: (r) => r.at, cell: (r) => <span className="whitespace-nowrap text-taupe">{formatDate(r.at, "dateTime")}</span> },
    { key: "to", header: "Para", sortValue: (r) => r.to, cell: (r) => <span className="text-ink">{r.to}</span> },
    { key: "kind", header: "Plantilla", hideBelow: "md", sortValue: (r) => r.kind, cell: (r) => <span className="text-taupe">{label[r.kind] ?? r.kind}</span> },
    { key: "subject", header: "Asunto", hideBelow: "lg", cell: (r) => <span className="line-clamp-1 max-w-72 text-taupe">{r.subject ?? "—"}</span> },
    { key: "status", header: "Estado", sortValue: (r) => r.status, cell: (r) => (<span title={r.error}><Badge tone={statusMeta[r.status].tone}>{statusMeta[r.status].label}</Badge></span>) },
    { key: "actions", header: "", srHeader: "Reenviar prueba", align: "right", cell: (r) => (
      <button type="button" disabled={busy === r.id} onClick={() => resend(r)} className="inline-flex items-center gap-1.5 rounded-[2px] px-2 py-1.5 text-[0.75rem] whitespace-nowrap text-taupe hover:bg-sand hover:text-ink disabled:opacity-50" title={`Reenvía una prueba de «${label[r.kind] ?? r.kind}» a ${testRecipient}`}>
        {busy === r.id ? <Spinner className="size-3.5" /> : <RefreshCcw aria-hidden className="size-3.5" />} Reenviar prueba
      </button>
    ) },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-[3px] border border-line bg-ivory/70 p-3">
        <div className="relative min-w-56 flex-1">
          <Search aria-hidden strokeWidth={1.4} className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-taupe" />
          <TextInput type="search" aria-label="Buscar en el historial" placeholder="Buscar por destinatario o asunto" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        <SelectInput aria-label="Estado" value={status} onChange={(e) => setStatus(e.target.value)} className="w-44">
          <option value="">Todos los estados</option>
          <option value="sent">Enviados</option>
          <option value="failed">Fallidos</option>
          <option value="blocked">Bloqueados (local)</option>
        </SelectInput>
        <SelectInput aria-label="Plantilla" value={kind} onChange={(e) => setKind(e.target.value)} className="w-56">
          <option value="">Todas las plantillas</option>
          {templates.map((t) => <option key={t.kind} value={t.kind}>{t.label}</option>)}
        </SelectInput>
      </div>
      <div className="rounded-[3px] border border-line bg-ivory">
        <DataTable caption="Historial de correos" columns={columns} rows={rows} rowKey={(r) => r.id} pageSize={25} defaultSort={{ key: "at", dir: "desc" }}
          empty={<EmptyState icon={Mail} title={log.length === 0 ? "Aún no se han enviado correos" : "Sin resultados"} description={log.length === 0 ? "Cada correo que envíe la tienda quedará registrado aquí." : "Prueba con otro filtro."} action={log.length === 0 ? <Send aria-hidden className="size-4 text-taupe" /> : undefined} />} />
      </div>
      <p className="text-[0.75rem] text-taupe">Se muestran los últimos {log.length} envíos. «Reenviar prueba» manda un ejemplo de esa plantilla a {testRecipient}.</p>
    </div>
  );
}
