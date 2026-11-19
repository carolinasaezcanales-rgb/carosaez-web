"use client";

import { BookOpen, CheckCircle2, Download, FileText, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/admin/ui/badge";
import { formatDate } from "@/components/admin/ui/format";
import { DateTime } from "@/components/admin/ui/money";
import { Panel } from "@/components/admin/ui/page-header";
import { StatCard } from "@/components/admin/ui/stat-card";
import { buttonStyles } from "@/components/ui/button";
import type { CatalogStatus } from "@/server/catalog/general-catalog";

type Ready = Extract<CatalogStatus, { available: true }>;

const sizeText = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.round(bytes / 1024)} KB`);
const plural = (n: number, one: string, many: string) => `${n.toLocaleString("es-CL")} ${n === 1 ? one : many}`;
const POLL_MS = 3000;
const GIVE_UP_MS = 4 * 60_000;

async function fetchStatus(): Promise<CatalogStatus | null> {
  try {
    const res = await fetch("/api/admin/catalogo", { cache: "no-store" });
    const body = (await res.json()) as { ok?: boolean; status?: CatalogStatus };
    return res.ok && body.ok && body.status ? body.status : null;
  } catch {
    return null;
  }
}

/** Catálogo general en PDF: estado, productos que faltan, generar ahora y descargar. */
export function CatalogPanel({ initial }: { initial: CatalogStatus }) {
  const [status, setStatus] = useState<CatalogStatus>(initial);
  // `waiting`: esperamos que termine una generación (la nuestra o una en curso al abrir la página).
  const [waiting, setWaiting] = useState(initial.available && initial.running);
  const [gaveUp, setGaveUp] = useState(false);
  const [starting, setStarting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // Marca del catálogo (o del último intento) al empezar a esperar: sirve para saber si hubo un resultado nuevo.
  const baseline = useRef<{ finishedAt: string | null; attemptAt: string | null }>({
    finishedAt: initial.available ? (initial.meta?.finishedAt ?? null) : null,
    attemptAt: initial.available ? initial.lastAttemptAt : null,
  });

  const snapshot = useCallback((s: CatalogStatus) => {
    baseline.current = s.available ? { finishedAt: s.meta?.finishedAt ?? null, attemptAt: s.lastAttemptAt } : { finishedAt: null, attemptAt: null };
  }, []);

  // Mientras se genera, consulta el estado (una a la vez, sin solaparse) hasta ver un resultado nuevo y el bloqueo libre.
  useEffect(() => {
    if (!waiting) return;
    let cancelled = false;
    const startedAt = Date.now();
    let timer: number | undefined;

    const tick = async () => {
      const next = await fetchStatus();
      if (cancelled) return;
      if (next?.available) {
        setStatus(next);
        const base = baseline.current;
        const newCatalog = next.meta?.finishedAt && next.meta.finishedAt !== base.finishedAt;
        const newAttempt = next.lastAttemptAt && next.lastAttemptAt !== base.attemptAt;
        if (!next.running && (newCatalog || newAttempt)) {
          setWaiting(false);
          if (next.lastError && !newCatalog) toast.error("No pudimos generar el catálogo. Revisa el aviso y vuelve a intentar.");
          else toast.success("Catálogo generado.");
          return;
        }
      }
      if (Date.now() - startedAt > GIVE_UP_MS) {
        setWaiting(false);
        setGaveUp(true);
        toast.warning("Está tardando más de lo normal. Usa «Actualizar estado» en unos minutos.", { duration: 9000 });
        return;
      }
      timer = window.setTimeout(() => void tick(), POLL_MS);
    };
    timer = window.setTimeout(() => void tick(), POLL_MS);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [waiting]);

  const generate = useCallback(async () => {
    setStarting(true);
    setGaveUp(false);
    try {
      // Estado fresco antes de pedir: así "resultado nuevo" se mide contra lo que había justo ahora, no contra la carga de la página.
      const fresh = await fetchStatus();
      if (fresh) {
        setStatus(fresh);
        snapshot(fresh);
      }
      const res = await fetch("/api/admin/catalogo/generar", { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; started?: boolean; message?: string };
      if (!res.ok || !body.ok) {
        toast.error(body.error ?? "No pudimos iniciar la generación. Inténtalo de nuevo en un momento.");
        return;
      }
      if (body.started === false) toast.info(body.message ?? "Ya se está generando un catálogo.");
      setWaiting(true);
    } catch {
      toast.error("No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      setStarting(false);
    }
  }, [snapshot]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    const next = await fetchStatus();
    setRefreshing(false);
    if (!next) {
      toast.error("No pudimos leer el estado. Inténtalo de nuevo en un momento.");
      return;
    }
    setStatus(next);
    snapshot(next);
    if (next.available && next.running) {
      setGaveUp(false);
      setWaiting(true);
    }
  }, [snapshot]);

  const download = useCallback(async () => {
    setDownloading(true);
    try {
      const res = await fetch("/api/admin/catalogo/pdf", { cache: "no-store" });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(body.error ?? "No pudimos descargar el catálogo. Inténtalo de nuevo.");
        return;
      }
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "Catalogo-General-CaroSaez.pdf";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      toast.error("No pudimos descargar el catálogo. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      setDownloading(false);
    }
  }, []);

  if (!status.available) {
    return (
      <Panel title="Catálogo general" description="PDF liviano con todos los productos de la tienda.">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex min-w-0 items-start gap-2 text-[0.875rem] text-ink">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-(--adm-warn)" strokeWidth={1.4} aria-hidden />
            <span className="min-w-0 break-words">{status.reason} Inténtalo de nuevo en unos minutos.</span>
          </p>
          <button type="button" onClick={() => void refresh()} disabled={refreshing} className={buttonStyles({ variant: "outline", size: "sm" })}>
            {refreshing ? <Loader2 className="size-3.5 animate-spin" strokeWidth={1.4} aria-hidden /> : <RefreshCw className="size-3.5" strokeWidth={1.4} aria-hidden />} Reintentar
          </button>
        </div>
      </Panel>
    );
  }

  const s: Ready = status;
  // Tras rendirse (4 min) se ignora el "en curso" que el servidor aún informe, para no dejar el botón bloqueado.
  const busy = waiting || starting || (s.running && !gaveUp);
  const nameOf = (slug: string) => s.names[slug] ?? slug;
  const attention = !s.hasCatalog || s.stale;

  const heading = busy
    ? "Generando el catálogo…"
    : !s.hasCatalog
      ? "Aún no hay un catálogo generado"
      : s.staleReason === "products"
        ? s.added.length
          ? `Faltan ${plural(s.added.length, "producto nuevo", "productos nuevos")} en el catálogo`
          : "El catálogo tiene productos desactualizados"
        : s.staleReason === "design"
          ? "El diseño del catálogo cambió"
          : s.staleReason === "shipping"
            ? "El envío gratis cambió desde la última versión"
            : s.staleReason === "photos"
              ? "Algunas fotos no se pudieron incluir"
              : "El catálogo está al día";

  const sub = busy
    ? "Toma entre 15 y 30 segundos. Puedes quedarte en esta página."
    : !s.hasCatalog
      ? "Se generará solo en unos minutos; también puedes hacerlo ahora."
      : s.stale
        ? "Se regenera solo (con al menos 30 minutos entre versiones, para juntar cambios). También puedes hacerlo ahora."
        : `Incluye ${plural(s.currentCount, "producto", "productos")} de los que hoy se venden en la tienda.`;

  return (
    <div className="space-y-6">
      {/* Estado */}
      <div
        className={`rounded-[3px] border px-5 py-4 ${attention ? "border-(--adm-warn)/40 bg-(--adm-warn)/8" : "border-(--adm-ok)/35 bg-(--adm-ok)/8"}`}
        aria-busy={busy || undefined}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0" role="status">
            <p className="flex items-center gap-2 font-serif text-[1.125rem] text-ink">
              {busy ? (
                <Loader2 className="size-4.5 shrink-0 animate-spin" strokeWidth={1.4} aria-hidden />
              ) : attention ? (
                <TriangleAlert className="size-4.5 shrink-0 text-(--adm-warn)" strokeWidth={1.4} aria-hidden />
              ) : (
                <CheckCircle2 className="size-4.5 shrink-0 text-(--adm-ok)" strokeWidth={1.4} aria-hidden />
              )}
              {heading}
            </p>
            <p className="mt-1 text-[0.8125rem] text-taupe">{sub}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {s.hasCatalog && (
              <button type="button" onClick={() => void download()} disabled={downloading} className={buttonStyles({ variant: "outline", size: "sm" })}>
                {downloading ? <Loader2 className="size-3.5 animate-spin" strokeWidth={1.4} aria-hidden /> : <Download className="size-3.5" strokeWidth={1.4} aria-hidden />}
                {downloading ? "Descargando…" : "Descargar PDF"}
              </button>
            )}
            {gaveUp && !waiting && (
              <button type="button" onClick={() => void refresh()} disabled={refreshing} className={buttonStyles({ variant: "outline", size: "sm" })}>
                {refreshing ? <Loader2 className="size-3.5 animate-spin" strokeWidth={1.4} aria-hidden /> : <RefreshCw className="size-3.5" strokeWidth={1.4} aria-hidden />} Actualizar estado
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (!busy) void generate();
              }}
              aria-disabled={busy || undefined}
              className={`${buttonStyles({ variant: attention ? "primary" : "outline", size: "sm" })} ${busy ? "pointer-events-none opacity-50" : ""}`}
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" strokeWidth={1.4} aria-hidden /> : <RefreshCw className="size-3.5" strokeWidth={1.4} aria-hidden />}
              {busy ? "Generando…" : s.hasCatalog ? "Generar ahora" : "Generar catálogo"}
            </button>
          </div>
        </div>

        {s.staleReason === "products" && !busy && (
          <ul className="mt-4 grid gap-3 border-t border-line pt-4 text-[0.8125rem] sm:grid-cols-3">
            {s.added.length > 0 && <Group title={`Nuevos o con stock de vuelta (${s.added.length})`} tone="gold" slugs={s.added} nameOf={nameOf} />}
            {s.changed.length > 0 && <Group title={`Con cambios en el PDF (${s.changed.length})`} tone="info" slugs={s.changed} nameOf={nameOf} />}
            {s.removed.length > 0 && (
              <li>
                <Badge tone="neutral">{`Ya no se venden (${s.removed.length})`}</Badge>
                <p className="mt-1.5 text-taupe">Salen del catálogo (agotados, borradores o archivados).</p>
              </li>
            )}
          </ul>
        )}
      </div>

      {s.lastError && (
        <p className="flex items-start gap-2 rounded-[3px] border border-(--adm-bad)/40 bg-(--adm-bad)/8 px-4 py-3 text-[0.8125rem] text-ink" role="alert">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-(--adm-bad)" strokeWidth={1.4} aria-hidden />
          <span className="min-w-0 break-words">
            El último intento falló{s.lastAttemptAt ? <> ({formatDate(s.lastAttemptAt, "dateTime")})</> : null}. {s.lastError}
            {s.stale ? " El sistema reintenta solo; si se repite, avísale a soporte." : " El catálogo vigente no se vio afectado."}
          </span>
        </p>
      )}

      {s.truncated > 0 && (
        <p className="flex items-start gap-2 rounded-[3px] border border-(--adm-warn)/40 bg-(--adm-warn)/8 px-4 py-3 text-[0.8125rem] text-ink" role="alert">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-(--adm-warn)" strokeWidth={1.4} aria-hidden />
          <span>{plural(s.truncated, "producto queda", "productos quedan")} fuera por el tope del catálogo. Avísale a soporte para subirlo.</span>
        </p>
      )}

      {s.meta && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Productos incluidos" value={s.meta.productCount.toLocaleString("es-CL")} icon={<BookOpen className="size-4" strokeWidth={1.3} aria-hidden />} />
            <StatCard label="Páginas" value={s.meta.pageCount.toLocaleString("es-CL")} icon={<FileText className="size-4" strokeWidth={1.3} aria-hidden />} />
            <StatCard label="Peso del archivo" value={sizeText(s.meta.bytes)} hint="Liviano para compartir por WhatsApp" />
            <StatCard
              label="Última generación"
              value={<DateTime value={s.meta.finishedAt} variant="date" />}
              hint={`${formatDate(s.meta.finishedAt, "time")} · ${s.meta.trigger === "cron" ? "Automática" : `Manual (${s.meta.generatedBy})`}`}
            />
          </div>

          {s.meta.missingImages && s.meta.missingImages.length > 0 && (
            <p className="flex items-start gap-2 rounded-[3px] border border-(--adm-warn)/40 bg-(--adm-warn)/8 px-4 py-3 text-[0.8125rem] text-ink">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-(--adm-warn)" strokeWidth={1.4} aria-hidden />
              <span>
                {plural(s.meta.missingImages.length, "producto salió", "productos salieron")} sin foto porque no pudimos descargarla (se ve un marcador). Genera de nuevo para reintentar.
              </span>
            </p>
          )}
        </>
      )}

      <Panel title="Cómo funciona" bodyClassName="text-[0.8125rem] leading-relaxed text-taupe">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Incluye todos los productos activos con stock, ordenados por categoría, con foto, nombre, precio y enlace a la tienda.</li>
          <li>No lleva costos, márgenes ni códigos de proveedor. Cada joya enlaza a su ficha y el tráfico se mide como «catalogo-general».</li>
          <li>Se mantiene solo: cuando hay productos nuevos o cambios que se ven en el PDF, el sistema lo regenera. Aquí ves cuántos faltan.</li>
        </ul>
      </Panel>
    </div>
  );
}

function Group({ title, tone, slugs, nameOf }: { title: string; tone: "gold" | "info"; slugs: string[]; nameOf: (slug: string) => string }) {
  const shown = slugs.slice(0, 6);
  return (
    <li className="min-w-0">
      <Badge tone={tone}>{title}</Badge>
      <ul className="mt-1.5 space-y-0.5 text-ink">
        {shown.map((slug) => (
          <li key={slug} className="truncate">
            {nameOf(slug)}
          </li>
        ))}
        {slugs.length > shown.length && <li className="text-taupe">y {slugs.length - shown.length} más</li>}
      </ul>
    </li>
  );
}
