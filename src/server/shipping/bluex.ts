/**
 * Cliente Blue Express.
 *
 * Contrato tomado del código fuente del plugin oficial "bluex-for-woocommerce" (WordPress.org, 2025):
 *  - Base:      https://eplin.api.blue.cl            (QA: eplin.api.qa.blue.cl)
 *  - Geo:       POST /api/ecommerce/comunas/v1/bxgeo  { address, type, shop, regionCode, agencyId } → { regionCode, districtCode, porcentageDeExito }
 *  - Cotizar:   POST /eplin/pricing/v1 (cabeceras x-api-key y price = valor declarado)
 *               { from:{country,district}, to:{country,state,district}, serviceType:"EX"|"PY", domain,
 *                 datosProducto:{ producto:"P", familiaProducto:"PAQU", bultos:[{ancho,largo,alto,pesoFisico}] } }
 *               → { code:"00"|"01", data:{ total, promiseDay, nameService, isShipmentFree } }
 *  - Seguimiento público: https://www.blue.cl/seguimiento/?n_seguimiento=<N°>
 * NO verificado con credenciales reales (no tenemos). Blue Express no publica API abierta de generación de
 * etiquetas ni de seguimiento: se entregan solo a clientes con contrato (manual de integración privado), así que
 * `createShipment` y `track` NO están implementados contra una API: el envío se genera en app.bluex.cl y el
 * N° de seguimiento se ingresa a mano en el admin.
 * Las cabeceras BX-TOKEN / BX-USERCODE / BX-CLIENT_ACCOUNT se envían si están configuradas (recordadas de la API
 * antigua apigw.bluex.cl; no confirmadas).
 */
import { serverEnv } from "@/server/env";
import type { Shipment } from "@/server/types";
import { requestJson } from "./http";
import { normalizeName, upperAscii } from "./normalize";
import type { CarrierClient, CarrierQuoteInput, CarrierService, TrackingResult } from "./types";

const cfg = () => serverEnv.carriers.bluex;

export class ManualShipmentRequired extends Error {
  constructor() {
    super("Blue Express no tiene API pública de etiquetas: genera el envío en app.bluex.cl e ingresa el N° de seguimiento.");
  }
}

function headers() {
  const c = cfg();
  const h: Record<string, string> = { "x-api-key": c.apiKey };
  if (c.token) h["BX-TOKEN"] = c.token;
  if (c.user) h["BX-USERCODE"] = c.user;
  if (c.accountId) h["BX-CLIENT_ACCOUNT"] = c.accountId;
  return h;
}

type GeoResponse = { regionCode?: string; districtCode?: string; porcentageDeExito?: string };
type PricingResponse = {
  code?: string;
  message?: string;
  data?: { total?: number | string; promiseDay?: number | string; nameService?: string; isShipmentFree?: boolean };
};

const geoCache = new Map<string, string>();

async function districtCode(regionIso: string, comuna: string, signal?: AbortSignal): Promise<string> {
  const key = `${regionIso}|${normalizeName(comuna)}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const geo = await requestJson<GeoResponse>("POST", `${cfg().baseUrl}/api/ecommerce/comunas/v1/bxgeo`, {
    label: "Blue Express geo",
    headers: headers(),
    signal,
    body: { address: upperAscii(comuna), type: "woocommerce", shop: cfg().domain || cfg().accountId, regionCode: regionIso, agencyId: "" },
  });
  const pct = Number.parseInt(String(geo.porcentageDeExito ?? "100"), 10);
  if (!geo.districtCode || (Number.isFinite(pct) && pct < 80)) throw new Error("Blue Express no reconoció la comuna");
  geoCache.set(key, geo.districtCode);
  return geo.districtCode;
}

async function originDistrict(signal?: AbortSignal): Promise<string> {
  const origin = cfg().origin.trim();
  // Un código de distrito de Blue son 3–4 letras ("SCL"); un nombre ("Providencia") se resuelve por geolocalización.
  if (/^[A-Z]{3,4}$/.test(origin)) return origin;
  return districtCode("RM", origin, signal);
}

const SERVICES = {
  EX: { code: "BX-EX", name: "Blue Express · Express", tier: "standard" as const },
  PY: { code: "BX-PY", name: "Blue Express · Priority", tier: "express" as const },
};

export const bluex: CarrierClient = {
  id: "bluex",

  canQuote: () => Boolean(cfg().apiKey && (cfg().domain || cfg().accountId)),
  canShip: () => Boolean(cfg().apiKey && cfg().token && cfg().accountId),

  async quote(input: CarrierQuoteInput, signal): Promise<CarrierService[]> {
    const [from, to] = await Promise.all([originDistrict(signal), districtCode(input.region, input.comuna, signal)]);
    const types: ("EX" | "PY")[] = input.zone === "rm" ? ["EX", "PY"] : ["EX"];
    const results = await Promise.allSettled(
      types.map((serviceType) =>
        requestJson<PricingResponse>("POST", `${cfg().baseUrl}/eplin/pricing/v1`, {
          label: "Blue Express cotizador",
          headers: { ...headers(), price: String(Math.round(input.declaredValue)) },
          signal,
          body: {
            from: { country: "CL", district: from },
            to: { country: "CL", state: input.region, district: to },
            serviceType,
            domain: cfg().domain || cfg().accountId,
            datosProducto: {
              producto: "P",
              familiaProducto: "PAQU",
              bultos: [
                {
                  ancho: Math.max(1, Math.ceil(input.dimensionsCm.w)),
                  largo: Math.max(1, Math.ceil(input.dimensionsCm.l)),
                  alto: Math.max(1, Math.ceil(input.dimensionsCm.h)),
                  pesoFisico: input.billableKg,
                },
              ],
            },
          },
        }),
      ),
    );
    const out: CarrierService[] = [];
    results.forEach((result, i) => {
      if (result.status !== "fulfilled") return;
      const res = result.value;
      if ((res.code !== "00" && res.code !== "01") || !res.data) return;
      const price = Math.round(Number(res.data.total));
      if (!Number.isFinite(price) || price < 0) return;
      const days = Number.parseInt(String(res.data.promiseDay ?? ""), 10);
      const svc = SERVICES[types[i]];
      out.push({
        carrier: "bluex",
        serviceCode: svc.code,
        serviceName: svc.name,
        price,
        etaDays: Number.isFinite(days) && days > 0 ? { min: days, max: days } : undefined,
        live: true,
        tier: svc.tier,
      });
    });
    // Si todas las llamadas fallaron, propaga el primer error para que el índice use el respaldo.
    if (out.length === 0) {
      const failed = results.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
      if (failed) throw failed.reason;
    }
    return out;
  },

  async createShipment(): Promise<Partial<Shipment>> {
    throw new ManualShipmentRequired();
  },

  async track(trackingNumber: string): Promise<TrackingResult> {
    return {
      status: "Consulta el seguimiento en blue.cl",
      events: [{ at: "", text: `Seguimiento: ${trackingUrl(trackingNumber)}` }],
    };
  },
};

export const trackingUrl = (n: string) => `https://www.blue.cl/seguimiento/?n_seguimiento=${encodeURIComponent(n)}`;
