/**
 * Sucursales donde retirar un envío POR PAGAR, ordenadas por cercanía a la dirección de la clienta.
 *
 *  - Chilexpress: API Georreferencia oficial, `GET /georeference/api/v1.0/offices?Type=0&RegionCode=RM` (responde sin
 *    clave en el ambiente de prueba, con las oficinas reales; en producción pide la clave de «Cobertura»). Solo se
 *    ofrecen sucursales (officeType 3) que hacen «Entrega de encomiendas»: los «Pick Up» de terceros no cobran por pagar.
 *    Coordenadas, dirección y horario vienen de Chilexpress. Se recuerdan 12 h por región.
 *  - Starken y Blue Express: no tienen un listado público sin cuenta. Se sugieren los puntos que están en OpenStreetMap
 *    (copia en `data/osm-branches.json`, © colaboradores de OpenStreetMap, ODbL): son reales pero NO son todos, así que
 *    la clienta siempre puede escribir su sucursal. Cuando Caro tenga las APIs oficiales, se reemplazan aquí.
 */
import type { RegionId } from "@/lib/chile";
import type { CollectCourier } from "@/lib/shipping-collect";
import { serverEnv } from "@/server/env";
import type { GeoPoint } from "./address-check";
import { CHILEXPRESS_REGION_CODE, chilexpressBaseUrl, chilexpressCountyName } from "./coverage";
import osm from "./data/osm-branches.json";
import { requestJson, timeoutSignal } from "./http";
import { normalizeName } from "./normalize";

export type Branch = {
  /** `chilexpress:<código de oficina>` u `osm:<tipo>/<id>`. */
  id: string;
  courier: CollectCourier;
  name: string;
  address: string;
  comuna: string;
  lat: number;
  lng: number;
  /** «Lun a vie 09:00–18:00 · Sáb 10:00–14:00» (solo Chilexpress). */
  hours?: string;
  /** Kilómetros desde la dirección de la clienta (o el centro de su comuna). */
  distanceKm?: number;
  source: "chilexpress" | "openstreetmap";
};

const OFFICES_TTL_MS = 12 * 60 * 60 * 1000;
const OFFICES_TIMEOUT_MS = 8000;

type Office = {
  officeCode?: number | string;
  officeName?: string;
  officeType?: number;
  streetName?: string;
  streetNumber?: number | string;
  complement?: string;
  countyName?: string;
  latitude?: string;
  longitude?: string;
  businessHour?: { day?: string; initialStartHour?: string; initialEndHour?: string; finalStartHour?: string; finalEndHour?: string }[];
  officeServices?: { serviceDescription?: string }[];
};

