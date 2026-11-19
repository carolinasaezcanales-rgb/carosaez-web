/**
 * Cliente Chilexpress (portal developers.wschilexpress.com, Azure API Management).
 *
 * Verificado el 1-nov-2026 contra el ambiente de PRUEBA con la clave de Envíos de la dueña: generar OT + etiqueta,
 * seguimiento, consulta y cierre de certificado. Georreferencia responde sin clave. El Cotizador (rates/courier)
 * responde 401 con la clave de Envíos (hace falta suscribirse al producto "Cotizador"): sigue sin verificar.
 * Detalle y resultados en README.md.
 */
import type { RegionId } from "@/lib/chile";
import { serverEnv } from "@/server/env";
import type { Shipment } from "@/server/types";
import { fitAddress, splitStreet } from "./address";
import { chilexpressBaseUrl, chilexpressCountyCode } from "./coverage";
import { HttpError, requestJson } from "./http";
import { saveLabelObject } from "./labels";
import { upperAscii } from "./normalize";
import type { CarrierClient, CarrierQuoteInput, CarrierService, CreateShipmentInput, TrackingPhase, TrackingResult, TrackOptions } from "./types";

const cfg = () => serverEnv.carriers.chilexpress;

/** Tipos de etiqueta de `header.labelType` (verificado en PRUEBA): 0 sin etiqueta, 1 EPL, 2 JPEG 500×250 (baja resolución), 3 ZPL, 4 PDF A4. */
export const LABEL_TYPE_PDF = 4;

/** Error de Chilexpress con código estable (para la API admin y el reintento) y mensaje en español. */
export class ChilexpressError extends Error {
  readonly code: string;
  readonly opts: { retryable?: boolean; carrierCode?: number };
  constructor(code: string, message: string, opts: { retryable?: boolean; carrierCode?: number } = {}) {
    super(message);
    this.name = "ChilexpressError";
    this.code = code;
    this.opts = opts;
  }
  get retryable() {
    return Boolean(this.opts.retryable);
  }
}

/** Traduce un `statusCode`/`statusDescription` de Chilexpress (errores de negocio) a un código estable y un mensaje claro. */
export function mapBusinessError(statusCode: number | undefined, description = "", errors?: unknown): ChilexpressError {
  const d = description.toLowerCase();
  const detail = Array.isArray(errors) && errors.length ? ` (${errors.slice(0, 3).join("; ")})` : "";
  const carrierCode = statusCode;
  const make = (code: string, message: string) => new ChilexpressError(code, message, { carrierCode });
  if (statusCode === -3 && (d.includes("tcc") || d.includes("tarjeta"))) {
    return make("INVALID_TCC", "La tarjeta de cliente Chilexpress (TCC) no es válida o está en 0. Revisa CHILEXPRESS_CARD_NUMBER y que la TCC tenga cupo.");
  }
  if (statusCode === -2) {
    return d.includes("origen")
      ? make("ORIGIN_NO_COVERAGE", "Chilexpress no tiene cobertura en la comuna de origen configurada (CHILEXPRESS_ORIGIN_COUNTY).")
      : make("NO_COVERAGE", "Chilexpress no tiene cobertura en la comuna de destino del pedido.");
  }
  if (statusCode === -106 || d.includes("telef")) return make("INVALID_PHONE", "Chilexpress rechazó el teléfono de contacto: debe tener entre 9 y 12 dígitos.");
  if (statusCode === -4) return make("INVALID_PACKAGE", "Chilexpress rechazó el peso o las medidas del paquete.");
  if (statusCode === -33) return make("INVALID_DECLARED_VALUE", "Chilexpress rechazó el valor declarado (debe ser mayor que 0).");
  if (statusCode === -5) return make("SERVICE_UNAVAILABLE", "El servicio de Chilexpress elegido no está disponible entre el origen y el destino de este pedido.");
  if (statusCode === -17) return make("INVALID_LABEL_TYPE", "Chilexpress no reconoce el tipo de etiqueta solicitado.");
  if (statusCode === -40) return make("TRACKING_RUT_MISMATCH", "La OT no corresponde al RUT configurado (CHILEXPRESS_RUT): es el RUT del titular de la TCC.");
  if (statusCode === -41) return make("TRACKING_NOT_AVAILABLE", "Chilexpress aún no tiene disponible el seguimiento de esta OT.");
  if (statusCode === 90) return make("INVALID_REQUEST", `Chilexpress rechazó los datos del envío${detail || ": falta información obligatoria"}.`);
  if (d.includes("direcci") || d.includes("calle")) return make("ADDRESS_NOT_FOUND", "Chilexpress no encontró la dirección de destino: revisa calle y número del pedido.");
  if (d.includes("cobertura")) return make("NO_COVERAGE", "Chilexpress no tiene cobertura para esa dirección.");
  return make("CARRIER_ERROR", `Chilexpress respondió: ${description || "error desconocido"}${statusCode !== undefined ? ` (código ${statusCode})` : ""}.`);
}

