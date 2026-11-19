"use client";

import { AlertTriangle, Check, CheckCircle2, Copy, ExternalLink, FileDown, Loader2, MapPin, PackageCheck, Printer, RefreshCw, RotateCcw, Tag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/admin/ui/badge";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import { Panel } from "@/components/admin/ui/page-header";
import { Button } from "@/components/ui/button";
import { refreshTracking } from "@/server/admin/order-actions";
import type { OrderStatus } from "@/server/types";
import { friendlyLabelError, generateLabel } from "./api";
import { ModeBadge } from "./mode-badge";
import { modeMeta, phaseMeta, type Integration, type ShipmentView, type TrackEvent } from "./model";
import { formatEventDate } from "./format";

export type PanelCheck = { id: string; text: string; href?: string; hrefLabel?: string };

type Props = {
  orderNumber: string;
  orderStatus: OrderStatus;
  serviceName: string;
  view: ShipmentView;
  integration: Integration;
  /** Datos que faltan o dudas que pueden hacer fallar la etiqueta. */
  checks: PanelCheck[];
};

/** Imprime un PDF del mismo sitio sin salir de la página (iframe oculto); si el navegador no deja, lo abre en otra pestaña. */
export function printPdf(path: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  frame.src = path;
  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      window.open(path, "_blank", "noopener");
    }
    window.setTimeout(() => frame.remove(), 120_000);
  };
  document.body.appendChild(frame);
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={done ? "Copiado" : label}
      title={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          window.setTimeout(() => setDone(false), 1800);
        } catch {
          toast.error("No pudimos copiar. Selecciónalo y cópialo a mano.");
        }
      }}
      className="inline-grid size-7 shrink-0 place-items-center rounded-[2px] text-taupe transition-colors hover:bg-sand hover:text-ink"
    >
      {done ? <Check className="size-3.5 text-(--adm-ok)" strokeWidth={1.8} /> : <Copy className="size-3.5" strokeWidth={1.3} />}
    </button>
  );
}

/** Errores pasajeros: el reintento automático los resuelve solo. */
const TRANSIENT = new Set(["CARRIER_UNAVAILABLE", "CARRIER_TIMEOUT", "LOCKED", "INTERNAL"]);

const canGenerate = (s: OrderStatus) => s === "paid" || s === "preparing";