const SMALL = new Set(["de", "del", "la", "las", "los", "el", "y"]);
/** «AVENIDA PROVIDENCIA» → «Avenida Providencia». */
export function titleCase(value: string | undefined): string {
  return (value ?? "")
    .toLocaleLowerCase("es")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((word, i) => (i > 0 && SMALL.has(word) ? word : word.replace(/(^|['-])(\p{L})/gu, (_, mark: string, letter: string) => mark + letter.toLocaleUpperCase("es"))))
    .join(" ");
}

const DAY = ["Lunes", "Martes", "Miercoles", "Jueves", "Viernes", "Sabado", "Domingo"];
const SHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

/** Horario semanal compacto: agrupa días seguidos con el mismo horario. */
export function compactHours(hours: Office["businessHour"]): string {
  const byDay = new Map<number, string>();
  for (const h of hours ?? []) {
    // «Miércoles» y «Miercoles» valen lo mismo: se compara sin tildes ni mayúsculas.
    const i = DAY.findIndex((d) => normalizeName(d) === normalizeName(h.day ?? ""));
    if (i < 0 || !h.initialStartHour || !h.initialEndHour) continue;
    const first = `${h.initialStartHour}–${h.initialEndHour}`;
    const second = h.finalStartHour && h.finalEndHour ? ` y ${h.finalStartHour}–${h.finalEndHour}` : "";
    byDay.set(i, first + second);
  }
  const groups: { from: number; to: number; text: string }[] = [];
  for (let i = 0; i < 7; i++) {
    const text = byDay.get(i);
    if (!text) continue;
    const last = groups.at(-1);
    if (last && last.to === i - 1 && last.text === text) last.to = i;
    else groups.push({ from: i, to: i, text });
  }
  return groups.map((g) => `${g.from === g.to ? SHORT[g.from] : `${SHORT[g.from]} a ${SHORT[g.to].toLowerCase()}`} ${g.text}`).join(" · ");
}

/** ¿La oficina entrega encomiendas por pagar? Sucursal propia con «Entrega de encomiendas». */
export function acceptsCollect(office: Office): boolean {
  if (office.officeType !== 3) return false;
  return (office.officeServices ?? []).some((s) => /entrega de encomiendas/i.test(s.serviceDescription ?? ""));
}

export function officeToBranch(office: Office): Branch | null {
  const lat = Number(office.latitude);
  const lng = Number(office.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0 || lng === 0 || !office.officeName) return null;
  const street = [titleCase(office.streetName), office.streetNumber && String(office.streetNumber) !== "0" ? String(office.streetNumber) : ""].filter(Boolean).join(" ");
  return {
    id: `chilexpress:${office.officeCode ?? office.officeName}`,
    courier: "chilexpress",
    name: `Chilexpress ${titleCase(office.officeName)}`,
    address: [street, office.complement?.trim()].filter(Boolean).join(", "),
    comuna: titleCase(office.countyName),
    lat,
    lng,
    hours: compactHours(office.businessHour) || undefined,
    source: "chilexpress",
  };
}

const officesCache = new Map<string, { at: number; branches: Branch[] }>();

async function chilexpressBranches(region: RegionId): Promise<Branch[]> {
  const code = CHILEXPRESS_REGION_CODE[region];
  if (!code) return [];
  const hit = officesCache.get(code);
  if (hit && Date.now() - hit.at < OFFICES_TTL_MS) return hit.branches;
  const key = serverEnv.carriers.chilexpress.coverageKey;
  // Con clave de Cobertura, producción; sin clave, el ambiente de prueba (mismas oficinas, responde sin clave).
  const base = chilexpressBaseUrl(key ? "production" : "test");
  try {
    const json = await requestJson<{ offices?: Office[] | null }>("GET", `${base}/georeference/api/v1.0/offices?Type=0&RegionCode=${encodeURIComponent(code)}`, {
      headers: key ? { "Ocp-Apim-Subscription-Key": key } : {},
      signal: timeoutSignal(OFFICES_TIMEOUT_MS),
      label: "Chilexpress oficinas",
    });
    const branches = (json.offices ?? []).filter(acceptsCollect).map(officeToBranch).filter((b): b is Branch => b !== null);
    if (branches.length > 0) officesCache.set(code, { at: Date.now(), branches });
    return branches.length > 0 ? branches : (hit?.branches ?? []);
  } catch (error) {
    console.warn("[envio/sucursales] Chilexpress no respondió", error instanceof Error ? error.message : "");
    return hit?.branches ?? [];
  }
}

type OsmRow = { id: string; c: string; n: string; a: string; m: string; lat: number; lng: number };
const OSM_NAMES: Record<string, string> = { starken: "Starken", bluex: "Blue Express" };

function osmBranches(courier: CollectCourier): Branch[] {
  return (osm as { branches: OsmRow[] }).branches
    // Sin calle y número no le sirve a la clienta (no sabría a dónde ir): solo los puntos con dirección.
    .filter((row) => row.c === courier && /\d/.test(row.a))
    .map((row) => ({
      id: row.id,
      courier,
      name: row.n && !/^(starken|blue ?express)$/i.test(row.n.trim()) ? row.n : `${OSM_NAMES[courier]}${row.m ? ` ${row.m}` : ""}`,
      address: row.a,
      comuna: row.m,
      lat: row.lat,
      lng: row.lng,
      source: "openstreetmap" as const,
    }));
}

/** Distancia en km entre dos puntos (haversine). */
export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Ordena por cercanía y se queda con las `limit` más cercanas dentro de `maxKm`. Sin punto de referencia: las de la comuna. */
export function nearest(branches: readonly Branch[], origin: GeoPoint | null, opts: { limit: number; maxKm: number; comuna?: string }): Branch[] {
  if (!origin) {
    const wanted = normalizeName(opts.comuna ?? "");
    return branches.filter((b) => normalizeName(b.comuna) === wanted).slice(0, opts.limit);
  }
  return branches
    .map((b) => ({ ...b, distanceKm: Math.round(distanceKm(origin, b) * 10) / 10 }))
    .filter((b) => (b.distanceKm ?? 0) <= opts.maxKm)
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0))
    .slice(0, opts.limit);
}

/** Centro aproximado de una comuna: el promedio de las sucursales Chilexpress que hay en ella. */
function comunaCenter(branches: readonly Branch[], region: RegionId, comuna: string): GeoPoint | null {
  const county = chilexpressCountyName(region, comuna);
  const wanted = normalizeName(county ?? comuna);
  const inside = branches.filter((b) => normalizeName(b.comuna) === wanted || normalizeName(b.comuna) === normalizeName(comuna));
  if (inside.length === 0) return null;
  return { lat: inside.reduce((s, b) => s + b.lat, 0) / inside.length, lng: inside.reduce((s, b) => s + b.lng, 0) / inside.length };
}

/**
 * Sucursales cercanas para retirar un envío por pagar. `origin` = coordenadas de la dirección de la clienta (si se
 * pudieron obtener); si no, el centro de su comuna. Nunca lanza.
 */
export async function branchesNear(input: { courier: CollectCourier; region: RegionId; comuna: string; origin: GeoPoint | null }): Promise<{ branches: Branch[]; origin: GeoPoint | null; complete: boolean }> {
  const chx = await chilexpressBranches(input.region);
  const origin = input.origin ?? comunaCenter(chx, input.region, input.comuna);
  if (input.courier === "chilexpress") {
    return { branches: nearest(chx, origin, { limit: 12, maxKm: 60, comuna: input.comuna }), origin, complete: true };
  }
  return { branches: nearest(osmBranches(input.courier), origin, { limit: 8, maxKm: 40 }), origin, complete: false };
}
