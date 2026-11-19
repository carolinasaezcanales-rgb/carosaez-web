"use client";

import { AlertTriangle, CheckCircle2, Circle, Loader2, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { generateLabel } from "./api";

type Item = { state: "wait" | "run" | "ok" | "skip" | "error"; message?: string };

/**
 * Genera varias etiquetas una tras otra (de a una, para no saturar a Chilexpress) con progreso y resultado por pedido.
 * Un error en un pedido no detiene a los demás.
 */
export function BatchLabelDialog({ orders: pending, trigger }: { orders: string[]; trigger: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Record<string, Item>>({});
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const stop = useRef(false);
  // Lista congelada al empezar: al refrescar la página la lista de pendientes cambia, pero el resultado debe seguir completo.
  const [queue, setQueue] = useState<string[] | null>(null);
  const orders = queue ?? pending;

  const set = (n: string, item: Item) => setItems((prev) => ({ ...prev, [n]: item }));
  const doneCount = Object.values(items).filter((i) => i.state === "ok" || i.state === "skip" || i.state === "error").length;
  const okCount = Object.values(items).filter((i) => i.state === "ok").length;
  const errCount = Object.values(items).filter((i) => i.state === "error").length;

  const run = async () => {
    stop.current = false;
    const list = queue ?? pending;
    setQueue(list);
    setRunning(true);
    setFinished(false);
    setItems(Object.fromEntries(list.map((n) => [n, { state: "wait" } as Item])));
    for (const n of list) {
      if (stop.current) break;
      set(n, { state: "run" });
      const res = await generateLabel(n, false);
      if (res.ok) set(n, res.created ? { state: "ok" } : { state: "skip", message: "Ya tenía etiqueta." });
      else set(n, { state: "error", message: res.error });
    }
    setRunning(false);
    setFinished(true);
    router.refresh();
  };

  const close = (v: boolean) => {
    if (running) return; // no se cierra a mitad del proceso
    setOpen(v);
    if (!v) {
      setItems({});
      setQueue(null);
      setFinished(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={close}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="adm-overlay fixed inset-0 z-[80] bg-ink/40 backdrop-blur-[2px]" />
        <Dialog.Content
          data-lenis-prevent
          onInteractOutside={(e) => running && e.preventDefault()}
          onEscapeKeyDown={(e) => running && e.preventDefault()}
          className="adm-pop fixed top-1/2 left-1/2 z-[81] flex max-h-[85vh] w-[min(94vw,32rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[3px] border border-line bg-ivory shadow-[0_30px_80px_-30px_rgba(0,0,0,0.5)] focus:outline-none"
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
            <div>
              <Dialog.Title className="font-serif text-[1.25rem] leading-snug text-ink">Generar etiquetas pendientes</Dialog.Title>
              <Dialog.Description className="mt-1 text-[0.8125rem] text-taupe">
                {Object.keys(items).length === 0
                  ? `Se crearán ${orders.length} etiqueta${orders.length === 1 ? "" : "s"} en Chilexpress, una por una.`
                  : running
                    ? "No cierres esta ventana hasta que termine."
                    : "Listo. Revisa el resultado de cada pedido."}
              </Dialog.Description>
            </div>
            {!running && (
              <Dialog.Close aria-label="Cerrar" className="-mr-1 grid size-8 place-items-center rounded-[2px] text-taupe hover:bg-sand hover:text-ink">
                <X className="size-4" />
              </Dialog.Close>
            )}
          </div>

          {Object.keys(items).length > 0 && (
            <div className="px-6 pt-4">
              <div className="flex items-baseline justify-between text-[0.75rem] text-taupe" aria-live="polite">
                <span>
                  {doneCount} de {orders.length}
                </span>
                {finished && (
                  <span>
                    {okCount} lista{okCount === 1 ? "" : "s"}
                    {errCount > 0 && ` · ${errCount} con error`}
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sand" role="progressbar" aria-valuemin={0} aria-valuemax={orders.length} aria-valuenow={doneCount} aria-label="Progreso">
                <div className="h-full bg-gold transition-[width] duration-500" style={{ width: `${(doneCount / Math.max(1, orders.length)) * 100}%` }} />
              </div>
            </div>
          )}

          <ul className="adm-scroll mt-3 min-h-0 flex-1 space-y-1.5 overflow-y-auto px-6 pb-2">
            {orders.map((n) => {
              const it = items[n];
              return (
                <li key={n} className={cn("flex items-start gap-3 rounded-[2px] border px-3 py-2 text-[0.8125rem]", it?.state === "error" ? "border-(--adm-bad)/45 bg-(--adm-bad)/8" : "border-line bg-cream/40")}>
                  <span className="mt-0.5 shrink-0">
                    {it?.state === "run" ? (
                      <Loader2 aria-hidden className="size-4 animate-spin text-bronze" />
                    ) : it?.state === "ok" || it?.state === "skip" ? (
                      <CheckCircle2 aria-hidden className="size-4 text-(--adm-ok)" strokeWidth={1.5} />
                    ) : it?.state === "error" ? (
                      <AlertTriangle aria-hidden className="size-4 text-(--adm-bad)" strokeWidth={1.5} />
                    ) : (
                      <Circle aria-hidden className="size-4 text-beige" strokeWidth={1.3} />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <a href={`/admin/pedidos/${n}`} target="_blank" rel="noreferrer" className="font-medium text-ink underline-offset-4 hover:text-bronze hover:underline">
                      {n}
                    </a>
                    <span className="block text-[0.75rem] text-taupe">
                      {it?.state === "ok" && "Etiqueta generada."}
                      {it?.state === "skip" && it.message}
                      {it?.state === "error" && it.message}
                      {it?.state === "run" && "Generando…"}
                      {(!it || it.state === "wait") && "En espera"}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="flex justify-end gap-2.5 border-t border-line px-6 py-4">
            {!finished && (
              <>
                <Button variant="outline" size="sm" disabled={running} onClick={() => close(false)}>
                  Cancelar
                </Button>
                <Button variant="gold" size="sm" disabled={running || orders.length === 0} onClick={run}>
                  {running ? <Loader2 className="animate-spin" /> : null} {running ? "Generando…" : `Generar ${orders.length}`}
                </Button>
              </>
            )}
            {finished && (
              <>
                {errCount > 0 && (
                  <Button variant="outline" size="sm" onClick={run} title="Vuelve a intentar todos; los que ya tienen etiqueta se saltan">
                    Reintentar
                  </Button>
                )}
                <Button variant="gold" size="sm" onClick={() => close(false)}>
                  Cerrar
                </Button>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
