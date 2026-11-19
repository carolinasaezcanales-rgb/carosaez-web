import type { RegionId } from "@/lib/chile";
import type { Carrier, CarrierRate, Order, Shipment } from "@/server/types";
import type { Zone } from "./zones";

export type RealCarrier = Extract<Carrier, "chilexpress" | "bluex">;

export type ShippingTier = "standard" | "express";

/** Un servicio cotizado por un transportista (aún sin firma ni envío gratis). */
export type CarrierService = {
  carrier: RealCarrier;
  serviceCode: string;
  serviceName: string;
  price: number;
  etaDays?: { min: number; max: number };
  live: boolean;
  tier: ShippingTier;
};

export type CarrierQuoteInput = {
  region: RegionId;
  comuna: string;
  zone: Zone;
  /** Peso a facturar en kg (2 decimales). */
  billableKg: number;
  dimensionsCm: { l: number; w: number; h: number };
  declaredValue: number;
};

export type CreateShipmentInput = {
  order: Order;
  serviceCode: string;
  billableKg: number;
  dimensionsCm: { l: number; w: number; h: number };
  declaredValue: number;
  /** Certificado (retiro) abierto al que se asocia la OT; 0/undefined = Chilexpress usa el abierto o abre uno nuevo. */
  certificateNumber?: string;
  /** Dirección de origen / contacto del remitente. */
  sender: { name: string; phone: string; email: string; address?: string };
};

/** Fase normalizada del envío según el estado que informa el transportista. */
export type TrackingPhase = "pending" | "in_transit" | "delivered" | "incident" | "unknown";

export type TrackingResult = {
  status: string;
  events: { at: string; text: string; location?: string }[];
  phase?: TrackingPhase;
  /** Fecha/hora de entrega informada (ISO o texto del transportista). */
  deliveredAt?: string;
  receiver?: string;
};

export type TrackOptions = { reference?: string };

/**
 * Contrato común de un transportista. Los clientes lanzan `Error` si la API falla;
 * `index.ts` decide el respaldo. Todos los métodos aceptan un `AbortSignal` (timeout 6 s).
 */
export interface CarrierClient {
  readonly id: RealCarrier;
  /** Hay credenciales para cotizar en vivo. */
  canQuote(): boolean;
  /** Hay credenciales para generar envíos y etiquetas. */
  canShip(): boolean;
  quote(input: CarrierQuoteInput, signal?: AbortSignal): Promise<CarrierService[]>;
  createShipment(input: CreateShipmentInput, signal?: AbortSignal): Promise<Partial<Shipment>>;
  track(trackingNumber: string, opts?: TrackOptions, signal?: AbortSignal): Promise<TrackingResult>;
}

export type QuoteInput = {
  region: string;
  comuna: string;
  subtotal: number;
  weightGrams: number;
  declaredValue: number;
};

export type QuoteMode = "live" | "fallback" | "mixed";

export type QuoteResult = {
  rates: CarrierRate[];
  mode: QuoteMode;
  /** Mensajes no sensibles sobre lo que falló (para el admin / logs). */
  notes: string[];
  billableKg: number;
  freeShippingThreshold: number;
};

export type VerifyContext = { region: string; comuna: string; subtotal: number; weightGrams: number };
