"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

export type NecklaceLength = {
  /** Largo como aparece en el catálogo, p. ej. "45 cm". */
  value: string;
  name: string;
  text: string;
  /** Collares de la tienda en esta posición; `size` es su largo real según la ficha (p. ej. "40 + 5 cm"). */
  products: { name: string; href: string; size?: string }[];
};

/** Curvas del collar sobre la silueta (viewBox 400 × 300) y punto donde cae el dije. */
const curves: Record<string, { d: string; pendant: [number, number] }> = {
  "40 cm": { d: "M167 64 C170 96 186 114 200 116 C214 114 230 96 233 64", pendant: [200, 116] },
  "45 cm": { d: "M159 82 C163 122 184 150 200 154 C216 150 237 122 241 82", pendant: [200, 154] },
};

const listFormat = new Intl.ListFormat("es", { style: "long", type: "conjunction" });

/** Guía de largos de collar con silueta interactiva. */
export function NecklaceGuide({ lengths }: { lengths: NecklaceLength[] }) {
  const [selected, setSelected] = useState(lengths[0]?.value ?? "");
  const id = useId();
  const current = lengths.find((length) => length.value === selected) ?? lengths[0];

  return (
    <div className="grid items-center gap-x-12 gap-y-10 lg:grid-cols-12">
      <div className="relative lg:col-span-6">
        <div className="relative overflow-hidden rounded-[3px] bg-gradient-to-b from-blush/70 to-sand/80">
          <svg
            viewBox="0 0 400 300"
            role="img"
            aria-label={`Silueta con collares de ${listFormat.format(lengths.map((length) => length.value))}. Destacado: ${current?.value ?? ""}`}
            className="block h-auto w-full"
          >
            {/* Silueta: cuello, hombros y clavículas */}
            <g fill="none" stroke="var(--color-bronze)" strokeLinecap="round" strokeOpacity="0.5" strokeWidth="1.1">
              <path d="M168 0 C168 40 166 70 150 88 C128 110 70 118 32 130 C16 135 8 146 4 162" />
              <path d="M232 0 C232 40 234 70 250 88 C272 110 330 118 368 130 C384 135 392 146 396 162" />
              <path d="M184 120 C166 114 140 114 114 122" strokeOpacity="0.28" />
              <path d="M216 120 C234 114 260 114 286 122" strokeOpacity="0.28" />
              <path d="M200 132 L200 300" strokeOpacity="0.12" strokeDasharray="2 5" />
            </g>

            {lengths.map((length) => {
              const curve = curves[length.value];
              if (!curve) return null;
              const active = length.value === selected;
              return (
                <g key={length.value}>
                  <motion.path
                    d={curve.d}
                    fill="none"
                    stroke={active ? "var(--color-gold-deep)" : "var(--color-taupe)"}
                    strokeWidth={active ? 1.8 : 1}
                    strokeLinecap="round"
                    initial={false}
                    animate={{ pathLength: 1, opacity: active ? 1 : 0.35 }}
                    transition={{ duration: 0.8, ease }}
                    strokeDasharray={active ? undefined : "3 4"}
                  />
                  {active && (
                    <motion.path
                      key={`draw-${length.value}`}
                      d={curve.d}
                      fill="none"
                      stroke="var(--color-gold-light)"
                      strokeWidth={0.8}
                      strokeLinecap="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 1.1, ease }}
                    />
                  )}
                  <motion.g
                    initial={false}
                    animate={{ opacity: active ? 1 : 0.4, scale: active ? 1 : 0.7 }}
                    transition={{ duration: 0.6, ease }}
                    style={{ transformOrigin: `${curve.pendant[0]}px ${curve.pendant[1] + 7}px` }}
                  >
                    <circle
                      cx={curve.pendant[0]}
                      cy={curve.pendant[1] + 7}
                      r={6.5}
                      fill={active ? "var(--color-gold)" : "var(--color-ivory)"}
                      stroke="var(--color-gold-deep)"
                      strokeWidth={0.8}
                    />
                    <path
                      d={`M${curve.pendant[0]} ${curve.pendant[1] + 2.5}c.2 2.3 2 4.1 4.3 4.3-2.3.2-4.1 2-4.3 4.3-.2-2.3-2-4.1-4.3-4.3 2.3-.2 4.1-2 4.3-4.3Z`}
                      fill={active ? "var(--color-ivory)" : "var(--color-gold-deep)"}
                    />
                  </motion.g>
                  <rect
                    x={296}
                    y={curve.pendant[1] - 4}
                    width={62}
                    height={22}
                    rx={11}
                    fill="var(--color-cream)"
                    fillOpacity={active ? 0.95 : 0.7}
                  />
                  <text
                    x={327}
                    textAnchor="middle"
                    y={curve.pendant[1] + 11}
                    fill={active ? "var(--color-ink)" : "var(--color-taupe)"}
                    style={{ fontFamily: "var(--font-sans)", fontSize: 12, letterSpacing: "0.12em", fontWeight: active ? 600 : 400 }}
                  >
                    {length.value.toUpperCase()}
                  </text>
                  <line
                    x1={curve.pendant[0] + 12}
                    x2={296}
                    y1={curve.pendant[1] + 7}
                    y2={curve.pendant[1] + 7}
                    stroke="var(--color-taupe)"
                    strokeOpacity={active ? 0.55 : 0.18}
                    strokeWidth={0.6}
                    strokeDasharray="1 3"
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="lg:col-span-5 lg:col-start-8">
        <div
          role="radiogroup"
          aria-label="Largo del collar"
          className="grid gap-2"
          style={{ gridTemplateColumns: `repeat(${Math.max(lengths.length, 1)}, minmax(0, 1fr))` }}
        >
          {lengths.map((length) => {
            const active = length.value === selected;
            return (
              <button
                key={length.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelected(length.value)}
                onMouseEnter={() => setSelected(length.value)}
                className={cn(
                  "flex flex-col items-center rounded-[3px] border px-2 py-4 transition-colors duration-300",
                  active ? "border-ink bg-ink text-cream" : "border-line bg-ivory/60 text-ink hover:border-beige",
                )}
              >
                <span className="font-serif text-[1.4rem] leading-none tabular-nums">{length.value}</span>
                <span className={cn("eyebrow mt-2 text-[0.5rem]", active ? "text-gold-light" : "text-taupe")}>
                  {length.name}
                </span>
              </button>
            );
          })}
        </div>

        <div aria-live="polite" className="mt-8 min-h-[12rem]">
          <AnimatePresence mode="wait" initial={false}>
            {current && (
              <motion.div
                key={current.value}
                id={`${id}-detalle`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.45, ease }}
              >
                <h3 className="font-serif text-display-sm text-ink">
                  {current.value} <em className="text-bronze">· {current.name.toLowerCase()}</em>
                </h3>
                <p className="mt-4 text-[0.9375rem] leading-relaxed text-taupe">{current.text}</p>
                {current.products.length > 0 && (
                  <p className="mt-6 text-[0.8125rem] leading-relaxed text-taupe">
                    <span className="eyebrow mr-2 text-[0.5625rem] text-ink">Disponible en</span>
                    {current.products.map((product, index) => (
                      <span key={product.href}>
                        <Link href={product.href} className="text-ink link-underline hover:text-bronze">
                          {product.name}
                        </Link>
                        {product.size && <span className="tabular-nums"> ({product.size})</span>}
                        {index < current.products.length - 1 ? ", " : ""}
                      </span>
                    ))}
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
