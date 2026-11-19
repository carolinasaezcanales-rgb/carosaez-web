"use client";

import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Copy,
  Eye,
  FlaskConical,
  Image as ImageIcon,
  Images,
  Minus,
  MousePointerClick,
  Plus,
  Save,
  Search,
  Send,
  ShoppingBag,
  Trash2,
  Type,
  UploadCloud,
  X,
} from "lucide-react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  campaignStatusAction,
  countRecipientsAction,
  deleteCampaignAction,
  duplicateCampaignAction,
  previewCampaignAction,
  saveCampaignAction,
  scheduleCampaignAction,
  sendCampaignNowAction,
  sendCampaignTestAction,
} from "@/app/admin/(panel)/newsletter/actions";
import { LibraryPicker } from "@/components/admin/catalog/gallery-uploader";
import { Btn, FormField, Notice, Panel, Pill, SelectInput, Spinner, TextArea, TextInput } from "@/components/admin/catalog/kit";
import { MEDIA_ACCEPT } from "@/components/admin/catalog/media-rules";
import { flattenIssues } from "@/components/admin/catalog/product-schema";
import { uploadImage } from "@/components/admin/catalog/upload-client";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import { formatPrice } from "@/lib/format";
import { cn, normalize } from "@/lib/utils";
import { campaignInputSchema, type BlockInput, type CampaignInput, type ProductChoice } from "./campaign-schema";

type Block = BlockInput & { _id: string };
type ProductsBlock = Extract<Block, { type: "products" }>;
let counter = 0;
const nid = () => `b${++counter}`;

export type EditorCampaign = {
  id: string | null;
  status: "draft" | "sending" | "sent" | "failed";
  scheduledAt?: string;
  sentAt?: string;
  stats?: { sent: number; failed: number };
  subject: string;
  preheader: string;
  eyebrow: string;
  headline: string;
  blocks: BlockInput[];
};

const blockMeta = {
  text: { label: "Texto", icon: Type },
  image: { label: "Imagen", icon: ImageIcon },
  button: { label: "Botón", icon: MousePointerClick },
  products: { label: "Productos", icon: ShoppingBag },
  divider: { label: "Separador", icon: Minus },
} as const;

const newBlock = (type: BlockInput["type"]): Block => {
  switch (type) {
    case "text":
      return { _id: nid(), type, heading: "", body: "", align: "center" };
    case "image":
      return { _id: nid(), type, src: "", alt: "", href: "" };
    case "button":
      return { _id: nid(), type, label: "Ver las joyas", href: "/joyas", variant: "primary" };
    case "products":
      return { _id: nid(), type, title: "Las favoritas de la semana", items: [] };
    case "divider":
      return { _id: nid(), type };
  }
};

