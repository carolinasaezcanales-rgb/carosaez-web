import type { RegionId } from "@/lib/chile";
import { normalizeName } from "./normalize";

export type Zone = "rm" | "central" | "norte" | "sur" | "extremo" | "insular";

export const ZONES: readonly Zone[] = ["rm", "central", "norte", "sur", "extremo", "insular"];

export const ZONE_LABEL: Record<Zone, string> = {
  rm: "Región Metropolitana",
  central: "Regiones centrales (Valparaíso a Biobío)",
  norte: "Norte (Arica a Coquimbo)",
  sur: "Sur (Araucanía a Los Lagos)",
  extremo: "Zonas extremas (Aysén y Magallanes)",
  insular: "Territorio insular (Isla de Pascua y Juan Fernández)",
};

const BY_REGION: Record<RegionId, Zone> = {
  RM: "rm",
  VS: "central",
  LI: "central",
  ML: "central",
  NB: "central",
  BI: "central",
  AP: "norte",
  TA: "norte",
  AN: "norte",
  AT: "norte",
  CO: "norte",
  AR: "sur",
  LR: "sur",
  LL: "sur",
  AI: "extremo",
  MA: "extremo",
};

const INSULAR = new Set(["isladepascua", "juanfernandez"]);

export function zoneFor(region: string, comuna: string): Zone {
  if (INSULAR.has(normalizeName(comuna))) return "insular";
  return BY_REGION[region as RegionId] ?? "central";
}
