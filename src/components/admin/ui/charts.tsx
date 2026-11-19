"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type ChartPoint = { label: string; value: number; detail?: string };

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    setWidth(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Escala "bonita": máximo redondeado y paso. */
function niceScale(max: number, ticks = 4) {
  if (max <= 0) return { top: 1, step: 1 / ticks };
  const raw = max / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  return { top: step * ticks, step };
}

const compact = new Intl.NumberFormat("es-CL", { notation: "compact", maximumFractionDigits: 1 });
export const compactNumber = (n: number) => compact.format(n);

/** Mini gráfico de tendencia. Decorativo: el valor siempre va escrito al lado. */
export function Sparkline({
  values,
  className,
  stroke = "var(--adm-chart-1)",
}: {
  values: number[];
  className?: string;
  stroke?: string;
}) {
  if (values.length < 2) return null;
  const w = 96;
  const h = 28;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - min) / span) * (h - 6)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-7 w-24", className)} aria-hidden>
      <path d={d} fill="none" stroke={stroke} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r={2.4} fill={stroke} stroke="var(--color-ivory)" strokeWidth={1.5} />
    </svg>
  );
}

type ChartProps = {
  data: ChartPoint[];
  formatValue: (n: number) => string;
  /** Nombre de la medida (tooltip y tabla accesible). */
  measure: string;
  ariaLabel: string;
  height?: number;
  className?: string;
};

const M = { top: 12, right: 12, bottom: 26, left: 44 };

