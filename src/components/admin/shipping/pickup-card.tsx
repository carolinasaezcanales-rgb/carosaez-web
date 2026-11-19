"use client";

import { CalendarCheck, CheckCircle2, FileDown, PackageCheck, Printer } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import { Panel } from "@/components/admin/ui/page-header";
import { formatDate } from "@/components/admin/ui/format";
import { Button } from "@/components/ui/button";
import { certificatePdfHref, closeCertificate, fetchCertificates, type CertificateInfo, type CertificatesResponse } from "./api";
import { printPdf } from "./shipping-panel";

/**
 * «Retiro de hoy»: el certificado abierto del día agrupa las etiquetas que entregas al conductor de Chilexpress.
 * Al cerrarlo ya no se pueden agregar envíos y se descarga el PDF.
 */
export function PickupCard({ testMode }: { testMode: boolean }) {
  const [estado, setEstado] = useState<CertificatesResponse | null | undefined>(undefined);
  const [justClosed, setJustClosed] = useState<{ number: string; pieces?: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => setEstado(await fetchCertificates()), []);
  useEffect(() => {
    let off = false;
    void fetchCertificates().then((r) => {
      if (!off) setEstado(r);
    });
    return () => {
      off = true;
    };
  }, []);

  const open = estado?.certificate ?? null;

  const close = async () => {
    setError(null);
    const res = await closeCertificate();
    if (!res.ok) {
      setError(res.error ?? "No pudimos cerrar el retiro.");
      toast.error("No se pudo cerrar el retiro.");
      return false;
    }
    toast.success(res.number ? `Retiro N° ${res.number} cerrado.` : "Retiro cerrado.");
    if (res.number) {
      setJustClosed({ number: res.number, pieces: res.pieces });
      window.open(certificatePdfHref(res.number), "_blank", "noopener");
    }
    await load();
    return true;
  };

  return (
    <Panel
      title="Retiro de hoy"
      description="El certificado reúne las etiquetas que retira Chilexpress."
      action={testMode ? <span className="eyebrow text-[0.5625rem] text-(--adm-warn)">Prueba</span> : undefined}
      id="retiro"
    >
      {estado === undefined ? (
        <div className="adm-skel h-20" />
      ) : estado === null ? (
        <p className="text-[0.8125rem] text-taupe">No pudimos consultar el estado del retiro. Recarga la página en unos minutos.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div>
            {open ? (
              <>
                <p className="flex items-center gap-2 text-[0.8125rem] text-taupe">
                  <CalendarCheck aria-hidden className="size-4 text-bronze" strokeWidth={1.3} /> Retiro abierto
                  {open.openedAt && <span>· desde {formatDate(open.openedAt, "dateTime")}</span>}
                </p>
                <p className="mt-2 flex items-baseline gap-3">
                  <span className="eyebrow text-[0.5625rem] text-taupe">Certificado N°</span>
                  <span className="tnum font-serif text-[1.75rem] leading-none text-ink">{open.number}</span>
                </p>
                <p className="mt-2 flex items-center gap-2 text-[0.875rem] text-ink">
                  <PackageCheck aria-hidden className="size-4 text-bronze" strokeWidth={1.3} />
                  <span className="tnum font-medium">{open.pieces}</span> {open.pieces === 1 ? "etiqueta asociada" : "etiquetas asociadas"}
                </p>
                <div className="mt-4">
                  <ConfirmDialog
                    trigger={
                      <Button variant="gold" size="md" disabled={open.pieces === 0} title={open.pieces === 0 ? "Aún no hay etiquetas en este retiro" : undefined}>
                        <Printer /> Cerrar retiro e imprimir certificado
                      </Button>
                    }
                    title="¿Cerrar el retiro de hoy?"
                    description="Después de cerrar no se pueden agregar más envíos a este retiro. Se abrirá el certificado en PDF para imprimirlo."
                    confirmLabel="Cerrar e imprimir"
                    cancelLabel="Todavía no"
                    onConfirm={close}
                  />
                </div>
                <p className="mt-3 text-[0.75rem] leading-snug text-taupe">
                  Entrega este certificado al conductor de Chilexpress junto con los paquetes.
                </p>
              </>
            ) : (
              <>
                <p className="flex items-center gap-2 text-[0.875rem] text-ink">
                  <CalendarCheck aria-hidden className="size-4 text-bronze" strokeWidth={1.3} /> No hay un retiro abierto
                </p>
                <p className="mt-2 text-[0.8125rem] leading-snug text-taupe">
                  Se abre solo cuando generas la primera etiqueta del día. Cuando termines de preparar los paquetes, vuelve aquí para cerrarlo e imprimir el certificado.
                </p>
              </>
            )}
            {error && (
              <p role="alert" className="mt-3 text-[0.8125rem] text-(--adm-bad)">
                {error}
              </p>
            )}
            {justClosed && (
              <div className="mt-4 rounded-[2px] border border-(--adm-ok)/45 bg-(--adm-ok)/10 px-3.5 py-3 text-[0.8125rem]">
                <p className="flex items-center gap-2 font-medium text-ink">
                  <CheckCircle2 aria-hidden className="size-4 text-(--adm-ok)" strokeWidth={1.5} /> Retiro N° {justClosed.number} cerrado
                  {justClosed.pieces != null ? ` · ${justClosed.pieces} pieza${justClosed.pieces === 1 ? "" : "s"}` : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-4">
                  <a href={certificatePdfHref(justClosed.number)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-bronze underline-offset-4 hover:underline">
                    <FileDown className="size-3.5" strokeWidth={1.4} /> Abrir certificado
                  </a>
                  <button type="button" onClick={() => printPdf(certificatePdfHref(justClosed.number))} className="inline-flex items-center gap-1.5 text-bronze underline-offset-4 hover:underline">
                    <Printer className="size-3.5" strokeWidth={1.4} /> Imprimir
                  </button>
                </div>
              </div>
            )}
          </div>

          <div>
            <h3 className="eyebrow text-[0.625rem] text-taupe">Retiros cerrados</h3>
            <History items={estado.history} />
          </div>
        </div>
      )}
    </Panel>
  );
}

function History({ items }: { items: CertificateInfo[] }) {
  if (items.length === 0) {
    return <p className="mt-2 text-[0.8125rem] text-taupe">Aún no hay retiros cerrados.</p>;
  }
  return (
    <ul className="mt-2 divide-y divide-line/70 rounded-[2px] border border-line">
      {items.slice(0, 8).map((c) => (
        <li key={c.number} className="flex items-center justify-between gap-3 px-3 py-2 text-[0.8125rem]">
          <span className="min-w-0">
            <span className="tnum block font-medium text-ink">N° {c.number}</span>
            <span className="block text-[0.75rem] text-taupe">{c.closedAt ? formatDate(c.closedAt, "dateTime") : ""}</span>
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <span className="tnum text-taupe">
              {c.pieces} pieza{c.pieces === 1 ? "" : "s"}
            </span>
            <a href={certificatePdfHref(c.number)} target="_blank" rel="noreferrer" aria-label={`Abrir certificado ${c.number}`} className="inline-flex items-center gap-1 text-bronze underline-offset-4 hover:underline">
              <FileDown className="size-3.5" strokeWidth={1.4} /> PDF
            </a>
          </span>
        </li>
      ))}
    </ul>
  );
}
