/**
 * Envíos (Chilexpress + Blue Express + retiro). API pública del módulo:
 * quoteShipping · verifyRate · createShipment · trackShipment · getShippingStatus.
 * Solo servidor. Ver README.md para endpoints, credenciales y qué está verificado.
 */
import { createHash } from "node:crypto";
import { isComunaOf, isRegionId, type RegionId } from "@/lib/chile";
import { site } from "@/lib/site";
import { serverEnv } from "@/server/env";
import type { Carrier, CarrierRate, Order, Shipment } from "@/server/types";
import { bluex, ManualShipmentRequired, trackingUrl as bluexTrackingUrl } from "./bluex";
import { chilexpress, trackingUrl as chilexpressTrackingUrl } from "./chilexpress";
import { chilexpressCoversSnapshot } from "./coverage";
import { fallbackServices } from "./fallback";
import { timeoutSignal } from "./http";
import { loadShippingSettings, type ShippingSettings } from "./settings";
import { signRate, verifyRateToken, type TokenContext } from "./token";
import type {
  CarrierClient,
  CarrierQuoteInput,
  CarrierService,
  CreateShipmentInput,
  QuoteInput,
  QuoteMode,
  QuoteResult,
  RealCarrier,
  TrackingResult,
  TrackOptions,
  VerifyContext,
} from "./types";
import { DEFAULT_UNIT_GRAMS, estimateParcel, weightBand } from "./weight";
import { zoneFor } from "./zones";

export { resolveCartMetrics } from "./cart-metrics";
export { chilexpressCountyCode, findCountyCode } from "./coverage";
export { estimateParcel, weightBand, DEFAULT_UNIT_GRAMS } from "./weight";
export type { QuoteInput, QuoteMode, QuoteResult, VerifyContext, CarrierClient } from "./types";

const CLIENTS: Record<RealCarrier, CarrierClient> = { chilexpress, bluex };
const REAL: RealCarrier[] = ["chilexpress", "bluex"];

const PICKUP: Omit<CarrierRate, "token"> = {
  carrier: "retiro",
  serviceCode: "retiro",
  serviceName: "Retiro coordinado en Providencia",
  price: 0,
  live: false,
  tier: "pickup",
  basePrice: 0,
};

function tokenContext(args: { region: string; comuna: string; subtotal: number; weightGrams: number }, settings: ShippingSettings) {
  const parcel = estimateParcel({ itemsGrams: args.weightGrams, packaging: settings.packaging });
  const ctx: TokenContext = {
    region: args.region,
    comuna: args.comuna,
    freeEligible: args.subtotal >= settings.freeShippingThreshold,
    weightBand: weightBand(parcel.billableKg),
  };
  return { parcel, ctx };
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 160);

async function servicesFor(
  client: CarrierClient,
  input: CarrierQuoteInput,
  settings: ShippingSettings,
): Promise<{ services: CarrierService[]; live: boolean; note?: string }> {
  const fallback = () => {
    if (client.id === "chilexpress" && !chilexpressCoversSnapshot(input.region, input.comuna)) return [];
    return fallbackServices(client.id, input, settings);
  };
  if (!client.canQuote()) return { services: fallback(), live: false };
  try {
    const services = await client.quote(input, timeoutSignal());
    return { services, live: true };
  } catch (error) {
    return { services: fallback(), live: false, note: `${client.id}: ${errMsg(error)}` };
  }
}

/** Cotiza y devuelve además el modo ("live" | "fallback" | "mixed") y notas de diagnóstico. */
export async function quoteShippingDetailed(input: QuoteInput): Promise<QuoteResult> {
  const settings = await loadShippingSettings();
  const base = { notes: [] as string[], freeShippingThreshold: settings.freeShippingThreshold };
  if (!isRegionId(input.region) || !isComunaOf(input.region, input.comuna)) {
    return { ...base, rates: [], mode: "fallback", billableKg: 0, notes: ["Región o comuna no válida"] };
  }
  const region = input.region as RegionId;
  const { parcel, ctx } = tokenContext(input, settings);
  const quoteInput: CarrierQuoteInput = {
    region,
    comuna: input.comuna,
    zone: zoneFor(region, input.comuna),
    billableKg: parcel.billableKg,
    dimensionsCm: parcel.dimensionsCm,
    declaredValue: Math.max(0, Math.round(input.declaredValue)),
  };

  const enabled = REAL.filter((id) => settings.carriers[id]);
  const results = await Promise.all(enabled.map((id) => servicesFor(CLIENTS[id], quoteInput, settings)));
  const notes = results.flatMap((r) => (r.note ? [r.note] : []));
  const services = results.flatMap((r) => r.services);

  // Orden: estándar por precio y plazo, luego express, luego retiro.
  const byPrice = (a: CarrierService, b: CarrierService) =>
    a.price - b.price || (a.etaDays?.max ?? 99) - (b.etaDays?.max ?? 99);
  const standard = services.filter((s) => s.tier === "standard").sort(byPrice);
  const express = services.filter((s) => s.tier === "express").sort(byPrice);

  const rates: CarrierRate[] = [...standard, ...express].map((s) => ({
    carrier: s.carrier,
    serviceCode: s.serviceCode,
    serviceName: s.serviceName,
    price: s.price,
    basePrice: s.price,
    etaDays: s.etaDays,
    live: s.live,
    tier: s.tier,
  }));

  // Tarifa plana (Ajustes → Envíos): todo envío estándar cuesta lo mismo en todo Chile, venga de la API o de la tabla.
  applyFlatShipping(rates, settings.flatShippingPrice);

  // Envío gratis sobre el umbral: el servicio estándar más barato.
  if (ctx.freeEligible) {
    const cheapest = rates.find((r) => r.tier === "standard");
    if (cheapest) cheapest.price = 0;
  }
  if (settings.carriers.retiro) rates.push({ ...PICKUP });

  for (const rate of rates) rate.token = signRate(rate, ctx);

  const liveCount = results.filter((r) => r.live).length;
  const mode: QuoteMode = enabled.length === 0 || liveCount === 0 ? "fallback" : liveCount === enabled.length ? "live" : "mixed";
  return { rates, mode, notes, billableKg: parcel.billableKg, freeShippingThreshold: settings.freeShippingThreshold };
}