function ChartFrame({
  data,
  formatValue,
  measure,
  ariaLabel,
  height = 240,
  className,
  kind,
}: ChartProps & { kind: "area" | "bars" }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const id = useId();
  const n = data.length;
  const innerW = Math.max(0, width - M.left - M.right);
  const innerH = height - M.top - M.bottom;
  const { top, step } = niceScale(Math.max(...data.map((d) => d.value), 0));
  const y = (v: number) => M.top + innerH - (v / top) * innerH;
  const slot = n ? innerW / n : 0;
  const x = (i: number) => (kind === "bars" ? M.left + slot * i + slot / 2 : M.left + (n > 1 ? (innerW * i) / (n - 1) : innerW / 2));
  const yTicks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(innerW / 72))));

  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.value).toFixed(1)}`).join(" ");
  const area = n ? `${line} L${x(n - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z` : "";

  const indexFromEvent = (clientX: number, rect: DOMRect) => {
    const rel = clientX - rect.left - M.left;
    if (kind === "bars") return Math.min(n - 1, Math.max(0, Math.floor(rel / slot)));
    return Math.min(n - 1, Math.max(0, Math.round((rel / (innerW || 1)) * (n - 1))));
  };

  const a = active !== null ? data[active] : null;
  const total = data.reduce((s, d) => s + d.value, 0);

  return (
    <div ref={ref} className={cn("relative w-full", className)} style={{ height }}>
      {width > 0 && n > 0 && (
        <>
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={`${ariaLabel}. ${measure} total: ${formatValue(total)}.`}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") setActive((p) => Math.min(n - 1, (p ?? -1) + 1));
              else if (e.key === "ArrowLeft") setActive((p) => Math.max(0, (p ?? n) - 1));
              else if (e.key === "Escape") setActive(null);
            }}
            onBlur={() => setActive(null)}
            onPointerMove={(e) => setActive(indexFromEvent(e.clientX, e.currentTarget.getBoundingClientRect()))}
            onPointerLeave={() => setActive(null)}
            className="block touch-pan-y overflow-visible rounded-[2px] focus-visible:outline-1 focus-visible:outline-gold-deep"
          >
            <defs>
              <linearGradient id={`${id}-fill`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--adm-chart-1)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--adm-chart-1)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            {yTicks.map((t) => (
              <g key={t}>
                <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} strokeDasharray={t === 0 ? undefined : "2 4"} />
                <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-taupe text-[10px]">
                  {compactNumber(t)}
                </text>
              </g>
            ))}
            {data.map((d, i) =>
              i % labelEvery === 0 ? (
                <text key={i} x={x(i)} y={height - 7} textAnchor="middle" className="fill-taupe text-[10px]">
                  {d.label}
                </text>
              ) : null,
            )}
            {kind === "area" ? (
              <>
                <path d={area} fill={`url(#${id}-fill)`} />
                <path d={line} fill="none" stroke="var(--adm-chart-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              </>
            ) : (
              data.map((d, i) => {
                const bw = Math.max(2, Math.min(28, slot - 6));
                const h = Math.max(d.value > 0 ? 2 : 0, y(0) - y(d.value));
                const r = Math.min(4, bw / 2, h);
                return (
                  <path
                    key={i}
                    d={`M${x(i) - bw / 2} ${y(0)} V${y(0) - h + r} Q${x(i) - bw / 2} ${y(0) - h} ${x(i) - bw / 2 + r} ${y(0) - h} H${x(i) + bw / 2 - r} Q${x(i) + bw / 2} ${y(0) - h} ${x(i) + bw / 2} ${y(0) - h + r} V${y(0)} Z`}
                    fill="var(--adm-chart-1)"
                    opacity={active === null || active === i ? 1 : 0.45}
                  />
                );
              })
            )}
            {a && active !== null && (
              <g pointerEvents="none">
                <line x1={x(active)} x2={x(active)} y1={M.top} y2={y(0)} stroke="var(--color-taupe)" strokeWidth={1} strokeDasharray="3 3" opacity={0.6} />
                {kind === "area" && (
                  <circle cx={x(active)} cy={y(a.value)} r={4.5} fill="var(--adm-chart-1)" stroke="var(--color-ivory)" strokeWidth={2} />
                )}
              </g>
            )}
          </svg>
          {a && active !== null && (
            <div
              role="status"
              className="pointer-events-none absolute z-10 min-w-36 rounded-[3px] border border-line bg-ivory px-3 py-2 text-[0.75rem] shadow-[0_12px_30px_-12px_rgba(59,50,42,0.35)]"
              style={{
                left: Math.min(Math.max(x(active), 70), width - 70),
                top: Math.max(0, y(a.value) - 12),
                transform: "translate(-50%, -100%)",
              }}
            >
              <p className="text-taupe">{a.detail ?? a.label}</p>
              <p className="tnum mt-0.5 font-medium text-ink">
                {measure}: {formatValue(a.value)}
              </p>
            </div>
          )}
          <table className="sr-only">
            <caption>{ariaLabel}</caption>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>{measure}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d, i) => (
                <tr key={i}>
                  <td>{d.detail ?? d.label}</td>
                  <td>{formatValue(d.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

export function AreaChart(props: ChartProps) {
  return <ChartFrame {...props} kind="area" />;
}

export function BarChart(props: ChartProps) {
  return <ChartFrame {...props} kind="bars" />;
}

/** Barras horizontales con etiqueta y valor (estados, top productos). Nunca solo color: cada fila lleva texto. */
export function HBars({
  items,
  format = "int",
  className,
}: {
  items: { label: string; value: number; sub?: string }[];
  /** "int" (1.234) o "price" ($1.234). Texto, no función: se usa desde Server Components. */
  format?: "int" | "price";
  className?: string;
}) {
  const formatValue = (n: number) => (format === "price" ? `$${new Intl.NumberFormat("es-CL").format(Math.round(n))}` : new Intl.NumberFormat("es-CL").format(Math.round(n)));
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className={cn("space-y-3.5", className)}>
      {items.map((item) => (
        <li key={item.label}>
          <div className="flex items-baseline justify-between gap-3 text-[0.8125rem]">
            <span className="min-w-0 truncate text-ink">{item.label}</span>
            <span className="tnum shrink-0 text-taupe">{formatValue(item.value)}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sand" aria-hidden>
            <div className="h-full rounded-full bg-(--adm-chart-1)" style={{ width: `${Math.max(3, (item.value / max) * 100)}%` }} />
          </div>
          {item.sub && <p className="mt-1 text-[0.6875rem] text-taupe">{item.sub}</p>}
        </li>
      ))}
    </ul>
  );
}
