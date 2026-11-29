/**
 * Verificación de la dirección de despacho contra el mapa de Chilexpress (API Georreferencia, la misma de su sitio;
 * responde sin clave, verificado el 29-nov-2026):
 *   POST /georeference/api/v1.0/addresses/georeference  { countyName, streetName, number }
 *        → { statusCode: 0, data: { addressId, latitude, longitude } }  |  { statusCode: -4 } (no la encuentra)
 *   POST /georeference/api/v1.0/streets/search          { countyName, streetName, … } → { streets: [{ streetName }] }
 * `countyName` es el nombre de la comuna como lo escribe Chilexpress («SANTIAGO CENTRO», «NUNOA»).
 *
 * Es una ayuda, no una barrera: una dirección que el mapa no conoce (edificio nuevo, parcela, sector rural) se puede
 * usar igual, y si Chilexpress no responde el resultado es «unavailable» y la compra sigue.
 *
 * El servicio no es parejo: lo normal son 0,2–0,6 s por consulta, pero a ratos una consulta se queda sin respuesta
 * varios segundos (medido el 29-nov-2026, sin patrón claro). Por eso cada consulta tiene un tope corto y toda la
 * verificación un tope total; lo que no alcanza a responder se da por «no se pudo verificar».
 */
import type { RegionId } from "@/lib/chile";
import { serverEnv } from "@/server/env";
import { formatSuggestion, parseStreetAddress, rankStreets, streetCore, type ParsedStreet } from "./address-rules";
import { chilexpressBaseUrl, chilexpressCountyName } from "./coverage";
import { requestJson, timeoutSignal } from "./http";
import { upperAscii } from "./normalize";

export type AddressCheck =
  | { status: "verified" }
  | {
      status: "not_found";
      /** `street`: no conoce la calle · `number`: conoce la calle pero no ese número · `no_number`: falta el número. */
      reason: "street" | "number" | "no_number";
      /** Direcciones completas parecidas que SÍ existen («Av. Providencia 1234, depto 52»). */
      suggestions: string[];
    }
  | { status: "unavailable" };

/** Llamadas a la red, separadas para poder probar la lógica sin ella. `signal` corta la consulta al vencer el tope total. */
export type AddressLookup = {
  /** ¿Existe esa calle con ese número en la comuna? */
  locate(county: string, street: string, number: string, signal?: AbortSignal): Promise<boolean>;
  /** Nombres de calles parecidas en la comuna. */
  searchStreets(county: string, street: string, signal?: AbortSignal): Promise<string[]>;
};

/**
 * Siempre el mapa de PRODUCCIÓN de Chilexpress, aunque `CHILEXPRESS_ENV` diga «test» (así está la tienda mientras las
 * etiquetas sigan simuladas): es una consulta de solo lectura y el mapa del ambiente de prueba está incompleto (no
 * conoce, por ejemplo, Av. Libertad 500 en Viña del Mar ni Arturo Prat 250 en Temuco; medido el 29-nov-2026).
 */
const georeferenceUrl = (path: string) => `${chilexpressBaseUrl("production")}/georeference/api/v1.0/${path}`;

/** Tope de cada consulta al transportista. */
const LOOKUP_TIMEOUT_MS = 2500;
/** Tope de toda la verificación (ubicar la dirección y, si no está, buscar parecidas). */
const TOTAL_TIMEOUT_MS = 5500;

const headers = (): Record<string, string> => {
  const key = serverEnv.carriers.chilexpress.coverageKey;
  return key ? { "Ocp-Apim-Subscription-Key": key } : {};
};

type GeoreferenceResponse = { statusCode?: number; data?: { addressId?: number } | null };
type StreetsResponse = { statusCode?: number; streets?: { streetName?: string }[] | null };

export const chilexpressLookup: AddressLookup = {
  async locate(county, street, number, signal) {
    const json = await requestJson<GeoreferenceResponse>("POST", georeferenceUrl("addresses/georeference"), {
      headers: headers(),
      body: { countyName: county, streetName: upperAscii(street), number },
      signal: timeoutSignal(LOOKUP_TIMEOUT_MS, signal),
      label: "Chilexpress georreferencia",
    });
    if (json.statusCode === 0) return Number(json.data?.addressId) > 0;
    if (json.statusCode === -4) return false;
    throw new Error(`Chilexpress georreferencia: respuesta inesperada (${String(json.statusCode)})`);
  },
  async searchStreets(county, street, signal) {
    const json = await requestJson<StreetsResponse>("POST", georeferenceUrl("streets/search"), {
      headers: headers(),
      body: { countyName: county, streetName: upperAscii(street), pointsOfInterestEnabled: false, streetNameEnabled: true, roadType: 0 },
      signal: timeoutSignal(LOOKUP_TIMEOUT_MS, signal),
      label: "Chilexpress calles",
    });
    return (json.streets ?? []).map((entry) => entry.streetName ?? "").filter(Boolean);
  },
};

