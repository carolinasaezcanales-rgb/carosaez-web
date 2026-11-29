/**
 * Mapeo de nuestras regiones/comunas (src/lib/chile.ts) a los códigos de cobertura de cada transportista.
 *
 * Chilexpress: API Georreferencia (GET /georeference/api/v1.0/coverage-areas?RegionCode=…&type=1). Verificada en
 * vivo (31-oct-2026): responde sin clave. Se cachea en memoria 24 h y, si la API cae, se usa la copia
 * `data/chilexpress-coverage.json` (344 comunas con cobertura).
 */
import type { RegionId } from "@/lib/chile";
import { serverEnv } from "@/server/env";
import snapshot from "./data/chilexpress-coverage.json";
import { normalizeName } from "./normalize";

/** Código de región en la API de Chilexpress ("R1"…"R16", "RM"). */
export const CHILEXPRESS_REGION_CODE: Record<RegionId, string> = {
  AP: "R15",
  TA: "R1",
  AN: "R2",
  AT: "R3",
  CO: "R4",
  VS: "R5",
  RM: "RM",
  LI: "R6",
  ML: "R7",
  NB: "R16",
  BI: "R8",
  AR: "R9",
  LR: "R14",
  LL: "R10",
  AI: "R11",
  MA: "R12",
};

/** Comunas que Chilexpress escribe distinto a la división político-administrativa oficial. */
export const CHILEXPRESS_ALIASES: Record<string, string> = {
  santiago: "santiagocentro",
  llaillay: "llayllay",
  calera: "lacalera",
  marchigue: "marchihue",
  paihuano: "paiguano",
  aysen: "aisen",
};

export type CoverageArea = { code: string; name: string };

const snapshotRegions = (snapshot as unknown as { regions: Record<string, [string, string][]> }).regions;

export function snapshotAreas(regionCode: string): CoverageArea[] {
  return (snapshotRegions[regionCode] ?? []).map(([code, name]) => ({ code, name }));
}

/** Busca el código de una comuna en una lista de áreas de cobertura. */
export function findCountyCode(areas: readonly CoverageArea[], comuna: string): string | null {
  const wanted = normalizeName(comuna);
  // Primero el nombre tal cual (p. ej. "Paihuano" ya existe hoy); luego el alias conocido.
  const exact = areas.find((a) => normalizeName(a.name) === wanted);
  if (exact) return exact.code;
  const alias = CHILEXPRESS_ALIASES[wanted];
  return alias ? (areas.find((a) => normalizeName(a.name) === alias)?.code ?? null) : null;
}

/**
 * Nombre de la comuna tal como lo escribe Chilexpress («SANTIAGO CENTRO», «NUNOA»), según la copia local; null si no
 * la cubre. Es el nombre que pide su buscador de direcciones (con el nuestro, «Santiago» no encuentra nada).
 */
export function chilexpressCountyName(region: RegionId, comuna: string): string | null {
  const regionCode = CHILEXPRESS_REGION_CODE[region];
  if (!regionCode) return null;
  const areas = snapshotAreas(regionCode);
  const code = findCountyCode(areas, comuna);
  return code ? (areas.find((area) => area.code === code)?.name ?? null) : null;
}

const TTL_MS = 24 * 60 * 60 * 1000;
const live = new Map<string, { at: number; areas: CoverageArea[] }>();

export function chilexpressBaseUrl(environment: "test" | "production" = serverEnv.carriers.chilexpress.environment) {
  return environment === "production"
    ? "https://services.wschilexpress.com"
    : "https://testservices.wschilexpress.com";
}

async function fetchAreas(regionCode: string, signal?: AbortSignal): Promise<CoverageArea[]> {
  const key = serverEnv.carriers.chilexpress.coverageKey;
  const res = await fetch(
    `${chilexpressBaseUrl()}/georeference/api/v1.0/coverage-areas?RegionCode=${encodeURIComponent(regionCode)}&type=1`,
    { headers: key ? { "Ocp-Apim-Subscription-Key": key } : {}, signal, cache: "no-store" },
  );
  if (!res.ok) throw new Error(`Chilexpress cobertura HTTP ${res.status}`);
  const json = (await res.json()) as { coverageAreas?: { countyCode: string; countyName: string }[] };
  const areas = (json.coverageAreas ?? []).map((a) => ({ code: a.countyCode, name: a.countyName }));
  if (areas.length === 0) throw new Error("Chilexpress cobertura vacía");
  return areas;
}

/**
 * Código de cobertura Chilexpress de una comuna ("PROV" = Providencia) o null si no tiene cobertura.
 * `source` indica si salió de la API (vivo) o de la copia local.
 */
export async function chilexpressCountyCode(
  region: RegionId,
  comuna: string,
  opts: { signal?: AbortSignal; preferLive?: boolean } = {},
): Promise<{ code: string | null; source: "live" | "snapshot" }> {
  const regionCode = CHILEXPRESS_REGION_CODE[region];
  if (!regionCode) return { code: null, source: "snapshot" };
  const hit = live.get(regionCode);
  if (hit && Date.now() - hit.at < TTL_MS) return { code: findCountyCode(hit.areas, comuna), source: "live" };
  if (opts.preferLive) {
    try {
      const areas = await fetchAreas(regionCode, opts.signal);
      live.set(regionCode, { at: Date.now(), areas });
      return { code: findCountyCode(areas, comuna), source: "live" };
    } catch {
      /* cae a la copia local */
    }
  }
  return { code: findCountyCode(snapshotAreas(regionCode), comuna), source: "snapshot" };
}

/** ¿Chilexpress cubre la comuna según la copia local? (para decidir si ofrecerlo en modo respaldo). */
export function chilexpressCoversSnapshot(region: RegionId, comuna: string): boolean {
  const regionCode = CHILEXPRESS_REGION_CODE[region];
  return Boolean(regionCode) && findCountyCode(snapshotAreas(regionCode), comuna) !== null;
}
