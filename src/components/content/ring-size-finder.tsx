"use client";

import { AnimatePresence, motion } from "motion/react";
import { useId, useState } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

/** Equivalencias US ↔ diámetro interior ↔ circunferencia (mm). */
export const ringSizes = [
  { us: 5, diameter: 15.7, circumference: 49.3 },
  { us: 5.5, diameter: 16.1, circumference: 50.6 },
  { us: 6, diameter: 16.5, circumference: 51.9 },
  { us: 6.5, diameter: 16.9, circumference: 53.1 },
  { us: 7, diameter: 17.3, circumference: 54.4 },
  { us: 7.5, diameter: 17.7, circumference: 55.7 },
  { us: 8, diameter: 18.1, circumference: 57.0 },
  { us: 8.5, diameter: 18.5, circumference: 58.2 },
  { us: 9, diameter: 18.9, circumference: 59.5 },
] as const;

type Mode = "circumference" | "diameter";

const modes: Record<Mode, { label: string; min: number; max: number; example: string }> = {
  circumference: { label: "Circunferencia", min: 40, max: 70, example: "Ej: 54,5" },
  diameter: { label: "Diámetro", min: 13, max: 22, example: "Ej: 17,3" },
};

const mm = (value: number) => value.toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const size = (value: number) => value.toLocaleString("es-CL", { maximumFractionDigits: 1 });

/** Talla US exacta a partir del diámetro interior (fórmula estándar). */
function usFromDiameter(diameter: number) {
  return (diameter - 11.63) / 0.8128;
}

/**
 * Calculadora de tallas para anillos + tabla de equivalencias.
 * La fila que coincide con tu medida se destaca en la tabla.
 * Sin uso desde nov-2026: la tienda no vende anillos y la guía de tallas ya no la muestra.
 */
