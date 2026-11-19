"use client";

import { CheckCircle2, CircleAlert, CircleSlash, Plus, Save, Trash2, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { saveSettingsAction, testCarriersAction } from "@/app/admin/(panel)/ajustes/actions";
import { regions } from "@/lib/chile";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { StoreSettings } from "@/server/types";
import { Btn, FormField, Notice, Panel, TextInput, Toggle } from "./kit";
import { flattenIssues } from "./product-schema";
import { ChilexpressSettings } from "./chilexpress-settings";
import { settingsInputSchema, type IntegrationStatus, type SettingsInput } from "./settings-schema";

type Form = {
  storeName: string; contactEmail: string; whatsapp: string; phone: string; address: string; announcement: string;
  freeShippingThreshold: string; flatShippingPrice: string; lowStockThreshold: string; gs1Prefix: string;
  zones: { id: string; name: string; price: string; regions: string[] }[];
  carriers: StoreSettings["carriers"];
  pack: { weightGrams: string; l: string; w: string; h: string };
  bank: { bank: string; accountType: string; accountNumber: string; holderName: string; holderRut: string; email: string };
  ship: { autoLabel: boolean; senderName: string; senderPhone: string; senderEmail: string; senderAddress: string; closeHour: string };
};

const toForm = (s: StoreSettings): Form => ({
  storeName: s.storeName, contactEmail: s.contactEmail, whatsapp: s.whatsapp, phone: s.phone ?? "", address: s.address ?? "", announcement: s.announcement ?? "",
  freeShippingThreshold: String(s.freeShippingThreshold), flatShippingPrice: s.flatShippingPrice == null ? "" : String(s.flatShippingPrice), lowStockThreshold: String(s.lowStockThreshold), gs1Prefix: s.gs1Prefix ?? "",
  zones: s.fallbackShipping.map((z) => ({ id: z.id, name: z.name, price: String(z.price), regions: z.regions ?? [] })),
  carriers: s.carriers,
  pack: { weightGrams: String(s.packaging.weightGrams), l: String(s.packaging.l), w: String(s.packaging.w), h: String(s.packaging.h) },
  bank: { bank: s.bankTransfer?.bank ?? "", accountType: s.bankTransfer?.accountType ?? "", accountNumber: s.bankTransfer?.accountNumber ?? "", holderName: s.bankTransfer?.holderName ?? "", holderRut: s.bankTransfer?.holderRut ?? "", email: s.bankTransfer?.email ?? "" },
  ship: {
    autoLabel: s.shipping?.autoLabel ?? true, senderName: s.shipping?.senderName ?? "", senderPhone: s.shipping?.senderPhone ?? "",
    senderEmail: s.shipping?.senderEmail ?? "", senderAddress: s.shipping?.senderAddress ?? "",
    closeHour: s.shipping?.certificateCloseHour == null ? "" : String(s.shipping.certificateCloseHour),
  },
});

const n = (v: string) => (v.trim() === "" ? Number.NaN : Number(v.replace(",", ".")));
const toInput = (f: Form): SettingsInput => ({
  storeName: f.storeName, contactEmail: f.contactEmail, whatsapp: f.whatsapp.replace(/[\s+()-]/g, ""), phone: f.phone, address: f.address, announcement: f.announcement,
  freeShippingThreshold: n(f.freeShippingThreshold), flatShippingPrice: f.flatShippingPrice.trim() === "" ? null : n(f.flatShippingPrice), lowStockThreshold: n(f.lowStockThreshold), gs1Prefix: f.gs1Prefix,
  fallbackShipping: f.zones.map((z) => ({ id: z.id, name: z.name, price: n(z.price), regions: z.regions })),
  carriers: f.carriers,
  packaging: { weightGrams: n(f.pack.weightGrams), l: n(f.pack.l), w: n(f.pack.w), h: n(f.pack.h) },
  bankTransfer: f.bank,
  shipping: {
    autoLabel: f.ship.autoLabel, senderName: f.ship.senderName, senderPhone: f.ship.senderPhone, senderEmail: f.ship.senderEmail,
    senderAddress: f.ship.senderAddress, certificateCloseHour: f.ship.closeHour === "" ? null : Number(f.ship.closeHour),
  },
});

const stateIcon = { ok: CheckCircle2, warn: CircleAlert, off: CircleSlash } as const;
const stateCls = { ok: "text-(--adm-ok)", warn: "text-(--adm-warn)", off: "text-taupe" } as const;

export function SettingsForm({ settings, integrations, children }: { settings: StoreSettings; integrations: IntegrationStatus[]; children?: React.ReactNode }) {
  const router = useRouter();
  const [form, setForm] = useState(() => toForm(settings));
  const [baseline, setBaseline] = useState(() => JSON.stringify(toForm(settings)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const dirty = JSON.stringify(form) !== baseline;
  const err = (p: string) => errors[p];

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => { const { [k as string]: _d, ...rest } = e; return rest; }); };
  const upZone = (i: number, patch: Partial<Form["zones"][number]>) => setForm((f) => ({ ...f, zones: f.zones.map((z, j) => (j === i ? { ...z, ...patch } : z)) }));
  const digits = (v: string) => v.replace(/[^\d]/g, "");

  const save = () => {
    const input = toInput(form);
    const parsed = settingsInputSchema.safeParse(input);
    if (!parsed.success) { setErrors(flattenIssues(parsed.error)); toast.error("Revisa los campos marcados."); return; }
    startTransition(async () => {
      const res = await saveSettingsAction(input);
      if (!res.ok) { setErrors(res.errors ?? {}); toast.error(res.message); return; }
      setErrors({}); setBaseline(JSON.stringify(form)); toast.success("Ajustes guardados"); router.refresh();
    });
  };

  const [testing, setTesting] = useState(false);
  const [carrierResult, setCarrierResult] = useState<Record<string, { ok: boolean; detail: string; ms: number }> | null>(null);
  const testCarriers = async () => {
    setTesting(true);
    const r = await testCarriersAction();
    setTesting(false);
    if (r.ok) setCarrierResult(r.results); else toast.error(r.message);
  };

  return (
    <div className="space-y-5 pb-20">
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title="Datos de la tienda" description="Se usan en correos, contacto y pie de página.">
          <div className="grid gap-4">
            <FormField label="Nombre de la tienda" htmlFor="s-name" required error={err("storeName")}><TextInput id="s-name" value={form.storeName} aria-invalid={!!err("storeName")} onChange={(e) => set("storeName", e.target.value)} /></FormField>
            <FormField label="Correo de contacto" htmlFor="s-email" required error={err("contactEmail")}><TextInput id="s-email" type="email" value={form.contactEmail} aria-invalid={!!err("contactEmail")} onChange={(e) => set("contactEmail", e.target.value)} /></FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="WhatsApp" htmlFor="s-wa" required error={err("whatsapp")} hint="Solo dígitos con código de país."><TextInput id="s-wa" inputMode="tel" value={form.whatsapp} aria-invalid={!!err("whatsapp")} onChange={(e) => set("whatsapp", e.target.value)} placeholder="56912345678" /></FormField>
              <FormField label="Teléfono" htmlFor="s-phone" error={err("phone")}><TextInput id="s-phone" inputMode="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+56 9 1234 5678" /></FormField>
            </div>
            <FormField label="Dirección o ciudad" htmlFor="s-addr" error={err("address")}><TextInput id="s-addr" value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="Providencia, Santiago" /></FormField>
          </div>
        </Panel>

        <Panel title="Anuncio superior" description="Mensaje destacado en la barra superior de la tienda. Vacío = mensajes por defecto.">
          <FormField label="Texto del anuncio" htmlFor="s-ann" error={err("announcement")} aside={<span className="text-[0.6875rem] text-taupe tabular-nums">{form.announcement.length}/200</span>}>
            <TextInput id="s-ann" value={form.announcement} maxLength={200} onChange={(e) => set("announcement", e.target.value)} placeholder="Despachos gratis esta semana en toda la Región Metropolitana" />
          </FormField>
          <div className="mt-4 overflow-hidden rounded-[2px] bg-ink px-4 py-2.5 text-center text-[0.5625rem] font-medium tracking-[0.3em] text-cream/90 uppercase" aria-label="Vista previa del anuncio">
            ✦ {form.announcement || `Envío gratis en compras sobre ${formatPrice(Number(form.freeShippingThreshold) || 0)}`} ✦
          </div>
        </Panel>
      </div>

      <Panel title="Envíos" description="Envío gratis, tarifa plana, transportistas activos y tarifas de respaldo por zona.">
        <div className="grid gap-6">
          <div className="grid gap-4 md:grid-cols-[16rem_16rem_1fr]">
            <FormField label="Envío gratis desde (CLP)" htmlFor="s-free" required error={err("freeShippingThreshold")} hint="Sobre este subtotal el envío estándar no tiene costo.">
              <TextInput id="s-free" inputMode="numeric" value={form.freeShippingThreshold} aria-invalid={!!err("freeShippingThreshold")} onChange={(e) => set("freeShippingThreshold", digits(e.target.value))} />
            </FormField>
            <FormField label="Tarifa plana a todo Chile (CLP)" htmlFor="s-flat" error={err("flatShippingPrice")} hint="Con valor, todo envío estándar cuesta esto, venga de Chilexpress o de las zonas. Vacío = cotización real y tarifas por zona.">
              <TextInput id="s-flat" inputMode="numeric" value={form.flatShippingPrice} aria-invalid={!!err("flatShippingPrice")} onChange={(e) => set("flatShippingPrice", digits(e.target.value))} />
            </FormField>
            <fieldset>
              <legend className="eyebrow mb-1.5 text-[0.625rem] text-taupe">Métodos de envío activos</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {([["chilexpress", "Chilexpress"], ["bluex", "Blue Express"], ["retiro", "Retiro coordinado"]] as const).map(([k, label]) => (
                  <label key={k} className="flex items-center justify-between gap-3 rounded-[2px] border border-line px-3.5 py-2.5 text-[0.8125rem] text-ink">
                    {label}
                    <Toggle checked={form.carriers[k]} onCheckedChange={(v) => set("carriers", { ...form.carriers, [k]: v })} label={`${label} activo`} />
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <p className="eyebrow text-[0.625rem] text-taupe">Tarifas de respaldo por zona</p>
                <p className="text-[0.75rem] text-taupe">Se aplican cuando la API del transportista no responde o no está conectada.</p>
              </div>
              <Btn variant="outline" size="sm" onClick={() => setForm((f) => ({ ...f, zones: [...f.zones, { id: `zona-${f.zones.length + 1}-${f.zones.length * 7 + 3}`, name: "", price: "", regions: [] }] }))} disabled={form.zones.length >= 20}><Plus aria-hidden /> Agregar zona</Btn>
            </div>
            {err("fallbackShipping") && <p role="alert" className="mb-2 text-[0.75rem] text-(--adm-bad)">{err("fallbackShipping")}</p>}
            <ul className="grid gap-3">
              {form.zones.map((z, i) => (
                <li key={z.id} className="rounded-[3px] border border-line bg-cream/40 p-3.5">
                  <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto]">
                    <FormField label="Zona" htmlFor={`z-${i}-n`} error={err(`fallbackShipping.${i}.name`)}><TextInput id={`z-${i}-n`} value={z.name} onChange={(e) => upZone(i, { name: e.target.value })} aria-invalid={!!err(`fallbackShipping.${i}.name`)} /></FormField>
                    <FormField label="Tarifa (CLP)" htmlFor={`z-${i}-p`} error={err(`fallbackShipping.${i}.price`)}><TextInput id={`z-${i}-p`} inputMode="numeric" value={z.price} onChange={(e) => upZone(i, { price: digits(e.target.value) })} aria-invalid={!!err(`fallbackShipping.${i}.price`)} /></FormField>
                    <div className="flex items-end"><button type="button" aria-label={`Quitar zona ${z.name || i + 1}`} onClick={() => setForm((f) => ({ ...f, zones: f.zones.filter((_, j) => j !== i) }))} disabled={form.zones.length <= 1} className="grid size-10 place-items-center rounded-[2px] text-taupe hover:bg-sand hover:text-(--adm-bad) disabled:opacity-30"><Trash2 aria-hidden className="size-4" /></button></div>
                  </div>
                  <details className="mt-2.5">
                    <summary className="cursor-pointer text-[0.75rem] text-taupe select-none hover:text-ink">Regiones de la zona ({z.regions.length})</summary>
                    <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                      {regions.map((r) => (
                        <label key={r.id} className="flex items-center gap-2 text-[0.75rem] text-ink">
                          <input type="checkbox" checked={z.regions.includes(r.id)} onChange={(e) => upZone(i, { regions: e.target.checked ? [...z.regions, r.id] : z.regions.filter((x) => x !== r.id) })} className="size-3.5 accent-[var(--color-bronze)]" />
                          {r.name}
                        </label>
                      ))}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Panel>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title="Embalaje" description="Caja firma y protección: se suman al peso de las joyas para cotizar.">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Peso (g)" htmlFor="s-pw" error={err("packaging.weightGrams")}><TextInput id="s-pw" inputMode="decimal" value={form.pack.weightGrams} onChange={(e) => set("pack", { ...form.pack, weightGrams: e.target.value.replace(/[^\d.,]/g, "") })} aria-invalid={!!err("packaging.weightGrams")} /></FormField>
            <div />
            {([["l", "Largo (cm)"], ["w", "Ancho (cm)"], ["h", "Alto (cm)"]] as const).map(([k, label]) => (
              <FormField key={k} label={label} htmlFor={`s-p${k}`} error={err(`packaging.${k}`)}><TextInput id={`s-p${k}`} inputMode="decimal" value={form.pack[k]} onChange={(e) => set("pack", { ...form.pack, [k]: e.target.value.replace(/[^\d.,]/g, "") })} aria-invalid={!!err(`packaging.${k}`)} /></FormField>
            ))}
          </div>
        </Panel>
        <Panel title="Inventario">
          <FormField label="Umbral de stock bajo (unidades)" htmlFor="s-low" error={err("lowStockThreshold")} hint="Con este stock o menos se marca «stock bajo» en el admin y la tienda muestra «Últimas unidades».">
            <TextInput id="s-low" inputMode="numeric" value={form.lowStockThreshold} onChange={(e) => set("lowStockThreshold", digits(e.target.value))} aria-invalid={!!err("lowStockThreshold")} className="max-w-32" />
          </FormField>
          <FormField className="mt-5" label="Prefijo GS1 para códigos EAN-13" htmlFor="s-gs1" error={err("gs1Prefix")} hint="Es el prefijo de empresa que entrega GS1 Chile (empieza con 780). Mientras esté vacío, los EAN nuevos son internos (rango 200) y sirven para tu inventario, pero no para publicar en Falabella, Paris u otros marketplaces. Cambiarlo no modifica los códigos ya asignados.">
            <TextInput id="s-gs1" inputMode="numeric" value={form.gs1Prefix} placeholder="780123456" onChange={(e) => set("gs1Prefix", digits(e.target.value).slice(0, 10))} aria-invalid={!!err("gs1Prefix")} className="max-w-48" />
          </FormField>
        </Panel>
      </div>

      <ChilexpressSettings ship={form.ship} onChange={(v) => set("ship", v)} err={err} />

      <Panel title="Transferencia bancaria" description="Se muestra a quien elige pagar por transferencia. Si lo dejas vacío, la tienda muestra datos de ejemplo.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {([["bank", "Banco", "Banco de Chile"], ["accountType", "Tipo de cuenta", "Cuenta corriente"], ["accountNumber", "Número de cuenta", ""], ["holderName", "Titular", "Caro Sáez"], ["holderRut", "RUT del titular", "12.345.678-5"], ["email", "Correo para comprobantes", "pagos@carosaez.cl"]] as const).map(([k, label, ph]) => (
            <FormField key={k} label={label} htmlFor={`b-${k}`} error={err(`bankTransfer.${k}`)}><TextInput id={`b-${k}`} value={form.bank[k]} placeholder={ph} onChange={(e) => set("bank", { ...form.bank, [k]: e.target.value })} aria-invalid={!!err(`bankTransfer.${k}`)} /></FormField>
          ))}
        </div>
      </Panel>

      {children}

      <Panel title="Integraciones" description="Estado de lo que conecta la tienda (solo lectura; nunca se muestran claves)."
        actions={<Btn variant="outline" size="sm" onClick={testCarriers} loading={testing}><Zap aria-hidden /> Probar transportistas</Btn>}>
        <ul className="grid gap-3 md:grid-cols-2">
          {integrations.map((i) => {
            const Icon = stateIcon[i.state];
            return (
              <li key={i.id} className="flex gap-3 rounded-[3px] border border-line bg-cream/40 p-3.5">
                <Icon aria-hidden strokeWidth={1.4} className={cn("mt-0.5 size-5 shrink-0", stateCls[i.state])} />
                <div className="min-w-0">
                  <p className="text-[0.8125rem] font-medium text-ink">{i.label}</p>
                  <p className={cn("text-[0.8125rem]", stateCls[i.state])}>{i.value}</p>
                  <p className="mt-0.5 text-[0.75rem] leading-snug text-taupe">{i.detail}</p>
                  {i.id === "carriers" && carrierResult && (
                    <ul className="mt-2 space-y-0.5 text-[0.75rem]">
                      {Object.entries(carrierResult).map(([k, v]) => (
                        <li key={k} className={v.ok ? "text-(--adm-ok)" : "text-(--adm-warn)"}>{k === "bluex" ? "Blue Express" : "Chilexpress"}: {v.detail}{v.ms ? ` (${v.ms} ms)` : ""}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ivory/95 px-4 py-3 backdrop-blur md:left-64" role="region" aria-label="Guardar ajustes">
        <div className="mx-auto flex max-w-[88rem] items-center justify-end gap-3">
          <span className="text-[0.75rem] text-taupe" role="status">{dirty ? "Tienes cambios sin guardar" : "Todo guardado"}</span>
          {dirty && <Btn variant="ghost" onClick={() => { setForm(JSON.parse(baseline)); setErrors({}); }}>Descartar</Btn>}
          <Btn onClick={save} loading={pending} disabled={!dirty}><Save aria-hidden /> Guardar ajustes</Btn>
        </div>
      </div>
      {Object.keys(errors).length > 0 && <Notice tone="error" onDismiss={() => setErrors({})}>Revisa los campos marcados antes de guardar.</Notice>}
    </div>
  );
}
