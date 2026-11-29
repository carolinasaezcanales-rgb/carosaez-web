"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type StepStatus = "active" | "done" | "review" | "upcoming";

/** Barra de avance del checkout: los pasos ya visitados se pueden abrir desde aquí. */
export function CheckoutProgress<Id extends string>({
  steps,
  onSelect,
}: {
  steps: readonly { id: Id; label: string; status: StepStatus }[];
  onSelect: (id: Id) => void;
}) {
  const activeIndex = steps.findIndex((step) => step.status === "active");
  return (
    <nav aria-label="Pasos de la compra">
      <ol className="flex items-center">
        {steps.map((step, index) => {
          const last = index === steps.length - 1;
          const active = step.status === "active";
          const done = step.status === "done";
          return (
            <li key={step.id} className={cn("flex items-center", !last && "flex-1")}>
              <button
                type="button"
                disabled={step.status === "upcoming"}
                aria-current={active ? "step" : undefined}
                onClick={() => onSelect(step.id)}
                className="group flex items-center gap-2.5 py-1 disabled:cursor-default"
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full border text-[0.6875rem] tabular-nums transition-colors duration-500 ease-luxe",
                    active && "border-ink bg-ink text-cream",
                    done && "border-gold bg-gold text-ivory group-hover:border-gold-deep group-hover:bg-gold-deep",
                    step.status === "review" && "border-[#b5654f]/60 text-[#a2533f]",
                    step.status === "upcoming" && "border-beige text-taupe/70",
                  )}
                >
                  {done ? <Check className="size-3.5" strokeWidth={1.8} /> : index + 1}
                </span>
                <span
                  className={cn(
                    "eyebrow text-[0.5625rem] transition-colors duration-500",
                    active ? "text-ink" : "hidden text-taupe sm:inline",
                    step.status === "upcoming" && "text-taupe/60",
                    done && "group-hover:text-ink",
                  )}
                >
                  {step.label}
                  {done && <span className="sr-only"> (listo)</span>}
                </span>
              </button>
              {!last && (
                <span aria-hidden className="relative mx-2.5 h-px flex-1 overflow-hidden bg-line sm:mx-4">
                  <span
                    className={cn(
                      "absolute inset-0 origin-left bg-gold transition-transform duration-700 ease-luxe",
                      index < activeIndex ? "scale-x-100" : "scale-x-0",
                    )}
                  />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