/** Convierte cualquier fallo de red/HTTP en un `ChilexpressError` (reintentable cuando corresponde). */
export function toChilexpressError(error: unknown): ChilexpressError {
  if (error instanceof ChilexpressError) return error;
  if (error instanceof HttpError) {
    const body = (error.body ?? {}) as { statusCode?: number; statusDescription?: string; errors?: unknown; message?: string };
    if (error.status === 401 || error.status === 403) {
      return new ChilexpressError("CARRIER_AUTH", "Chilexpress rechazó la clave (401/403): revisa que la clave sea del producto Envíos y esté activa.");
    }
    if (error.status >= 500 || error.status === 429) {
      return new ChilexpressError("CARRIER_UNAVAILABLE", `Chilexpress no está disponible por ahora (HTTP ${error.status}).`, { retryable: true });
    }
    if (typeof body.statusCode === "number") return mapBusinessError(body.statusCode, body.statusDescription, body.errors);
    return new ChilexpressError("CARRIER_ERROR", `Chilexpress respondió HTTP ${error.status}${body.message ? `: ${body.message}` : ""}.`);
  }
  const name = (error as { name?: string })?.name;
  if (name === "TimeoutError" || name === "AbortError") {
    return new ChilexpressError("CARRIER_TIMEOUT", "Chilexpress no respondió a tiempo.", { retryable: true });
  }
  const msg = error instanceof Error ? error.message : String(error);
  if (error instanceof TypeError || /fetch failed|ECONN|ENOTFOUND|EAI_AGAIN|socket/i.test(msg)) {
    return new ChilexpressError("CARRIER_UNAVAILABLE", "No pudimos conectar con Chilexpress.", { retryable: true });
  }
  return new ChilexpressError("CARRIER_ERROR", msg.slice(0, 200));
}

/** Teléfono chileno a 9 dígitos (quita +56 / 56 y espacios). Devuelve "" si no se puede completar 9 dígitos. */
export function normalizePhone(raw: string): string {
  let digits = (raw ?? "").replace(/\D/g, "");
  if (digits.startsWith("56") && digits.length >= 11) digits = digits.slice(2);
  if (digits.length > 9) digits = digits.slice(-9);
  return digits.length === 9 ? digits : "";
}

