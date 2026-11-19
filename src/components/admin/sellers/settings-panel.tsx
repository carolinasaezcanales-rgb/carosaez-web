"use client";

import { Copy, History, Link2, MessageCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { rotateInviteAction, saveProgramSettingsAction } from "@/app/admin/(panel)/revendedoras/actions";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { FormField, Switch, TextArea, TextInput } from "@/components/admin/ui/fields";
import { DateTime } from "@/components/admin/ui/money";
import { Panel } from "@/components/admin/ui/page-header";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { copyText } from "./copy";
import { RULES } from "./labels";
import type { AuditView } from "./types";
import { useSellerAction } from "./use-seller-action";

type Settings = { enabled: boolean; ratePercent: number; minWithdrawal: number; cookieDays: number };

const percentText = (n: number) => n.toLocaleString("es-CL", { maximumFractionDigits: 2 });

export function SettingsPanel({ settings, inviteUrl, audit }: { settings: Settings; inviteUrl: string; audit: AuditView[] }) {
  const run = useSellerAction();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [rate, setRate] = useState(String(settings.ratePercent).replace(".", ","));
  const [min, setMin] = useState(String(settings.minWithdrawal));
  const [days, setDays] = useState(String(settings.cookieDays));
  const [saving, setSaving] = useState(false);

  const rateNum = Number(rate.replace(",", "."));
  const dirty =
    enabled !== settings.enabled || rateNum !== settings.ratePercent || Number(min) !== settings.minWithdrawal || Number(days) !== settings.cookieDays;

  const message = `Hola, te invito a ser vendedora de Caro Sáez Joyas. Ganas ${percentText(settings.ratePercent)} % de comisión por cada venta que llegue con tu enlace personal, sin invertir nada. Regístrate aquí: ${inviteUrl}`;
  const [edited, setEdited] = useState<string | null>(null);
  const text = edited ?? message;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="space-y-6">
        <Panel title="Programa" description="Valores vigentes para las ventas nuevas.">
          <form
            className="space-y-5"
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              await run(() => saveProgramSettingsAction({ enabled, ratePercent: rateNum, minWithdrawal: Number(min), cookieDays: Number(days) }));
              setSaving(false);
            }}
          >
            <Switch label="Programa activo (registro y retiros habilitados)" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label="Comisión (%)" htmlFor="rate" hint="Sobre el valor de los productos, sin envío.">
                <TextInput id="rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
              </FormField>
              <FormField label="Mínimo ($)" htmlFor="min" hint={Number(min) > 0 ? `Mínimo de retiro: ${formatPrice(Number(min) || 0)}` : "Mínimo de retiro."}>
                <TextInput id="min" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))} />
              </FormField>
              <FormField label="Cookie (días)" htmlFor="days" hint="Vigencia del enlace: cuánto dura la atribución.">
                <TextInput id="days" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} />
              </FormField>
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[0.75rem] text-taupe">Cambiar la comisión no afecta las ventas ya registradas.</p>
              <Button type="submit" variant="gold" size="sm" disabled={!dirty || saving}>
                {saving ? "Guardando…" : "Guardar cambios"}
              </Button>
            </div>
          </form>
        </Panel>

        <Panel title="Reglas del programa" description="Recordatorio de cómo funciona." >
          <ul className="space-y-2.5 text-[0.8125rem] text-ink">
            {RULES.map((r) => (
              <li key={r} className="flex gap-2.5">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-bronze" strokeWidth={1.3} aria-hidden />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="space-y-6">
        <Panel title="Enlace privado de registro" description="Solo quien tenga este enlace puede registrarse como vendedora.">
          <div className="space-y-4">
            <div className="flex gap-2">
              <input
                readOnly
                aria-label="Enlace privado de registro"
                value={inviteUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="h-10 min-w-0 flex-1 rounded-[2px] border border-line bg-cream px-3 font-mono text-[0.75rem] text-ink focus:border-gold-deep focus:outline-none"
              />
              <Button variant="outline" size="sm" onClick={() => copyText(inviteUrl, "Enlace de registro copiado.")}>
                <Copy /> Copiar
              </Button>
            </div>
            <ConfirmDialog
              trigger={
                <Button variant="outline" size="sm">
                  <RefreshCw /> Generar nuevo enlace
                </Button>
              }
              title="Generar un nuevo enlace de registro"
              description="El enlace actual dejará de funcionar de inmediato. Las personas ya registradas no se ven afectadas, pero tendrás que enviar el enlace nuevo a quien quieras invitar."
              confirmLabel="Generar nuevo enlace"
              destructive
              onConfirm={async () => (await run(() => rotateInviteAction())).ok}
            />

            <div className="border-t border-line pt-4">
              <FormField label="Texto sugerido para invitar" htmlFor="invite-text" hint="Puedes editarlo antes de copiarlo.">
                <TextArea id="invite-text" value={text} onChange={(e) => setEdited(e.target.value)} className="min-h-28" />
              </FormField>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => copyText(text, "Texto copiado.")}>
                  <Copy /> Copiar texto
                </Button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(text)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-[2px] bg-ink px-5 text-[0.625rem] font-medium tracking-[0.24em] text-cream uppercase transition-colors hover:bg-bronze"
                >
                  <MessageCircle className="size-3.5" strokeWidth={1.4} /> Enviar por WhatsApp
                </a>
              </div>
            </div>
          </div>
        </Panel>

        <Panel title="Auditoría de cambios" description="Quién cambió qué en el programa." bodyClassName="p-0">
          {audit.length === 0 ? (
            <EmptyState icon={History} className="py-8" title="Sin cambios registrados" description="Los ajustes y renovaciones de enlace quedarán aquí." />
          ) : (
            <ul className="max-h-80 divide-y divide-line/60 overflow-y-auto" data-lenis-prevent>
              {audit.map((a) => (
                <li key={a.id} className="px-5 py-3 text-[0.8125rem]">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="inline-flex items-center gap-2 text-ink">
                      <Link2 className="size-3.5 text-bronze" strokeWidth={1.3} aria-hidden /> {a.label}
                    </span>
                    <DateTime value={a.at} className="text-[0.75rem] text-taupe" />
                  </div>
                  <p className="mt-0.5 text-[0.75rem] text-taupe">
                    {a.actor}
                    {a.detail && ` · ${a.detail}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