/** Fija el precio de las tarifas estándar a la tarifa plana (si está definida). El express y el retiro no cambian. */
export function applyFlatShipping(rates: CarrierRate[], flat: number | null | undefined): void {
  if (flat == null || !(flat > 0)) return;
  for (const rate of rates) {
    if (rate.tier !== "standard") continue;
    rate.price = flat;
    rate.basePrice = flat;
  }
}

/** Contrato: cotiza Chilexpress + Blue Express en paralelo (timeout 6 s, respaldo por tabla) + retiro. */
export async function quoteShipping(input: QuoteInput): Promise<CarrierRate[]> {
  return (await quoteShippingDetailed(input)).rates;
}

/** Valida el token HMAC de una tarifa para esta comuna, peso y tramo de subtotal. El cliente nunca decide el precio. */
export async function verifyRate(rate: CarrierRate, ctx: VerifyContext, now = Date.now()): Promise<boolean> {
  try {
    if (rate.carrier === "propio") return false;
    const settings = await loadShippingSettings();
    if (!settings.carriers[rate.carrier as keyof ShippingSettings["carriers"]]) return false;
    if (!isRegionId(ctx.region) || !isComunaOf(ctx.region, ctx.comuna)) return false;
    const { ctx: tokenCtx } = tokenContext(ctx, settings);
    return verifyRateToken(rate, tokenCtx, now);
  } catch {
    return false;
  }
}

// ——— Creación de envío y seguimiento (admin) ———

const SIM_PREFIX = "SIM-";
const isSimulated = (n: string) => n.startsWith(SIM_PREFIX);

function simulatedShipment(order: Order): Partial<Shipment> {
  const digits = createHash("sha256").update(order.orderNumber).digest("hex").replace(/\D/g, "").padEnd(9, "0").slice(0, 9);
  return { trackingNumber: `${SIM_PREFIX}${digits}`, trackingUrl: undefined, labelUrl: undefined, reference: "SIMULADO" };
}

async function itemsGramsOf(order: Order): Promise<number> {
  const { getProduct } = await import("@/server/repos/products");
  let grams = 0;
  for (const line of order.lines) {
    const product = await getProduct(line.slug).catch(() => null);
    grams += (product && product.weightGrams > 0 ? product.weightGrams : DEFAULT_UNIT_GRAMS) * line.quantity;
  }
  return grams;
}

/**
 * Genera la OT / etiqueta del transportista. Sin claves devuelve un envío SIMULADO (reference "SIMULADO",
 * sin enlace de seguimiento ni etiqueta) para probar el flujo del admin; Blue Express con claves devuelve
 * reference "MANUAL" (se genera en app.bluex.cl). Lanza si la API real falla: el admin puede reintentar.
 */
export async function createShipment(
  order: Order,
  rate: { carrier: Carrier; serviceCode: string },
  opts: { certificateNumber?: string; sender?: CreateShipmentInput["sender"]; signal?: AbortSignal } = {},
): Promise<Partial<Shipment>> {
  if (rate.carrier === "retiro") return { reference: `RETIRO-${order.orderNumber}` };
  if (rate.carrier === "propio") return { reference: "PROPIO" };
  // Por pagar: lo despacha la tienda en la sucursal del courier, como envío por pagar; no hay OT automática.
  if (rate.carrier === "por_pagar") return { reference: "POR-PAGAR" };
  const client = CLIENTS[rate.carrier];
  if (!client.canShip()) return simulatedShipment(order);

  const settings = await loadShippingSettings();
  const parcel = estimateParcel({ itemsGrams: await itemsGramsOf(order), packaging: settings.packaging });
  try {
    return await client.createShipment(
      {
        order,
        serviceCode: rate.serviceCode,
        billableKg: parcel.billableKg,
        dimensionsCm: parcel.dimensionsCm,
        declaredValue: order.subtotal,
        certificateNumber: opts.certificateNumber,
        sender: opts.sender ?? {
          name: settings.shipping.senderName || settings.storeName || site.name,
          phone: settings.shipping.senderPhone || settings.phone || site.phone,
          email: settings.shipping.senderEmail || settings.contactEmail || site.email,
          address: settings.shipping.senderAddress || settings.address,
        },
      },
      opts.signal ?? timeoutSignal(20_000),
    );
  } catch (error) {
    if (error instanceof ManualShipmentRequired) return { reference: "MANUAL" };
    throw error;
  }
}