/** Calles parecidas que sí existen con el número escrito, como direcciones completas. */
async function suggest(
  lookup: AddressLookup,
  county: string,
  parsed: ParsedStreet,
  signal: AbortSignal,
): Promise<{ reason: "street" | "number"; suggestions: string[] }> {
  const found = await lookup.searchStreets(county, parsed.street, signal);
  const typed = streetCore(parsed.street);
  // Si la calle escrita existe tal cual, lo que falla es el número.
  const reason = found.some((name) => streetCore(name) === typed) ? "number" : "street";
  const candidates = rankStreets(parsed.street, found).filter((name) => streetCore(name) !== typed);
  const located = await Promise.all(
    candidates.map((name) => lookup.locate(county, name, parsed.number, signal).then((ok) => (ok ? name : null), () => null)),
  );
  return { reason, suggestions: located.filter((name): name is string => name !== null).map((name) => formatSuggestion(name, parsed)) };
}

const VERIFIED_TTL_MS = 12 * 60 * 60 * 1000;
const NOT_FOUND_TTL_MS = 30 * 60 * 1000;
const MAX_CACHED = 3000;
const cache = new Map<string, { until: number; result: AddressCheck }>();

function remember(key: string, result: AddressCheck, now: number): AddressCheck {
  if (cache.size >= MAX_CACHED) {
    for (const [entry, value] of cache) if (value.until <= now) cache.delete(entry);
    if (cache.size >= MAX_CACHED) cache.clear();
  }
  cache.set(key, { until: now + (result.status === "verified" ? VERIFIED_TTL_MS : NOT_FOUND_TTL_MS), result });
  return result;
}

/**
 * Verifica una dirección de despacho. Nunca lanza: si el transportista no cubre la comuna o no responde, devuelve
 * «unavailable» (no se pudo verificar, que no es lo mismo que «no existe»).
 */
export async function checkAddress(
  input: { region: RegionId; comuna: string; address: string },
  lookup: AddressLookup = chilexpressLookup,
  now = Date.now(),
): Promise<AddressCheck> {
  const county = chilexpressCountyName(input.region, input.comuna);
  if (!county) return { status: "unavailable" };
  const readings = parseStreetAddress(input.address);
  if (readings.length === 0) return { status: "not_found", reason: "no_number", suggestions: [] };

  const key = `${county}|${upperAscii(input.address)}`;
  const hit = cache.get(key);
  if (hit && hit.until > now) return hit.result;

  const deadline = AbortSignal.timeout(TOTAL_TIMEOUT_MS);
  try {
    for (const reading of readings) {
      if (await lookup.locate(county, reading.street, reading.number, deadline)) return remember(key, { status: "verified" }, now);
    }
  } catch (error) {
    console.warn("[envio/direccion] no se pudo verificar", error instanceof Error ? error.message : "");
    return { status: "unavailable" };
  }
  // El mapa respondió que no la conoce. Las parecidas son un extra: si esa búsqueda falla, se avisa igual que no se
  // encontró (sin sugerencias) y no se guarda, para volver a intentarlo la próxima vez.
  try {
    const { reason, suggestions } = await suggest(lookup, county, readings[0], deadline);
    return remember(key, { status: "not_found", reason, suggestions }, now);
  } catch (error) {
    console.warn("[envio/direccion] sin sugerencias", error instanceof Error ? error.message : "");
    return { status: "not_found", reason: "street", suggestions: [] };
  }
}

/** Solo para pruebas. */
export function clearAddressCache() {
  cache.clear();
}

/* ——— Coordenadas de una dirección (para ordenar sucursales por cercanía y ubicarlas en el mapa) ——— */

export type GeoPoint = { lat: number; lng: number };
type GeoreferenceCoords = { statusCode?: number; data?: { addressId?: number; latitude?: string | number; longitude?: string | number } | null };

const pointCache = new Map<string, { until: number; point: GeoPoint | null }>();

/**
 * Coordenadas de «calle y número» en una comuna según el mapa de Chilexpress, o null si no la encuentra o no responde.
 * Nunca lanza. Se recuerdan 12 h (las no encontradas, 30 min).
 */
export async function geocodeAddress(input: { region: RegionId; comuna: string; address: string }, now = Date.now()): Promise<GeoPoint | null> {
  const county = chilexpressCountyName(input.region, input.comuna);
  const readings = parseStreetAddress(input.address);
  if (!county || readings.length === 0) return null;
  const key = `${county}|${upperAscii(input.address)}`;
  const hit = pointCache.get(key);
  if (hit && hit.until > now) return hit.point;
  const deadline = AbortSignal.timeout(TOTAL_TIMEOUT_MS);
  try {
    for (const reading of readings) {
      const json = await requestJson<GeoreferenceCoords>("POST", georeferenceUrl("addresses/georeference"), {
        headers: headers(),
        body: { countyName: county, streetName: upperAscii(reading.street), number: reading.number },
        signal: timeoutSignal(LOOKUP_TIMEOUT_MS, deadline),
        label: "Chilexpress georreferencia",
      });
      const lat = Number(json.data?.latitude);
      const lng = Number(json.data?.longitude);
      if (json.statusCode === 0 && Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
        const point = { lat, lng };
        pointCache.set(key, { until: now + VERIFIED_TTL_MS, point });
        return point;
      }
    }
    pointCache.set(key, { until: now + NOT_FOUND_TTL_MS, point: null });
    return null;
  } catch (error) {
    console.warn("[envio/ubicar] no se pudo ubicar", error instanceof Error ? error.message : "");
    return null;
  }
}