/** Nombre de contacto: sin signos raros, 2–50 caracteres. */
export function contactName(raw: string, fallback = "Cliente"): string {
  const clean = upperAscii(raw ?? "").replace(/[^A-Z0-9 .'-]/g, "").slice(0, 50).trim();
  return clean.length >= 2 ? clean : fallback;
}

const money = (n: number) => String(Math.max(1, Math.round(Number.isFinite(n) ? n : 0)));
const weight2 = (kg: number) => Math.max(0.1, Math.round(kg * 100) / 100).toFixed(2);
const dim = (cm: number) => String(Math.max(1, Math.round(cm)));

/** Estado de Chilexpress → fase. Los textos reales conocidos: "EN PRE-RECEPCION"; el resto se clasifica por palabras clave. */
export function classifyStatus(status: string, opts: { deliveredAt?: string; eventCount?: number } = {}): TrackingPhase {
  const s = upperAscii(status);
  if (!s) return "unknown";
  if (/NO ENTREGAD|DEVUELT|DEVOLUCION|RECHAZ|EXTRAVI|SINIESTR|ROBO|DANAD|DAÑAD|NO UBICAD|DIRECCION INCORRECTA|AUSENTE/.test(s)) return "incident";
  if (opts.deliveredAt || /^ENTREGAD|ENTREGA EFECTIVA|ENTREGADO/.test(s)) return "delivered";
  if (/PRE-?RECEPCION|PRE RECEPCION|GENERAD|CREAD|PENDIENTE DE RETIRO|SIN MOVIMIENTO/.test(s)) return "pending";
  return "in_transit";
}

/** RUT del titular de la TCC (sin puntos ni DV). En PRUEBA la TCC pública pertenece a CHILEXPRESS SA (96756430). */
const trackingRut = () => cfg().rut || (cfg().environment === "test" ? "96756430" : "");


/** Servicios de entrega a domicilio. 2 = Prioritario, 3 = Express, 4 = Extendido, 5 = Extremos (6, 7 y LDEV son devoluciones). */
const STANDARD_CODES = new Set([3, 4, 5]);
const EXPRESS_CODE = 2;

type RateOption = { serviceTypeCode: number | string; serviceDescription?: string; serviceValue: number | string; finalWeight?: string };
type Envelope<T> = { statusCode?: number; statusDescription?: string; errors?: unknown; data?: T };

function titleCase(value: string) {
  const v = value.trim().toLowerCase();
  return v.charAt(0).toUpperCase() + v.slice(1);
}

function assertOk(res: Envelope<unknown>, label: string) {
  if (res.statusCode !== undefined && res.statusCode !== 0) {
    throw new Error(`${label}: ${res.statusDescription ?? "error"} (${res.statusCode})`);
  }
}

/** Plazos de referencia por tipo de servicio y zona: la API de tarifas no los entrega de forma documentada. */
const ETA_BY_CODE: Record<number, { min: number; max: number }> = {
  2: { min: 1, max: 1 },
  3: { min: 1, max: 3 },
  4: { min: 3, max: 5 },
  5: { min: 5, max: 8 },
};

export const chilexpress: CarrierClient = {
  id: "chilexpress",

  canQuote: () => Boolean(cfg().ratesKey),
  canShip: () => Boolean(cfg().shippingKey && cfg().card),

  async quote(input: CarrierQuoteInput, signal): Promise<CarrierService[]> {
    const dest = await chilexpressCountyCode(input.region, input.comuna, { signal, preferLive: true });
    if (!dest.code) return [];
    const res = await requestJson<Envelope<{ courierServiceOptions?: RateOption[] }>>(
      "POST",
      `${chilexpressBaseUrl(cfg().ratesEnvironment || undefined)}/rating/api/v1.0/rates/courier`,
      {
        label: "Chilexpress cotizador",
        headers: { "Ocp-Apim-Subscription-Key": cfg().ratesKey },
        signal,
        body: {
          originCountyCode: cfg().origin,
          destinationCountyCode: dest.code,
          package: {
            weight: input.billableKg.toFixed(2),
            height: String(input.dimensionsCm.h),
            width: String(input.dimensionsCm.w),
            length: String(input.dimensionsCm.l),
          },
          productType: 3, // encomienda
          contentType: 1,
          declaredWorth: String(Math.round(input.declaredValue)),
          deliveryTime: 0, // todos los plazos
        },
      },
    );
    assertOk(res, "Chilexpress cotizador");
    const options = (res.data?.courierServiceOptions ?? [])
      .map((o) => ({
        code: Number(o.serviceTypeCode),
        name: titleCase(o.serviceDescription ?? ""),
        price: Math.round(Number(o.serviceValue)),
      }))
      .filter((o) => Number.isFinite(o.price) && o.price > 0);

    const out: CarrierService[] = [];
    const standard = options.filter((o) => STANDARD_CODES.has(o.code)).sort((a, b) => a.price - b.price)[0];
    if (standard) {
      out.push({
        carrier: "chilexpress",
        serviceCode: `CHX-${standard.code}`,
        serviceName: `Chilexpress · ${standard.name || "Estándar"}`,
        price: standard.price,
        etaDays: ETA_BY_CODE[standard.code],
        live: true,
        tier: "standard",
      });
    }
    const express = options.find((o) => o.code === EXPRESS_CODE);
    if (express && input.zone === "rm") {
      out.push({
        carrier: "chilexpress",
        serviceCode: `CHX-${EXPRESS_CODE}`,
        serviceName: `Chilexpress · ${express.name || "Prioritario"}`,
        price: express.price,
        etaDays: ETA_BY_CODE[EXPRESS_CODE],
        live: true,
        tier: "express",
      });
    }
    return out;
  },

  async createShipment(input: CreateShipmentInput, signal): Promise<Partial<Shipment>> {
    const { order } = input;
    const dest = await chilexpressCountyCode(order.address.region as RegionId, order.address.comuna, { signal, preferLive: true });
    if (!dest.code) throw new ChilexpressError("NO_COVERAGE", "Chilexpress no tiene cobertura en la comuna de destino del pedido.");
    const serviceDeliveryCode = input.serviceCode.replace("CHX-", "");
    if (!/^[2-5]$/.test(serviceDeliveryCode)) {
      throw new ChilexpressError("SERVICE_UNAVAILABLE", `El servicio «${input.serviceCode}» no es de Chilexpress (válidos: 2 Prioritario, 3 Express, 4 Extendido, 5 Extremos).`);
    }
    const phoneTo = normalizePhone(order.customer.phone);
    if (!phoneTo) throw new ChilexpressError("INVALID_PHONE", `El teléfono del cliente («${order.customer.phone}») no tiene 9 dígitos: corrígelo en el pedido.`);
    const phoneFrom = normalizePhone(input.sender.phone);
    if (!phoneFrom) throw new ChilexpressError("SENDER_INCOMPLETE", "Falta un teléfono válido (9 dígitos) del remitente en Ajustes → Envíos.");

    const to = fitAddress(splitStreet(order.address.address, order.address.apartment));
    const from = fitAddress(splitStreet(input.sender.address ?? "Providencia"));
    const customerName = contactName(`${order.customer.firstName} ${order.customer.lastName}`);
    const certificateNumber = Number(input.certificateNumber) > 0 ? Number(input.certificateNumber) : 0;
    let res: Envelope<{ header?: { certificateNumber?: number | string }; detail?: { transportOrderNumber?: number | string; statusCode?: number; statusDescription?: string; label?: { labelData?: string } }[] }>;
    try {
      res = await requestJson<typeof res>("POST", `${chilexpressBaseUrl()}/transport-orders/api/v1.0/transport-orders`, {
        label: "Chilexpress envíos",
        headers: { "Ocp-Apim-Subscription-Key": cfg().shippingKey },
        signal,
        body: {
          header: {
            certificateNumber,
            customerCardNumber: cfg().card,
            countyOfOriginCoverageCode: cfg().origin,
            labelType: LABEL_TYPE_PDF,
          },
          details: [
            {
              addresses: [
                {
                  addressId: 0,
                  countyCoverageCode: dest.code,
                  streetName: upperAscii(to.street),
                  streetNumber: to.number,
                  supplement: upperAscii(to.supplement),
                  addressType: "DEST",
                  deliveryOnCommercialOffice: false,
                  observation: (order.address.notes ?? "").slice(0, 100),
                },
                {
                  addressId: 0,
                  countyCoverageCode: cfg().origin,
                  streetName: upperAscii(from.street),
                  streetNumber: from.number,
                  supplement: upperAscii(from.supplement),
                  addressType: "DEV",
                  deliveryOnCommercialOffice: false,
                  observation: "",
                },
              ],
              contacts: [
                { name: contactName(input.sender.name, "CARO SAEZ JOYAS"), phoneNumber: phoneFrom, mail: input.sender.email, contactType: "R" },
                { name: customerName, phoneNumber: phoneTo, mail: order.customer.email, contactType: "D" },
              ],
              packages: [
                {
                  weight: weight2(input.billableKg),
                  height: dim(input.dimensionsCm.h),
                  width: dim(input.dimensionsCm.w),
                  length: dim(input.dimensionsCm.l),
                  serviceDeliveryCode,
                  productCode: "3", // encomienda
                  deliveryReference: order.orderNumber,
                  groupReference: "",
                  declaredValue: money(input.declaredValue),
                  declaredContent: "5", // otros
                  receivableAmountInDelivery: 0,
                },
              ],
            },
          ],
        },
      });
    } catch (error) {
      throw toChilexpressError(error);
    }
    const detail = res.data?.detail?.[0];
    // Error de negocio por OT: con statusCode 99 en la cabecera, el motivo real viene en detail[0] (HTTP 200).
    if (!detail?.transportOrderNumber || Number(detail.transportOrderNumber) === 0 || (detail.statusCode !== undefined && detail.statusCode !== 0)) {
      throw mapBusinessError(detail?.statusCode ?? res.statusCode, detail?.statusDescription ?? res.statusDescription, res.errors);
    }
    assertOk(res, "Chilexpress envíos");
    const ot = String(detail.transportOrderNumber);
    const cert = res.data?.header?.certificateNumber ? String(res.data.header.certificateNumber) : undefined;
    const out: Partial<Shipment> = { trackingNumber: ot, trackingUrl: trackingUrl(ot), reference: ot, certificateNumber: cert };
    // La OT ya existe en Chilexpress: un fallo al guardar la etiqueta NO debe perderla (se informa para reintento/aviso).
    try {
      const saved = await saveLabelObject("chilexpress", ot, detail.label?.labelData ?? "");
      if (saved) Object.assign(out, { labelUrl: saved.url, labelKey: saved.key, labelFormat: "pdf" as const, labelCreatedAt: new Date().toISOString() });
      else console.error("[envios] etiqueta Chilexpress sin guardar (¿sin bucket o sin contenido?)", ot);
    } catch (error) {
      console.error("[envios] no se pudo guardar la etiqueta Chilexpress:", ot, error instanceof Error ? error.message : error);
    }
    return out;
  },

  async track(trackingNumber: string, opts: TrackOptions = {}, signal): Promise<TrackingResult> {
    const rut = trackingRut();
    if (!rut) throw new ChilexpressError("TRACKING_RUT_MISSING", "Falta CHILEXPRESS_RUT (RUT del titular de la TCC, sin puntos ni dígito verificador) para consultar el seguimiento.");
    type TrackData = {
      transportOrderData?: { status?: string; locationStatus?: string; certificateNumber?: string } | null;
      deliveryData?: { receptorName?: string; deliveryDateTime?: string; deliveryDate?: string; deliveryHour?: string } | null;
      trackingEvents?: { eventDate?: string; eventHour?: string; description?: string; location?: string; locationName?: string; city?: string }[] | null;
    };
    let res: Envelope<TrackData | null>;
    try {
      res = await requestJson<typeof res>("POST", `${chilexpressBaseUrl()}/transport-orders/api/v1.0/tracking`, {
        label: "Chilexpress seguimiento",
        headers: { "Ocp-Apim-Subscription-Key": cfg().shippingKey },
        signal,
        body: { reference: opts.reference && opts.reference !== trackingNumber ? opts.reference : "", transportOrderNumber: Number(trackingNumber), rut: Number(rut), showTrackingEvents: 1 },
      });
    } catch (error) {
      throw toChilexpressError(error);
    }
    if (res.statusCode !== undefined && res.statusCode !== 0) throw mapBusinessError(res.statusCode, res.statusDescription, res.errors);
    const status = res.data?.transportOrderData?.status ?? "Sin información";
    const delivery = res.data?.deliveryData;
    const deliveredAt = delivery?.deliveryDateTime || [delivery?.deliveryDate, delivery?.deliveryHour].filter(Boolean).join(" ") || undefined;
    const events = (res.data?.trackingEvents ?? []).map((e) => ({
      at: [e.eventDate, e.eventHour].filter(Boolean).join(" "),
      text: e.description ?? "",
      location: e.location ?? e.locationName ?? e.city ?? undefined,
    }));
    const lastText = events.length ? upperAscii(events[events.length - 1].text) : "";
    let phase = classifyStatus(status, { deliveredAt, eventCount: events.length });
    // Con eventos reales y estado aún "pre-recepción", el último evento manda (p. ej. "RETIRADO", "EN RUTA").
    if (phase === "pending" && events.length) phase = classifyStatus(lastText) === "pending" ? "pending" : classifyStatus(lastText);
    return { status, events, phase, deliveredAt, receiver: delivery?.receptorName || undefined };
  },
};

export const trackingUrl = (ot: string) => `https://centrodeayuda.chilexpress.cl/seguimiento/${encodeURIComponent(ot)}`;