/** Estado e historial de un envío. Los números SIM- devuelven un historial simulado. */
export async function trackShipment(carrier: Carrier, trackingNumber: string, opts: TrackOptions = {}): Promise<TrackingResult> {
  if (isSimulated(trackingNumber)) {
    return { status: "SIMULADO", events: [{ at: "", text: "Envío simulado: no existe en ningún transportista." }] };
  }
  if (carrier !== "chilexpress" && carrier !== "bluex") return { status: "Sin seguimiento", events: [] };
  const url = carrier === "bluex" ? bluexTrackingUrl(trackingNumber) : chilexpressTrackingUrl(trackingNumber);
  const client = CLIENTS[carrier];
  if (!client.canShip()) {
    return { status: "Sin conexión con el transportista", events: [{ at: "", text: `Consulta el seguimiento en ${url}` }] };
  }
  try {
    return await client.track(trackingNumber, opts, timeoutSignal());
  } catch (error) {
    return { status: "No disponible por ahora", events: [{ at: "", text: errMsg(error) }] };
  }
}

// ——— Estado para el admin ("API conectada" / "respaldo") ———

export type ShippingStatus = {
  carriers: Record<RealCarrier, { quote: "live" | "fallback"; ship: "live" | "simulated" | "manual"; environment?: string }>;
  mode: QuoteMode;
};

export function getShippingStatus(): ShippingStatus {
  const cx = serverEnv.carriers.chilexpress;
  const carriers: ShippingStatus["carriers"] = {
    chilexpress: {
      quote: chilexpress.canQuote() ? "live" : "fallback",
      ship: chilexpress.canShip() ? "live" : "simulated",
      environment: cx.environment,
    },
    bluex: { quote: bluex.canQuote() ? "live" : "fallback", ship: bluex.canShip() ? "manual" : "simulated" },
  };
  const live = REAL.filter((id) => carriers[id].quote === "live").length;
  return { carriers, mode: live === 0 ? "fallback" : live === REAL.length ? "live" : "mixed" };
}

/** Prueba real (una cotización Providencia → Santiago Centro por transportista). Para el botón "probar conexión" del admin. */
export async function pingCarriers(): Promise<Record<RealCarrier, { ok: boolean; detail: string; ms: number }>> {
  const input: CarrierQuoteInput = {
    region: "RM",
    comuna: "Santiago",
    zone: "rm",
    billableKg: 0.5,
    dimensionsCm: { l: 16, w: 12, h: 6 },
    declaredValue: 30000,
  };
  const run = async (client: CarrierClient) => {
    const t0 = performance.now();
    if (!client.canQuote()) return { ok: false, detail: "Sin credenciales: usando tarifas de respaldo", ms: 0 };
    try {
      const rows = await client.quote(input, timeoutSignal());
      return { ok: rows.length > 0, detail: rows.length > 0 ? `${rows.length} servicio(s)` : "Sin servicios para la ruta de prueba", ms: Math.round(performance.now() - t0) };
    } catch (error) {
      return { ok: false, detail: errMsg(error), ms: Math.round(performance.now() - t0) };
    }
  };
  const [cx, bx] = await Promise.all([run(chilexpress), run(bluex)]);
  return { chilexpress: cx, bluex: bx };
}

/** Estado de Chilexpress para el admin: modo (prueba / producción / simulado), TCC y si el cotizador está activo. */
export type ChilexpressStatus = {
  /** `simulado` = sin clave de Envíos o sin TCC: las OT son SIM-… y no existen en Chilexpress. */
  mode: "test" | "production" | "simulado";
  environment: "test" | "production";
  shippingKeyConfigured: boolean;
  tccConfigured: boolean;
  quoterActive: boolean;
  trackingRutConfigured: boolean;
  originCounty: string;
};

export function getChilexpressStatus(): ChilexpressStatus {
  const cx = serverEnv.carriers.chilexpress;
  const canShip = chilexpress.canShip();
  return {
    mode: canShip ? cx.environment : "simulado",
    environment: cx.environment,
    shippingKeyConfigured: Boolean(cx.shippingKey),
    tccConfigured: Boolean(cx.card),
    quoterActive: chilexpress.canQuote(),
    trackingRutConfigured: Boolean(cx.rut) || cx.environment === "test",
    originCounty: cx.origin,
  };
}