export function ShippingPanel({ orderNumber, orderStatus, serviceName, view, integration, checks }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ ok: true; tracking?: string; url?: string; warnings?: string[] } | { ok: false; message: string } | null>(null);
  const [fresh, setFresh] = useState<TrackEvent[] | null>(null);
  const events = fresh ?? view.events;
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const generate = async (force: boolean) => {
    setBusy(true);
    setOutcome(null);
    const res = await generateLabel(orderNumber, force);
    if (!alive.current) return true;
    setBusy(false);
    if (res.ok) {
      setOutcome({ ok: true, tracking: res.shipment?.trackingNumber, url: res.shipment?.trackingUrl, warnings: res.warnings });
      toast.success(res.created ? "Etiqueta generada." : "Este pedido ya tenía etiqueta.");
      router.refresh();
      return true;
    }
    setOutcome({ ok: false, message: res.error });
    toast.error("No se pudo generar la etiqueta.");
    return true;
  };

  const sync = async () => {
    setSyncing(true);
    setSyncNote(null);
    const res = await refreshTracking(orderNumber);
    if (!alive.current) return;
    setSyncing(false);
    if (res.ok && res.tracking) {
      const list = res.tracking.events.filter((e) => e.text).map((e) => ({ at: e.at, text: e.text }));
      if (list.length) setFresh(list.reverse());
      setSyncNote(res.tracking.status && res.tracking.status !== "SIMULADO" ? `Estado en Chilexpress: ${res.tracking.status}` : "Sin novedades por ahora.");
    } else {
      setSyncNote(res.error ?? "No pudimos consultar a Chilexpress. Inténtalo en unos minutos.");
    }
  };

  const { phase, hasLabel, labelPath, tracking, trackingUrl, simulated } = view;
  const meta = phaseMeta[phase];
  const blocked = !canGenerate(orderStatus) && !hasLabel;
  const showTest = integration.mode === "test";
  const realLink = Boolean(trackingUrl) && !simulated;

  return (
    <Panel title="Envío Chilexpress" className="scroll-mt-24" id="envio-chilexpress">
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        <ModeBadge mode={integration.mode} short />
        <Badge tone={meta.tone}>{meta.label}</Badge>
      </div>
      {showTest && (
        <div className="mb-4 rounded-[2px] border border-(--adm-warn)/50 bg-(--adm-warn)/12 px-3.5 py-2.5 text-[0.75rem] leading-snug text-ink">
          <strong className="font-semibold">MODO PRUEBA – etiqueta sin validez.</strong> {modeMeta.test.help}
        </div>
      )}
      {integration.mode === "simulado" && (
        <div className="mb-4 rounded-[2px] border border-line bg-sand/60 px-3.5 py-2.5 text-[0.75rem] leading-snug text-taupe">
          <strong className="font-medium text-ink">Simulado.</strong> {modeMeta.simulado.help}
        </div>
      )}

      <p className="text-[0.8125rem] text-taupe">{serviceName}</p>

      {checks.length > 0 && !hasLabel && (
        <ul className="mt-3 space-y-2" aria-label="Revisa antes de generar">
          {checks.map((c) => (
            <li key={c.id} className="flex gap-2 rounded-[2px] border border-(--adm-warn)/45 bg-(--adm-warn)/10 px-3 py-2 text-[0.75rem] leading-snug text-ink">
              <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-(--adm-warn)" strokeWidth={1.5} />
              <span>
                {c.text}{" "}
                {c.href && (
                  <Link href={c.href} className="whitespace-nowrap text-bronze underline-offset-4 hover:underline">
                    {c.hrefLabel ?? "Corregir"}
                  </Link>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {view.error && !hasLabel && !outcome && (
        <div role="alert" className="mt-3 flex gap-2 rounded-[2px] border border-(--adm-bad)/45 bg-(--adm-bad)/10 px-3 py-2 text-[0.75rem] leading-snug text-ink">
          <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-(--adm-bad)" strokeWidth={1.5} />
          <span>
            <strong className="font-medium">La etiqueta no se pudo generar:</strong> {friendlyLabelError(view.errorCode, view.error)}
            {view.pending && TRANSIENT.has(view.errorCode ?? "") && " Se reintentará sola; también puedes generarla ahora."}
          </span>
        </div>
      )}

      {/* Resultado de la última acción */}
      <div aria-live="polite">
        {outcome?.ok === false && (
          <div role="alert" className="mt-3 rounded-[2px] border border-(--adm-bad)/45 bg-(--adm-bad)/10 px-3.5 py-3 text-[0.8125rem] leading-snug text-ink">
            <p className="flex items-center gap-2 font-medium">
              <AlertTriangle aria-hidden className="size-4 text-(--adm-bad)" strokeWidth={1.5} /> No se pudo generar la etiqueta
            </p>
            <p className="mt-1 text-taupe">{outcome.message}</p>
            <p className="mt-1 text-[0.75rem] text-taupe">Puedes volver a intentarlo. Si sigue fallando, avísale a quien administra la tienda.</p>
          </div>
        )}
        {outcome?.ok === true && (
          <div className="mt-3 rounded-[2px] border border-(--adm-ok)/45 bg-(--adm-ok)/10 px-3.5 py-3 text-[0.8125rem] leading-snug text-ink">
            <p className="flex items-center gap-2 font-medium">
              <CheckCircle2 aria-hidden className="size-4 text-(--adm-ok)" strokeWidth={1.5} /> Etiqueta lista
            </p>
            {outcome.warnings?.map((w) => (
              <p key={w} className="mt-1 text-[0.75rem] text-(--adm-warn)">{w}</p>
            ))}
            {outcome.tracking && (
              <p className="mt-1 text-taupe">
                N° de orden de transporte (OT): <span className="tnum font-medium text-ink">{outcome.tracking}</span>
                {outcome.url && !simulated && (
                  <>
                    {" · "}
                    <a href={outcome.url} target="_blank" rel="noreferrer" className="text-bronze underline-offset-4 hover:underline">
                      Ver seguimiento
                    </a>
                  </>
                )}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Acción principal */}
      {!hasLabel ? (
        <div className="mt-4">
          <Button variant="gold" size="md" className="w-full" disabled={busy || blocked} onClick={() => generate(false)} aria-busy={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Tag />} {busy ? "Generando etiqueta…" : "Generar etiqueta ahora"}
          </Button>
          <p className="mt-2 text-[0.75rem] leading-snug text-taupe">
            {blocked
              ? "Solo se genera la etiqueta de pedidos pagados."
              : "Crea la orden de transporte en Chilexpress y deja la etiqueta lista para imprimir. Tarda unos segundos."}
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            {labelPath ? (
              <a
                href={labelPath}
                target="_blank"
                rel="noreferrer"
                className="relative isolate inline-flex h-12 items-center justify-center gap-2.5 rounded-[2px] bg-gold px-3 text-[0.625rem] font-medium tracking-[0.16em] whitespace-nowrap text-ink uppercase transition-colors hover:bg-gold-deep hover:text-ivory"
              >
                <FileDown className="size-3.5" /> Descargar etiqueta
              </a>
            ) : (
              <p className="rounded-[2px] border border-line px-3 py-2.5 text-[0.75rem] text-taupe sm:col-span-2">
                El envío no tiene archivo de etiqueta (es un envío simulado o se creó en el portal de Chilexpress).
              </p>
            )}
            {labelPath && (
              <Button variant="outline" size="md" onClick={() => printPdf(labelPath)}>
                <Printer /> Imprimir
              </Button>
            )}
          </div>
          <p className="text-[0.75rem] leading-snug text-taupe">
            Imprime la etiqueta, pégala en el paquete y déjalo listo para el conductor de Chilexpress.
          </p>
          {showTest && <p className="text-[0.75rem] font-medium text-(--adm-warn)">Esta etiqueta es de prueba: no sirve para despachar.</p>}
        </div>
      )}

      {/* Seguimiento */}
      {tracking && (
        <dl className="mt-4 space-y-2 border-t border-line pt-3 text-[0.8125rem]">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-taupe">N° de seguimiento</dt>
            <dd className="flex min-w-0 items-center gap-1">
              <span className="tnum truncate font-medium text-ink">{tracking}</span>
              <CopyButton value={tracking} label="Copiar N° de seguimiento" />
            </dd>
          </div>
          {realLink && (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-taupe">Seguimiento público</dt>
              <dd className="flex min-w-0 items-center gap-1">
                <a href={trackingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-bronze underline-offset-4 hover:underline">
                  Abrir <ExternalLink className="size-3" strokeWidth={1.4} />
                </a>
                <CopyButton value={trackingUrl!} label="Copiar enlace de seguimiento" />
              </dd>
            </div>
          )}
          {view.certificate && (
            <div className="flex items-center justify-between gap-3">
              <dt className="inline-flex items-center gap-1.5 text-taupe">
                <PackageCheck aria-hidden className="size-3.5 text-bronze" strokeWidth={1.3} /> Incluido en el retiro N°
              </dt>
              <dd className="tnum font-medium text-ink">{view.certificate}</dd>
            </div>
          )}
        </dl>
      )}

      {/* Línea de tiempo */}
      {tracking && !simulated && (
        <div className="mt-4 border-t border-line pt-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="eyebrow text-[0.625rem] text-taupe">Seguimiento de Chilexpress</h3>
            <button
              type="button"
              onClick={sync}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 text-[0.75rem] text-bronze transition-colors hover:text-ink disabled:opacity-50"
            >
              {syncing ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" strokeWidth={1.4} />} Actualizar
            </button>
          </div>
          <div aria-live="polite">
            {syncNote && <p className="mt-2 text-[0.75rem] text-taupe">{syncNote}</p>}
          </div>
          {events.length > 0 ? (
            <ol className="relative mt-3 space-y-3.5 border-l border-line pl-4">
              {events.map((e, i) => (
                <li key={`${e.at}-${i}`} className="relative">
                  <span aria-hidden className={`absolute top-1.5 -left-[1.3125rem] size-2 rounded-full ring-4 ring-ivory ${i === 0 ? "bg-gold" : "bg-beige"}`} />
                  <p className="text-[0.8125rem] leading-snug text-ink">{e.status || e.text}</p>
                  {e.status && e.text && e.text !== e.status && <p className="text-[0.75rem] text-taupe">{e.text}</p>}
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[0.6875rem] text-taupe">
                    {e.at && <span className="tnum">{formatEventDate(e.at)}</span>}
                    {e.place && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin aria-hidden className="size-3" strokeWidth={1.3} /> {e.place}
                      </span>
                    )}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 text-[0.75rem] leading-snug text-taupe">
              Chilexpress aún no informa movimientos. Aparecen cuando el conductor retira el paquete.
            </p>
          )}
        </div>
      )}

      {/* Regenerar */}
      {hasLabel && canGenerate(orderStatus) && (
        <div className="mt-4 border-t border-line pt-3">
          <ConfirmDialog
            trigger={
              <button type="button" disabled={busy} className="inline-flex items-center gap-1.5 text-[0.75rem] text-taupe transition-colors hover:text-ink disabled:opacity-50">
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" strokeWidth={1.4} />} Regenerar etiqueta
              </button>
            }
            title="¿Regenerar la etiqueta?"
            description={
              <>
                Se crea una orden de transporte nueva en Chilexpress y la etiqueta anterior deja de servir. Hazlo solo si la etiqueta se dañó o tiene un error.
                {tracking && !simulated && <> Si ya la pegaste en el paquete, deberás reemplazarla.</>}
              </>
            }
            confirmLabel="Sí, regenerar"
            cancelLabel="Mejor no"
            destructive
            onConfirm={() => generate(true)}
          />
        </div>
      )}
    </Panel>
  );
}