export function RingSizeFinder({ available }: { available: string[] }) {
  const [mode, setMode] = useState<Mode>("circumference");
  const [raw, setRaw] = useState("");
  const inputId = useId();
  const hintId = useId();

  const config = modes[mode];
  const value = Number.parseFloat(raw.replace(",", "."));
  const valid = Number.isFinite(value) && value >= config.min && value <= config.max;
  const diameter = valid ? (mode === "circumference" ? value / Math.PI : value) : undefined;
  const exact = diameter === undefined ? undefined : usFromDiameter(diameter);

  let nearest: number | undefined;
  let recommended: number | undefined;
  let outOfRange: "small" | "large" | undefined;
  if (exact !== undefined) {
    if (exact < 4.75) outOfRange = "small";
    else if (exact > 9.25) outOfRange = "large";
    else {
      nearest = Math.min(9, Math.max(5, Math.round(exact * 2) / 2));
      // Entre dos tallas, la mayor: es más cómoda y nuestros anillos vienen en tallas enteras.
      recommended = Math.min(9, Math.max(5, Math.ceil(exact - 0.25)));
    }
  }
  const inStock = recommended !== undefined && available.includes(String(recommended));

  return (
    <div className="grid gap-x-12 gap-y-12 lg:grid-cols-12">
      <div className="min-w-0 lg:col-span-5">
        <div className="rounded-[3px] border border-line bg-ivory p-7 md:p-10">
          <p className="eyebrow text-[0.5625rem] text-taupe">Calculadora</p>
          <h3 className="mt-3 font-serif text-[1.6rem] leading-tight text-ink">¿Ya tienes tu medida?</h3>
          <p className="mt-2 text-[0.8125rem] leading-relaxed text-taupe">
            Escríbela en milímetros y te decimos qué talla elegir.
          </p>

          <div role="radiogroup" aria-label="Tipo de medida" className="mt-7 grid grid-cols-2 rounded-full border border-line p-1">
            {(Object.keys(modes) as Mode[]).map((key) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={mode === key}
                onClick={() => setMode(key)}
                className={cn(
                  "relative h-10 rounded-full text-[0.75rem] transition-colors duration-300",
                  mode === key ? "text-cream" : "text-taupe hover:text-ink",
                )}
              >
                {mode === key && (
                  <motion.span
                    layoutId={`${inputId}-mode`}
                    className="absolute inset-0 rounded-full bg-ink"
                    transition={{ duration: 0.5, ease }}
                  />
                )}
                <span className="relative">{modes[key].label}</span>
              </button>
            ))}
          </div>

          <label htmlFor={inputId} className="eyebrow mt-7 block text-[0.625rem] text-taupe">
            {config.label} en mm
          </label>
          <div className="mt-2.5 flex items-center border-b border-ink/25 transition-colors focus-within:border-ink">
            <input
              id={inputId}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={raw}
              onChange={(event) => setRaw(event.target.value.replace(/[^\d.,]/g, "").slice(0, 5))}
              placeholder={config.example}
              aria-describedby={hintId}
              className="h-14 min-w-0 flex-1 bg-transparent font-serif text-[1.75rem] text-ink tabular-nums placeholder:text-taupe/40 focus:outline-none"
            />
            <span className="text-[0.8125rem] text-taupe">mm</span>
          </div>

          <div id={hintId} aria-live="polite" className="mt-6 min-h-[7.5rem]">
            <AnimatePresence mode="wait" initial={false}>
              {recommended !== undefined && nearest !== undefined ? (
                <motion.div
                  key={`r-${recommended}-${nearest}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.45, ease }}
                >
                  <p className="text-[0.8125rem] text-taupe">Tu talla recomendada</p>
                  <p className="mt-1 flex items-baseline gap-3 font-serif text-ink">
                    <span className="text-[3.25rem] leading-none tabular-nums">{size(recommended)}</span>
                    <span className="text-[0.875rem] text-taupe">US</span>
                  </p>
                  <p className="mt-3 text-[0.8125rem] leading-relaxed text-taupe">
                    {nearest !== recommended
                      ? `Tu medida está cerca de la talla ${size(nearest)}: te recomendamos subir a la ${size(recommended)} para mayor comodidad.`
                      : "Coincide con una de nuestras tallas."}{" "}
                    {inStock ? "Disponible en nuestros anillos." : "Escríbenos y buscamos una alternativa para ti."}
                  </p>
                </motion.div>
              ) : outOfRange ? (
                <motion.p
                  key="out"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-[0.8125rem] leading-relaxed text-taupe"
                >
                  {outOfRange === "small"
                    ? "Tu medida es menor a nuestra talla más pequeña."
                    : "Tu medida es mayor a nuestra talla más grande."}{" "}
                  Revisa que esté en milímetros o escríbenos y te ayudamos.
                </motion.p>
              ) : (
                <motion.p
                  key="idle"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-[0.8125rem] leading-relaxed text-taupe/80"
                >
                  {raw && !valid
                    ? `Ingresa un valor entre ${config.min} y ${config.max} mm.`
                    : "Si estás entre dos tallas, elige siempre la mayor."}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <div className="min-w-0 lg:col-span-7">
        <div className="overflow-hidden rounded-[3px] border border-line">
          <table className="w-full text-left">
            <caption className="sr-only">Equivalencias de tallas de anillo</caption>
            <thead className="bg-sand/70">
              <tr className="eyebrow text-[0.5625rem] text-taupe">
                <th scope="col" className="px-5 py-4 font-medium md:px-7">
                  Talla US
                </th>
                <th scope="col" className="px-3 py-4 font-medium">
                  Diámetro interior
                </th>
                <th scope="col" className="px-3 py-4 font-medium">
                  Circunferencia
                </th>
                <th scope="col" className="hidden px-5 py-4 text-right font-medium sm:table-cell md:px-7">
                  <span className="sr-only">Disponibilidad</span>
                </th>
              </tr>
            </thead>
            <tbody className="text-[0.875rem] tabular-nums">
              {ringSizes.map((row) => {
                const whole = Number.isInteger(row.us);
                const active = nearest === row.us;
                return (
                  <tr
                    key={row.us}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "border-t border-line transition-colors duration-500",
                      active ? "bg-gold/15" : whole ? "bg-ivory/70" : "bg-cream/40",
                    )}
                  >
                    <th scope="row" className="px-5 py-3.5 font-normal md:px-7">
                      <span className={cn("inline-flex items-center gap-2.5 font-serif", whole ? "text-[1.15rem] text-ink" : "text-[1rem] text-taupe")}>
                        {active && <Sparkle className="size-2 text-gold-deep" />}
                        {size(row.us)}
                      </span>
                    </th>
                    <td className={cn("px-3 py-3.5", whole ? "text-ink/85" : "text-taupe")}>{mm(row.diameter)} mm</td>
                    <td className={cn("px-3 py-3.5", whole ? "text-ink/85" : "text-taupe")}>{mm(row.circumference)} mm</td>
                    <td className="hidden px-5 py-3.5 text-right sm:table-cell md:px-7">
                      {available.includes(String(row.us)) && (
                        <span className="eyebrow rounded-full bg-gold/15 px-2.5 py-1 text-[0.5rem] text-gold-deep">
                          Disponible
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-[0.75rem] leading-relaxed text-taupe">
          Medidas de referencia. Las tallas intermedias te ayudan a ubicar tu medida; nuestros anillos vienen en
          tallas enteras.
        </p>
      </div>
    </div>
  );
}
