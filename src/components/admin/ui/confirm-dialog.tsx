"use client";

import { AlertDialog } from "radix-ui";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Confirmación modal accesible. `onConfirm` puede ser async; mientras corre el botón queda en espera.
 * Si devuelve false (o lanza), el diálogo no se cierra.
 */
export function ConfirmDialog({
  trigger,
  open: controlledOpen,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  destructive,
  onConfirm,
  children,
}: {
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | boolean | Promise<void | boolean>;
  /** Contenido extra (por ejemplo un campo de motivo). */
  children?: ReactNode;
}) {
  const [innerOpen, setInnerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = (v: boolean) => {
    onOpenChange?.(v);
    if (controlledOpen === undefined) setInnerOpen(v);
  };
  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      {trigger && <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>}
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="adm-overlay fixed inset-0 z-[80] bg-ink/40 backdrop-blur-[2px]" />
        <AlertDialog.Content
          data-lenis-prevent
          className="adm-pop fixed top-1/2 left-1/2 z-[81] w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-[3px] border border-line bg-ivory p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.5)] focus:outline-none"
        >
          <AlertDialog.Title className="font-serif text-[1.25rem] leading-snug text-ink">{title}</AlertDialog.Title>
          {description && (
            <AlertDialog.Description asChild>
              <div className="mt-2 text-[0.8125rem] text-taupe">{description}</div>
            </AlertDialog.Description>
          )}
          {children && <div className="mt-4">{children}</div>}
          <div className="mt-6 flex justify-end gap-2.5">
            <AlertDialog.Cancel asChild>
              <Button variant="outline" size="sm" disabled={busy}>
                {cancelLabel}
              </Button>
            </AlertDialog.Cancel>
            <Button
              size="sm"
              variant={destructive ? "primary" : "gold"}
              className={cn(destructive && "bg-(--adm-bad) text-white before:bg-ink")}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const result = await onConfirm();
                  if (result !== false) setOpen(false);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Procesando…" : confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