export function CampaignEditor({
  initial,
  products,
  testRecipient,
}: {
  initial: EditorCampaign;
  products: ProductChoice[];
  testRecipient: string;
}) {
  const router = useRouter();
  const [id, setId] = useState(initial.id);
  const [subject, setSubject] = useState(initial.subject);
  const [preheader, setPreheader] = useState(initial.preheader);
  const [eyebrow, setEyebrow] = useState(initial.eyebrow);
  const [headline, setHeadline] = useState(initial.headline);
  const [blocks, setBlocks] = useState<Block[]>(() => initial.blocks.map((b) => ({ ...b, _id: nid() })));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState(initial.status);
  const [scheduledAt, setScheduledAt] = useState(initial.scheduledAt);
  const [stats, setStats] = useState(initial.stats);
  const [dirty, setDirty] = useState(false);
  const readOnly = status === "sent" || status === "sending";

  const content = useCallback(
    (): CampaignInput => ({
      subject,
      preheader: preheader || undefined,
      eyebrow: eyebrow || undefined,
      headline: headline || undefined,
      blocks: blocks.map(({ _id: _drop, ...b }) => b) as BlockInput[],
    }),
    [subject, preheader, eyebrow, headline, blocks],
  );

  const touch = () => setDirty(true);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const updateBlock = (bid: string, patch: Partial<BlockInput>) => {
    setBlocks((l) => l.map((b) => (b._id === bid ? ({ ...b, ...patch } as Block) : b)));
    touch();
  };
  const moveBlock = (i: number, to: number) => {
    if (to < 0 || to >= blocks.length) return;
    setBlocks((l) => {
      const n = [...l];
      const [m] = n.splice(i, 1);
      n.splice(to, 0, m);
      return n;
    });
    touch();
  };

  const validate = () => {
    const parsed = campaignInputSchema.safeParse(content());
    if (!parsed.success) {
      setErrors(flattenIssues(parsed.error));
      toast.error("Revisa los campos marcados.");
      return false;
    }
    setErrors({});
    return true;
  };

  const save = (): Promise<string | null> =>
    new Promise((resolve) => {
      if (!validate()) return resolve(null);
      startTransition(async () => {
        const res = await saveCampaignAction(id, content());
        if (!res.ok) {
          setErrors(res.errors ?? {});
          toast.error(res.message);
          return resolve(null);
        }
        setId(res.id);
        setDirty(false);
        toast.success("Borrador guardado");
        if (!id) router.replace(`/admin/newsletter/campanas/${res.id}`);
        resolve(res.id);
      });
    });

  // Vista previa en vivo
  const [html, setHtml] = useState("");
  const [previewState, setPreviewState] = useState<"idle" | "loading" | "error">("loading");
  const [previewError, setPreviewError] = useState<string>();
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const seq = useRef(0);
  useEffect(() => {
    const mine = ++seq.current;
    const t = setTimeout(async () => {
      setPreviewState("loading");
      try {
        const res = await previewCampaignAction(content());
        if (mine !== seq.current) return;
        if (res.ok) {
          setHtml(res.html);
          setPreviewState("idle");
        } else {
          setPreviewError(res.message);
          setPreviewState("error");
        }
      } catch {
        if (mine === seq.current) {
          setPreviewError("No pudimos generar la vista previa.");
          setPreviewState("error");
        }
      }
    }, 450);
    return () => clearTimeout(t);
  }, [content]);

  // Prueba
  const [testOpen, setTestOpen] = useState(false);
  const [testTo, setTestTo] = useState(testRecipient);
  const [testBusy, setTestBusy] = useState(false);
  const sendTest = async () => {
    if (!validate()) return setTestOpen(false);
    setTestBusy(true);
    const res = await sendCampaignTestAction(content(), testTo);
    setTestBusy(false);
    if (!res.ok) return void toast.error(res.message);
    setTestOpen(false);
    if (res.blocked) toast.error(`Prueba bloqueada en local: ${res.to} no está en la lista permitida`);
    else toast.success(`Prueba enviada a ${res.to}`);
  };

  // Programar
  const [schedOpen, setSchedOpen] = useState(false);
  const [schedValue, setSchedValue] = useState("");
  const [schedBusy, setSchedBusy] = useState(false);
  const schedule = async (clear = false) => {
    const cid = id ?? (await save());
    if (!cid) return;
    let iso: string | null = null;
    if (!clear) {
      if (!schedValue) return void toast.error("Elige fecha y hora.");
      iso = new Date(schedValue).toISOString();
    }
    setSchedBusy(true);
    const res = await scheduleCampaignAction(cid, iso);
    setSchedBusy(false);
    if (!res.ok) return void toast.error(res.message);
    setScheduledAt(iso ?? undefined);
    setSchedOpen(false);
    toast.success(iso ? "Campaña programada" : "Programación quitada");
  };

  // Enviar ahora
  const [sendOpen, setSendOpen] = useState(false);
  const [recipients, setRecipients] = useState<{ count: number; localOnly: boolean; allowed: string[] } | null>(null);
  const [sending, setSending] = useState<{ total: number; startedAt: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const openSend = async () => {
    if (!validate()) return;
    const cid = dirty || !id ? await save() : id;
    if (!cid) return;
    const r = await countRecipientsAction();
    if (!r.ok) return void toast.error(r.message);
    if (r.count === 0) return void toast.error("Aún no hay suscriptores activos a quienes enviar. Agrega o espera suscripciones.");
    setRecipients({ count: r.count, localOnly: r.localOnly, allowed: r.allowed });
    setSendOpen(true);
  };

  const confirmSend = async () => {
    if (!id || !recipients) return false;
    const res = await sendCampaignNowAction(id, recipients.count);
    if (!res.ok) {
      toast.error(res.message);
      return false;
    }
    setStatus("sending");
    setSending({ total: res.recipients, startedAt: performance.now() });
    return true;
  };

  useEffect(() => {
    if (!sending || !id) return;
    const tick = setInterval(() => setElapsed(Math.round((performance.now() - sending.startedAt) / 1000)), 500);
    const poll = setInterval(async () => {
      const r = await campaignStatusAction(id);
      if (r.ok && r.status !== "sending") {
        setStatus(r.status);
        setStats(r.stats);
        setSending(null);
        if (r.status === "sent") toast.success("Campaña enviada");
        else toast.error("El envío terminó con errores");
        router.refresh();
      }
    }, 2000);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [sending, id, router]);

  const [delOpen, setDelOpen] = useState(false);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [productFor, setProductFor] = useState<string | null>(null);
  const productBlock = blocks.find((b) => b._id === productFor) as ProductsBlock | undefined;

  const err = (p: string) => errors[p];
  const statusPill =
    status === "sent" ? (
      <Pill tone="green">Enviada</Pill>
    ) : status === "sending" ? (
      <Pill tone="gold">Enviando…</Pill>
    ) : status === "failed" ? (
      <Pill tone="red">Con errores</Pill>
    ) : scheduledAt ? (
      <Pill tone="gold">Programada</Pill>
    ) : (
      <Pill tone="amber">Borrador</Pill>
    );

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow mb-2 text-[0.625rem] text-bronze">Newsletter · Campaña</p>
          <h1 className="font-serif text-[1.75rem] leading-tight text-ink md:text-[2rem]">{subject.trim() || "Campaña nueva"}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[0.8125rem] text-taupe">
            {statusPill}
            {scheduledAt && status === "draft" && (
              <span>
                Se enviará el {new Date(scheduledAt).toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santiago" })}
              </span>
            )}
            {stats && (
              <span>
                {stats.sent} enviados · {stats.failed} fallidos
              </span>
            )}
            {dirty && <Pill tone="gold">Cambios sin guardar</Pill>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {id && (
            <Btn
              variant="ghost"
              onClick={async () => {
                const r = await duplicateCampaignAction(id);
                if (r.ok) {
                  toast.success("Copia creada");
                  router.push(`/admin/newsletter/campanas/${r.id}`);
                } else toast.error(r.message);
              }}
            >
              <Copy aria-hidden /> Duplicar
            </Btn>
          )}
          {id && !readOnly && (
            <Btn variant="ghost" onClick={() => setDelOpen(true)}>
              <Trash2 aria-hidden /> Borrar
            </Btn>
          )}
          {!readOnly && (
            <>
              <Btn variant="outline" onClick={() => setTestOpen(true)}>
                <FlaskConical aria-hidden /> Enviar prueba
              </Btn>
              <Btn variant="outline" onClick={() => setSchedOpen(true)}>
                <CalendarClock aria-hidden /> Programar
              </Btn>
              <Btn variant="outline" onClick={save} loading={pending} disabled={!dirty && !!id}>
                <Save aria-hidden /> Guardar
              </Btn>
              <Btn onClick={openSend} disabled={pending}>
                <Send aria-hidden /> Enviar a la lista
              </Btn>
            </>
          )}
        </div>
      </div>

      {status === "sending" && (
        <Panel className="mb-5" title="Enviando campaña…">
          <div
            role="progressbar"
            aria-label="Progreso del envío"
            aria-valuetext={sending ? `Enviando a ${sending.total} suscripciones` : "Enviando"}
            className="h-1.5 overflow-hidden rounded-full bg-sand"
          >
            <div className="h-full w-full animate-pulse rounded-full bg-gold-deep" />
          </div>
          <p className="mt-3 text-[0.8125rem] text-taupe">
            {sending ? `${sending.total} destinatarias · ritmo de 12 por segundo (≈ ${Math.max(1, Math.ceil(sending.total / 12))} s) · transcurridos ${elapsed} s. ` : ""}
            Puedes salir de esta página: el envío continúa en el servidor.
          </p>
        </Panel>
      )}
      {status === "sent" && (
        <Notice tone="success" className="mb-5" title="Campaña enviada">
          {stats ? `${stats.sent} correos enviados y ${stats.failed} fallidos.` : "Envío completado."} Ya no admite cambios; duplícala para crear otra.
        </Notice>
      )}
      {status === "failed" && (
        <Notice tone="error" className="mb-5" title="El envío falló">
          {stats ? `${stats.sent} enviados y ${stats.failed} fallidos antes del error. ` : ""}Revisa el registro de correos y vuelve a intentarlo.
        </Notice>
      )}
      {Object.keys(errors).length > 0 && (
        <Notice tone="error" className="mb-5" onDismiss={() => setErrors({})}>
          Revisa los campos marcados antes de continuar.
        </Notice>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]">
        <div className={cn("space-y-5", readOnly && "pointer-events-none opacity-70")} aria-disabled={readOnly}>
          <Panel title="Asunto y encabezado">
            <div className="grid gap-4">
              <FormField
                label="Asunto"
                htmlFor="c-subject"
                required
                error={err("subject")}
                aside={<span className="text-[0.6875rem] text-taupe tabular-nums">{subject.length}/150</span>}
              >
                <TextInput
                  id="c-subject"
                  value={subject}
                  aria-invalid={!!err("subject")}
                  maxLength={150}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    touch();
                  }}
                  placeholder="Nueva colección Luz: destellos para tu día a día"
                />
              </FormField>
              <FormField label="Texto de vista previa (preheader)" htmlFor="c-pre" error={err("preheader")} hint="Lo que se lee junto al asunto en la bandeja de entrada.">
                <TextInput
                  id="c-pre"
                  value={preheader}
                  maxLength={150}
                  onChange={(e) => {
                    setPreheader(e.target.value);
                    touch();
                  }}
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Etiqueta superior" htmlFor="c-eyebrow" error={err("eyebrow")}>
                  <TextInput
                    id="c-eyebrow"
                    value={eyebrow}
                    maxLength={60}
                    onChange={(e) => {
                      setEyebrow(e.target.value);
                      touch();
                    }}
                    placeholder="Colección Luz"
                  />
                </FormField>
                <FormField label="Titular" htmlFor="c-headline" error={err("headline")} hint="Usa *asteriscos* para la cursiva de acento.">
                  <TextInput
                    id="c-headline"
                    value={headline}
                    maxLength={140}
                    onChange={(e) => {
                      setHeadline(e.target.value);
                      touch();
                    }}
                    placeholder="Destellos que *te acompañan*"
                  />
                </FormField>
              </div>
            </div>
          </Panel>

          {err("blocks") && (
            <p role="alert" className="text-[0.75rem] text-(--adm-bad)">
              {err("blocks")}
            </p>
          )}
          {blocks.map((b, i) => {
            const meta = blockMeta[b.type];
            const Icon = meta.icon;
            return (
              <Panel
                key={b._id}
                title={`${i + 1}. ${meta.label}`}
                actions={
                  <span className="flex items-center gap-0.5">
                    <Icon aria-hidden strokeWidth={1.3} className="mr-2 size-4 text-taupe" />
                    <button type="button" aria-label="Subir bloque" disabled={i === 0} onClick={() => moveBlock(i, i - 1)} className="grid size-8 place-items-center rounded-[2px] text-taupe hover:bg-sand disabled:opacity-30">
                      <ArrowUp aria-hidden className="size-4" />
                    </button>
                    <button type="button" aria-label="Bajar bloque" disabled={i === blocks.length - 1} onClick={() => moveBlock(i, i + 1)} className="grid size-8 place-items-center rounded-[2px] text-taupe hover:bg-sand disabled:opacity-30">
                      <ArrowDown aria-hidden className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Quitar bloque ${i + 1}`}
                      onClick={() => {
                        setBlocks((l) => l.filter((x) => x._id !== b._id));
                        touch();
                      }}
                      className="grid size-8 place-items-center rounded-[2px] text-taupe hover:bg-sand hover:text-(--adm-bad)"
                    >
                      <Trash2 aria-hidden className="size-4" />
                    </button>
                  </span>
                }
              >
                {b.type === "text" && (
                  <div className="grid gap-4">
                    <FormField label="Título (opcional)" htmlFor={`${b._id}-h`} error={err(`blocks.${i}.heading`)}>
                      <TextInput id={`${b._id}-h`} value={b.heading ?? ""} maxLength={140} onChange={(e) => updateBlock(b._id, { heading: e.target.value })} />
                    </FormField>
                    <FormField label="Texto" htmlFor={`${b._id}-b`} required error={err(`blocks.${i}.body`)} hint="Los saltos de línea se respetan.">
                      <TextArea id={`${b._id}-b`} rows={5} value={b.body} aria-invalid={!!err(`blocks.${i}.body`)} onChange={(e) => updateBlock(b._id, { body: e.target.value })} />
                    </FormField>
                    <FormField label="Alineación" htmlFor={`${b._id}-a`}>
                      <SelectInput id={`${b._id}-a`} value={b.align ?? "center"} onChange={(e) => updateBlock(b._id, { align: e.target.value as "left" | "center" })} className="max-w-48">
                        <option value="center">Centrado</option>
                        <option value="left">A la izquierda</option>
                      </SelectInput>
                    </FormField>
                  </div>
                )}
                {b.type === "image" && (
                  <div className="grid gap-4">
                    <ImageField value={b.src} error={err(`blocks.${i}.src`)} onChange={(src) => updateBlock(b._id, { src })} onLibrary={() => setPickerFor(b._id)} />
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField label="Texto alternativo" htmlFor={`${b._id}-alt`} error={err(`blocks.${i}.alt`)}>
                        <TextInput id={`${b._id}-alt`} value={b.alt ?? ""} maxLength={160} onChange={(e) => updateBlock(b._id, { alt: e.target.value })} />
                      </FormField>
                      <FormField label="Enlace (opcional)" htmlFor={`${b._id}-href`} error={err(`blocks.${i}.href`)}>
                        <TextInput id={`${b._id}-href`} value={b.href ?? ""} placeholder="/colecciones/luz" onChange={(e) => updateBlock(b._id, { href: e.target.value })} />
                      </FormField>
                    </div>
                  </div>
                )}
                {b.type === "button" && (
                  <div className="grid gap-4 sm:grid-cols-[1fr_1fr_10rem]">
                    <FormField label="Texto" htmlFor={`${b._id}-l`} required error={err(`blocks.${i}.label`)}>
                      <TextInput id={`${b._id}-l`} value={b.label} maxLength={40} onChange={(e) => updateBlock(b._id, { label: e.target.value })} />
                    </FormField>
                    <FormField label="Enlace" htmlFor={`${b._id}-u`} required error={err(`blocks.${i}.href`)}>
                      <TextInput id={`${b._id}-u`} value={b.href} placeholder="/joyas" onChange={(e) => updateBlock(b._id, { href: e.target.value })} />
                    </FormField>
                    <FormField label="Estilo" htmlFor={`${b._id}-v`}>
                      <SelectInput id={`${b._id}-v`} value={b.variant ?? "primary"} onChange={(e) => updateBlock(b._id, { variant: e.target.value as "primary" | "gold" | "outline" })}>
                        <option value="primary">Oscuro</option>
                        <option value="gold">Dorado</option>
                        <option value="outline">Contorno</option>
                      </SelectInput>
                    </FormField>
                  </div>
                )}
                {b.type === "products" && (
                  <div className="grid gap-4">
                    <FormField label="Título de la sección" htmlFor={`${b._id}-t`} error={err(`blocks.${i}.title`)}>
                      <TextInput id={`${b._id}-t`} value={b.title ?? ""} maxLength={120} onChange={(e) => updateBlock(b._id, { title: e.target.value })} />
                    </FormField>
                    {err(`blocks.${i}.items`) && (
                      <p role="alert" className="text-[0.75rem] text-(--adm-bad)">
                        {err(`blocks.${i}.items`)}
                      </p>
                    )}
                    {b.items.length > 0 && (
                      <ul className="grid gap-2">
                        {b.items.map((it, k) => (
                          <li key={`${it.href}-${k}`} className="flex items-center gap-3 rounded-[2px] border border-line bg-cream/50 p-2">
                            <span className="size-12 shrink-0 overflow-hidden rounded-[2px] bg-sand">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              {it.image && <img src={it.image} alt="" className="size-full object-cover" />}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[0.8125rem] text-ink">{it.name}</span>
                              <span className="text-[0.75rem] text-taupe">{formatPrice(it.price)}</span>
                            </span>
                            <button type="button" aria-label={`Quitar ${it.name}`} onClick={() => updateBlock(b._id, { items: b.items.filter((_, j) => j !== k) })} className="grid size-8 place-items-center rounded-[2px] text-taupe hover:bg-sand">
                              <X aria-hidden className="size-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div>
                      <Btn variant="outline" size="sm" onClick={() => setProductFor(b._id)} disabled={b.items.length >= 8}>
                        <Plus aria-hidden /> Elegir productos
                      </Btn>
                    </div>
                  </div>
                )}
                {b.type === "divider" && <p className="text-[0.8125rem] text-taupe">Un filete fino con la estrella de la marca.</p>}
              </Panel>
            );
          })}

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2 rounded-[3px] border border-dashed border-beige p-4">
              <span className="eyebrow mr-2 text-[0.5625rem] text-taupe">Agregar bloque</span>
              {(Object.keys(blockMeta) as BlockInput["type"][]).map((t) => {
                const Icon = blockMeta[t].icon;
                return (
                  <Btn
                    key={t}
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setBlocks((l) => [...l, newBlock(t)]);
                      touch();
                    }}
                  >
                    <Icon aria-hidden /> {blockMeta[t].label}
                  </Btn>
                );
              })}
            </div>
          )}
        </div>

        <aside className="xl:sticky xl:top-20">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-[0.75rem] text-taupe">
              <Eye aria-hidden className="size-4" /> Vista previa en vivo {previewState === "loading" && <Spinner className="size-3.5" />}
            </p>
            <div role="group" aria-label="Dispositivo" className="flex rounded-[2px] border border-line p-0.5">
              {(["desktop", "mobile"] as const).map((d) => (
                <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} className={cn("eyebrow rounded-[2px] px-3 py-1.5 text-[0.5625rem]", device === d ? "bg-ink text-cream" : "text-taupe hover:text-ink")}>
                  {d === "desktop" ? "Escritorio" : "Móvil"}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-hidden rounded-[3px] border border-line bg-sand/50 p-2">
            {previewState === "error" && (
              <Notice tone="warn" className="mb-2">
                {previewError}
              </Notice>
            )}
            <iframe
              title="Vista previa del correo"
              srcDoc={html}
              sandbox=""
              className={cn("mx-auto block h-[min(75dvh,56rem)] w-full rounded-[2px] border-0 bg-white transition-[max-width] duration-500 ease-luxe", device === "mobile" ? "max-w-[375px]" : "max-w-full")}
            />
          </div>
          <p className="mt-2 text-[0.75rem] text-taupe">Render real de la plantilla de correo. Las imágenes locales pueden verse distinto en el correo final.</p>
        </aside>
      </div>

      {/* Prueba */}
      <Dialog.Root open={testOpen} onOpenChange={setTestOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="adm-overlay fixed inset-0 z-[80] bg-ink/40 backdrop-blur-[2px]" />
          <Dialog.Content className="adm-pop fixed top-1/2 left-1/2 z-[81] w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-[3px] border border-line bg-ivory p-6 shadow-2xl">
            <Dialog.Title className="font-serif text-[1.25rem] text-ink">Enviar una prueba</Dialog.Title>
            <Dialog.Description className="mt-1 text-[0.8125rem] text-taupe">Se envía solo a esta dirección, con «[PRUEBA]» en el asunto. No toca tu lista.</Dialog.Description>
            <FormField label="Correo de prueba" htmlFor="test-to" className="mt-4">
              <TextInput id="test-to" type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} autoFocus />
            </FormField>
            <div className="mt-6 flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setTestOpen(false)}>
                Cancelar
              </Btn>
              <Btn onClick={sendTest} loading={testBusy}>
                <Send aria-hidden /> Enviar prueba
              </Btn>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Programar */}
      <Dialog.Root open={schedOpen} onOpenChange={setSchedOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="adm-overlay fixed inset-0 z-[80] bg-ink/40 backdrop-blur-[2px]" />
          <Dialog.Content className="adm-pop fixed top-1/2 left-1/2 z-[81] w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-[3px] border border-line bg-ivory p-6 shadow-2xl">
            <Dialog.Title className="font-serif text-[1.25rem] text-ink">Programar envío</Dialog.Title>
            <Dialog.Description className="mt-1 text-[0.8125rem] text-taupe">La campaña se enviará a toda la lista a la hora elegida (hora de tu dispositivo).</Dialog.Description>
            <Notice tone="info" className="mt-4">
              El envío programado lo ejecuta el planificador del servidor, que debe llamar cada pocos minutos a{" "}
              <code className="text-[0.75rem]">/api/admin/campanas/programadas</code>. Si aún no está configurado, usa «Enviar a la lista».
            </Notice>
            <FormField label="Fecha y hora" htmlFor="sched" className="mt-4">
              <TextInput id="sched" type="datetime-local" value={schedValue} onChange={(e) => setSchedValue(e.target.value)} />
            </FormField>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              {scheduledAt && (
                <Btn variant="ghost" onClick={() => schedule(true)} loading={schedBusy}>
                  Quitar programación
                </Btn>
              )}
              <Btn variant="ghost" onClick={() => setSchedOpen(false)}>
                Cancelar
              </Btn>
              <Btn onClick={() => schedule(false)} loading={schedBusy}>
                Programar
              </Btn>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Enviar ahora */}
      <ConfirmDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        title="¿Enviar a toda la lista?"
        confirmLabel={recipients ? `Enviar a ${recipients.count}` : "Enviar"}
        description={
          recipients && (
            <div className="space-y-2">
              <p>
                «{subject}» se enviará ahora a <strong className="text-ink">{recipients.count}</strong>{" "}
                {recipients.count === 1 ? "suscripción activa" : "suscripciones activas"}. No se puede deshacer.
              </p>
              {recipients.localOnly && (
                <p className="rounded-[2px] bg-sand px-3 py-2 text-ink">
                  Entorno local: solo llegará a {recipients.allowed.join(", ") || "nadie"}; el resto queda bloqueado por seguridad.
                </p>
              )}
              <p>Antes de confirmar, asegúrate de haber enviado una prueba.</p>
            </div>
          )
        }
        onConfirm={confirmSend}
      />

      <ConfirmDialog
        open={delOpen}
        onOpenChange={setDelOpen}
        title="¿Borrar esta campaña?"
        description="Se elimina el borrador. Esta acción no se puede deshacer."
        confirmLabel="Borrar"
        destructive
        onConfirm={async () => {
          if (!id) return;
          const r = await deleteCampaignAction(id);
          if (!r.ok) {
            toast.error(r.message);
            return false;
          }
          setDirty(false);
          toast.success("Campaña borrada");
          router.push("/admin/newsletter");
        }}
      />

      <LibraryPicker
        open={pickerFor !== null}
        onOpenChange={(o) => !o && setPickerFor(null)}
        taken={[]}
        room={1}
        onPick={(items) => {
          if (pickerFor && items[0]) updateBlock(pickerFor, { src: items[0].url, alt: items[0].alt ?? "" } as Partial<BlockInput>);
        }}
      />
      <ProductPicker
        open={productFor !== null}
        onOpenChange={(o) => !o && setProductFor(null)}
        products={products}
        taken={productBlock?.items.map((i) => i.href ?? "") ?? []}
        room={8 - (productBlock?.items.length ?? 0)}
        onPick={(picked) => {
          if (!productBlock) return;
          updateBlock(productBlock._id, {
            items: [
              ...productBlock.items,
              ...picked.map((p) => ({ name: p.name, price: p.price, compareAtPrice: p.compareAtPrice, image: p.image, href: `/joyas/${p.slug}`, subtitle: p.subtitle })),
            ],
          } as Partial<BlockInput>);
        }}
      />
    </div>
  );
}

function ImageField({ value, onChange, onLibrary, error }: { value: string; onChange: (v: string) => void; onLibrary: () => void; error?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-[2px] border border-line bg-sand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {value ? <img src={value} alt="" className="size-full object-cover" /> : <ImageIcon aria-hidden strokeWidth={1.1} className="size-6 text-taupe" />}
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <TextInput aria-label="URL de la imagen" aria-invalid={!!error} value={value} placeholder="https://… o sube una imagen" onChange={(e) => onChange(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <input
              ref={ref}
              type="file"
              accept={MEDIA_ACCEPT}
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                setBusy(true);
                try {
                  const m = await uploadImage(f);
                  onChange(m.url);
                  toast.success("Imagen subida");
                } catch (er) {
                  toast.error(er instanceof Error ? er.message : "No se pudo subir");
                } finally {
                  setBusy(false);
                }
              }}
            />
            <Btn variant="outline" size="sm" loading={busy} onClick={() => ref.current?.click()}>
              <UploadCloud aria-hidden /> Subir
            </Btn>
            <Btn variant="ghost" size="sm" onClick={onLibrary}>
              <Images aria-hidden /> Biblioteca
            </Btn>
          </div>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-[0.75rem] text-(--adm-bad)">
          {error}
        </p>
      )}
    </div>
  );
}

type ProductPickerProps = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  products: ProductChoice[];
  taken: string[];
  room: number;
  onPick: (p: ProductChoice[]) => void;
};

/** Se monta solo mientras está abierto: cada apertura empieza sin búsqueda ni selección. */
function ProductPicker(props: ProductPickerProps) {
  return props.open ? <ProductPickerInner {...props} /> : null;
}

function ProductPickerInner({ open, onOpenChange, products, taken, room, onPick }: ProductPickerProps) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const list = products.filter((p) => !q || normalize(p.name).includes(normalize(q)));
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="adm-overlay fixed inset-0 z-[80] bg-ink/40 backdrop-blur-[2px]" />
        <Dialog.Content className="adm-pop fixed top-1/2 left-1/2 z-[81] flex max-h-[85dvh] w-[min(94vw,40rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[3px] border border-line bg-ivory shadow-2xl">
          <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <Dialog.Title className="font-serif text-[1.25rem] text-ink">Elegir productos</Dialog.Title>
              <Dialog.Description className="text-[0.75rem] text-taupe">Del catálogo activo. Hasta {room} más.</Dialog.Description>
            </div>
            <Dialog.Close aria-label="Cerrar" className="grid size-8 place-items-center rounded-full hover:bg-sand">
              <X aria-hidden className="size-4" />
            </Dialog.Close>
          </header>
          <div className="border-b border-line px-5 py-3">
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-taupe" />
              <TextInput type="search" aria-label="Buscar producto" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
            </div>
          </div>
          <ul data-lenis-prevent className="flex-1 divide-y divide-line/70 overflow-y-auto">
            {list.length === 0 && <li className="px-5 py-8 text-center text-[0.8125rem] text-taupe">Sin resultados.</li>}
            {list.map((p) => {
              const href = `/joyas/${p.slug}`;
              const already = taken.includes(href);
              const on = sel.includes(p.slug);
              return (
                <li key={p.slug}>
                  <label className={cn("flex cursor-pointer items-center gap-3 px-5 py-2.5 hover:bg-sand/40", already && "cursor-not-allowed opacity-45")}>
                    <input
                      type="checkbox"
                      disabled={already || (!on && sel.length >= room)}
                      checked={on || already}
                      onChange={() => setSel((s) => (on ? s.filter((x) => x !== p.slug) : [...s, p.slug]))}
                      className="size-4 accent-[var(--color-bronze)]"
                    />
                    <span className="size-11 shrink-0 overflow-hidden rounded-[2px] bg-sand">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.image && <img src={p.image} alt="" loading="lazy" className="size-full object-cover" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.8125rem] text-ink">{p.name}</span>
                      <span className="text-[0.75rem] text-taupe">{p.subtitle}</span>
                    </span>
                    <span className="text-[0.8125rem] text-ink tabular-nums">{formatPrice(p.price)}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <footer className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
            <span className="text-[0.75rem] text-taupe">{sel.length} seleccionado(s)</span>
            <div className="flex gap-2">
              <Btn variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
                Cancelar
              </Btn>
              <Btn
                size="sm"
                disabled={sel.length === 0}
                onClick={() => {
                  onPick(products.filter((p) => sel.includes(p.slug)));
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
