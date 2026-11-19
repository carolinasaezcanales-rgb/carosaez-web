"use client";

import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Cajón lateral (formularios de detalle, menú móvil). */
export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  side = "right",
  children,
  footer,
  trigger,
  className,
  hideHeader,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description?: string;
  side?: "left" | "right";
  children: ReactNode;
  footer?: ReactNode;
  trigger?: ReactNode;
  className?: string;
  /** Oculta el encabezado visible (el título sigue accesible). */
  hideHeader?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="adm-overlay fixed inset-0 z-[70] bg-ink/40 backdrop-blur-[2px]" />
        <Dialog.Content
          data-lenis-prevent
          aria-describedby={description ? undefined : undefined}
          className={cn(
            "fixed inset-y-0 z-[71] flex w-[min(92vw,26rem)] flex-col border-line bg-ivory shadow-[0_0_80px_-20px_rgba(0,0,0,0.45)] focus:outline-none",
            side === "right" ? "adm-drawer-right right-0 border-l" : "adm-drawer-left left-0 border-r",
            className,
          )}
        >
          <div className={cn("flex items-start justify-between gap-4 border-b border-line px-5 py-4", hideHeader && "sr-only")}>
            <div>
              <Dialog.Title className="font-serif text-[1.25rem] leading-snug text-ink">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-0.5 text-[0.75rem] text-taupe">{description}</Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{title}</Dialog.Description>
              )}
            </div>
            <Dialog.Close
              aria-label="Cerrar"
              className="-m-1.5 inline-flex size-9 items-center justify-center rounded-[2px] text-taupe transition-colors hover:bg-sand hover:text-ink"
            >
              <X className="size-4" strokeWidth={1.3} />
            </Dialog.Close>
          </div>
          <div className="adm-scroll min-h-0 flex-1 overflow-y-auto" data-lenis-prevent>
            {children}
          </div>
          {footer && <div className="border-t border-line px-5 py-3.5">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
