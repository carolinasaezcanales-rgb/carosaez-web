"use client";

import { RotateCcw, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

const ease = [0.22, 1, 0.36, 1] as const;

/** Aviso en línea tras eliminar una joya, con opción de deshacer. */
export function RemovedNotice({
  name,
  onUndo,
  onDismiss,
  className,
}: {
  name: string | null;
  onUndo: () => void;
  onDismiss: () => void;
  className?: string;
}) {
  return (
    <div aria-live="polite">
      <AnimatePresence initial={false}>
        {name && (
          <motion.div
            key={name}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.45, ease }}
            className="overflow-hidden"
          >
            <div className={className}>
              <div className="flex items-center gap-3 rounded-[3px] border border-line bg-ivory/80 py-2.5 pr-2 pl-4 text-[0.75rem] text-taupe">
              <p className="min-w-0 flex-1 truncate">
                Quitaste <span className="text-ink">{name}</span>
              </p>
              <button
                type="button"
                onClick={onUndo}
                className="eyebrow inline-flex shrink-0 items-center gap-1.5 text-[0.5625rem] text-bronze transition-colors hover:text-ink"
              >
                <RotateCcw className="size-3" strokeWidth={1.4} />
                Deshacer
              </button>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Cerrar aviso"
                className="grid size-7 shrink-0 place-items-center text-taupe transition-colors hover:text-ink"
              >
                <X className="size-3.5" strokeWidth={1.25} />
              </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
