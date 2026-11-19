"use client";

import { Copy } from "lucide-react";
import { copyText } from "./copy";

/** Texto con botón para copiarlo (enlaces, datos bancarios). */
export function CopyField({ value, label, mono }: { value: string; label: string; mono?: boolean }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5">
      <span className={mono ? "truncate font-mono text-[0.75rem]" : "truncate"}>{value}</span>
      <button
        type="button"
        aria-label={`Copiar ${label}`}
        title={`Copiar ${label}`}
        onClick={() => copyText(value, `${label[0].toUpperCase()}${label.slice(1)} copiado.`)}
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-[2px] text-taupe transition-colors hover:bg-sand hover:text-ink"
      >
        <Copy className="size-3.5" strokeWidth={1.3} />
      </button>
    </span>
  );
}
