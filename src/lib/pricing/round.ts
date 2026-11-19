import type { PsychologicalRounding } from "./params";

/** Todos los precios «psicológicos» alrededor de `x` (…990 y, bajo `lowBelow`, también …490). */
function candidates(x: number, r: PsychologicalRounding): number[] {
  const base = Math.floor(x / 1000);
  const out: number[] = [];
  for (let k = Math.max(0, base - 2); k <= base + 2; k++) {
    const high = k * 1000 + r.endingHigh;
    if (high > 0) out.push(high);
    const low = k * 1000 + r.endingLow;
    if (low > 0 && low < r.lowBelow) out.push(low);
  }
  return [...new Set(out)].sort((a, b) => a - b);
}

/** Terminado psicológico más cercano (empate → hacia arriba). Sin redondeo activo: entero más cercano. */
export function roundNearest(x: number, r: PsychologicalRounding): number {
  if (!r.enabled || !Number.isFinite(x)) return Math.round(x);
  const list = candidates(x, r);
  let best = list[0] ?? Math.round(x);
  for (const c of list) {
    const d = Math.abs(c - x);
    const bd = Math.abs(best - x);
    if (d < bd || (d === bd && c > best)) best = c;
  }
  return best;
}

/** Primer terminado psicológico igual o superior a `x` (para pisos que no deben bajar de un margen). */
export function roundUp(x: number, r: PsychologicalRounding): number {
  if (!r.enabled || !Number.isFinite(x)) return Math.ceil(x);
  const found = candidates(x, r).find((c) => c >= x);
  return found ?? Math.ceil(x);
}

/** Siguiente terminado psicológico estrictamente mayor que `x`. */
export function nextAbove(x: number, r: PsychologicalRounding): number {
  if (!r.enabled) return Math.floor(x) + 1;
  return candidates(x + 1, r).find((c) => c > x) ?? Math.floor(x) + 1;
}
