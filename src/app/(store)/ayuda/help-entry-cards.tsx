"use client";

import { Package, PenLine } from "lucide-react";
import { LumaMark } from "@/components/help/luma-mark";
import type { HelpTab } from "@/lib/support";
import { useUI } from "@/stores/ui";

const entries: { tab: HelpTab; title: string; text: string; cta: string }[] = [
  { tab: "luma", title: "Pregúntale a Luma", text: "Respuestas al instante sobre envíos, cambios, materiales, tallas y cuidados, con la información oficial de la tienda.", cta: "Abrir el chat" },
  { tab: "pedido", title: "Mi pedido", text: "Mira dónde va tu pedido con tu número y el correo de compra. Sin contraseña.", cta: "Ver el estado" },
  { tab: "escribir", title: "Escríbele a Caro", text: "Cuéntanos tu caso con calma. Queda registrado con un número y te respondemos dentro de 24 horas hábiles.", cta: "Abrir una consulta" },
];

/** Tres entradas al centro de ayuda; cada una abre el panel en su pestaña. */
export function HelpEntryCards() {
  const openHelp = useUI((s) => s.openHelp);
  return (
    <ul className="grid gap-4 md:grid-cols-3 md:gap-6">
      {entries.map((entry) => (
        <li key={entry.tab}>
          <button
            type="button"
            onClick={() => openHelp(entry.tab, null)}
            className="group flex h-full w-full flex-col items-start rounded-[3px] border border-line bg-ivory p-7 text-left transition-[border-color,transform,box-shadow] duration-500 ease-luxe hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-[0_30px_60px_-40px_rgba(59,50,42,0.5)] md:p-8"
          >
            {entry.tab === "luma" ? (
              <LumaMark className="size-11" />
            ) : (
              <span aria-hidden className="grid size-11 place-items-center rounded-full border border-beige bg-cream text-bronze">
                {entry.tab === "pedido" ? <Package className="size-[1.15rem]" strokeWidth={1.2} /> : <PenLine className="size-[1.15rem]" strokeWidth={1.2} />}
              </span>
            )}
            <h3 className="mt-6 font-serif text-[1.35rem] leading-snug text-ink">{entry.title}</h3>
            <p className="mt-3 flex-1 text-[0.9rem] leading-relaxed text-taupe">{entry.text}</p>
            <span className="eyebrow mt-7 inline-flex items-center gap-2 text-[0.5625rem] text-ink link-underline">{entry.cta}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
