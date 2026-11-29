"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import type { StepStatus } from "@/components/checkout/checkout-progress";
import { cn } from "@/lib/utils";

/**
 * Un paso del checkout. Solo el paso activo está abierto; los ya completados se pliegan a un resumen con «Editar».
 * El contenido de los pasos plegados sigue montado (conserva lo escrito y mantiene vigente la cotización de envío),
 * pero queda inerte: fuera del teclado y de los lectores de pantalla.
 */
export function CheckoutStep({
  id,
  index,
  title,
  description,
  status,
  summary,
  onEdit,
  children,
}: {
  id: string;
  index: number;
  title: string;
  description?: string;
  status: StepStatus;
  /** Resumen de lo elegido, visible con el paso plegado. */
  summary?: ReactNode;
  onEdit: () => void;
  children: ReactNode;
}) {
  const active = status === "active";
  const done = status === "done";
  const review = status === "review";
  return (
    <section
      id={`paso-${id}`}
      aria-labelledby={`paso-${id}-titulo`}
      className={cn(
        "scroll-mt-5 rounded-[4px] border transition-[border-color,background-color,box-shadow,opacity] duration-500 ease-luxe",
        active && "border-beige bg-ivory/90 shadow-[0_28px_60px_-44px_rgba(59,50,42,0.5)]",
        done && "border-line bg-ivory/40",
        review && "border-[#b5654f]/40 bg-ivory/40",
        status === "upcoming" && "border-line/70 bg-transparent opacity-55",
      )}
    >
      <div className="flex items-center gap-4 px-5 py-4 sm:px-7 sm:py-5">
        <span
          aria-hidden
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-full border font-serif text-[0.9375rem] transition-colors duration-500 ease-luxe",
            active && "border-ink bg-ink text-cream",
            done && "border-gold bg-gold text-ivory",
            review && "border-[#b5654f]/60 text-[#a2533f]",
            status === "upcoming" && "border-beige text-taupe",
          )}
        >
          {done ? <Check className="size-4" strokeWidth={1.7} /> : index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`paso-${id}-titulo`} tabIndex={-1} className="font-serif text-[1.3rem] leading-tight text-ink outline-none sm:text-[1.45rem]">
            {title}
            {done && <span className="sr-only"> (listo)</span>}
          </h2>
          {active && description && <p className="mt-0.5 text-[0.75rem] text-taupe">{description}</p>}
          {done && summary && <div className="mt-1 text-[0.8125rem] leading-snug text-taupe">{summary}</div>}
          {review && <p className="mt-0.5 text-[0.75rem] text-[#a2533f]">Falta completar este paso.</p>}
        </div>
        {(done || review) && (
          <button
            type="button"
            onClick={onEdit}
            className={cn(
              "eyebrow shrink-0 self-start py-1.5 text-[0.5625rem] underline decoration-beige underline-offset-4 transition-colors hover:text-ink",
              review ? "text-[#a2533f]" : "text-taupe",
            )}
          >
            {review ? "Completar" : "Editar"}
            <span className="sr-only"> {title}</span>
          </button>
        )}
      </div>
      <div
        inert={!active}
        // Se anima solo al abrir: el paso anterior se pliega de inmediato y así el encabezado del que se abre ya está
        // en su lugar cuando la vista va hacia él. `overflow-clip` (no `hidden`) para que llevar el foco a un campo
        // no desplace el contenido dentro del paso.
        className={cn("grid", active ? "grid-rows-[1fr] transition-[grid-template-rows] duration-500 ease-luxe" : "grid-rows-[0fr]")}
      >
        <div className="min-h-0 overflow-clip">
          <div className="px-5 pt-1 pb-6 sm:px-7 sm:pb-8">{children}</div>
        </div>
      </div>
    </section>
  );
}
