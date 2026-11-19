/**
 * Ajustes que usa el módulo de envíos. Lee `getSettings()` (DATOS) con una caché corta
 * en memoria; si la lectura falla usa los valores por defecto locales.
 */
import { commerce, site } from "@/lib/site";
import type { StoreSettings } from "@/server/types";
import { getSettings } from "@/server/repos/settings";
import { DEFAULT_PACKAGING } from "./weight";

/** Bloque `shipping` de Ajustes ya resuelto (con valores por defecto). */
export type ResolvedShippingSettings = {
  autoLabel: boolean;
  senderName: string;
  senderPhone: string;
  senderEmail: string;
  senderAddress: string;
  labelFormat: "pdf";
  /** Hora Chile (0–23) del cierre automático del retiro; null = solo manual. */
  certificateCloseHour: number | null;
};

/** Teléfono y dirección de ejemplo que trae el repositorio: NO son datos reales del remitente. */
const PLACEHOLDER_PHONES = new Set(["912345678"]);

export const DEFAULT_SHIPPING_SETTINGS: ResolvedShippingSettings = {
  autoLabel: true,
  senderName: site.name,
  senderPhone: "",
  senderEmail: site.email,
  senderAddress: "",
  labelFormat: "pdf",
  certificateCloseHour: null,
};

export type ShippingSettings = Pick<StoreSettings, "freeShippingThreshold" | "fallbackShipping" | "flatShippingPrice" | "carriers" | "packaging"> & {
  address?: string;
  phone?: string;
  contactEmail?: string;
  storeName?: string;
  shipping: ResolvedShippingSettings;
};

const FALLBACK_LOCAL: ShippingSettings = {
  freeShippingThreshold: commerce.freeShippingThreshold,
  fallbackShipping: [],
  flatShippingPrice: null,
  carriers: { chilexpress: true, bluex: true, retiro: true },
  packaging: DEFAULT_PACKAGING,
  shipping: DEFAULT_SHIPPING_SETTINGS,
};

/** Mezcla lo guardado sobre los valores por defecto; el teléfono/dirección vacíos caen a los de la tienda (Ajustes generales). */
export function resolveShipping(stored: StoreSettings["shipping"] | undefined, general: Pick<StoreSettings, "phone" | "address" | "contactEmail" | "storeName"> = {} as never): ResolvedShippingSettings {
  const d = DEFAULT_SHIPPING_SETTINGS;
  const pick = (v: string | undefined, fallback: string | undefined, def: string) => (v?.trim() ? v.trim() : fallback?.trim() || def);
  const hour = stored?.certificateCloseHour;
  return {
    autoLabel: stored?.autoLabel ?? d.autoLabel,
    senderName: pick(stored?.senderName, general.storeName, d.senderName),
    senderPhone: pick(stored?.senderPhone, general.phone, d.senderPhone),
    senderEmail: pick(stored?.senderEmail, general.contactEmail, d.senderEmail),
    senderAddress: pick(stored?.senderAddress, general.address, d.senderAddress),
    labelFormat: "pdf",
    certificateCloseHour: typeof hour === "number" && Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : null,
  };
}

/** ¿Los datos del remitente sirven para una OT real? Devuelve los campos que faltan o son de ejemplo. */
export function senderProblems(s: Pick<ResolvedShippingSettings, "senderName" | "senderPhone" | "senderEmail" | "senderAddress">): string[] {
  const problems: string[] = [];
  if (s.senderName.trim().length < 2) problems.push("nombre");
  const phone = s.senderPhone.replace(/\D/g, "").slice(-9);
  if (phone.length !== 9 || PLACEHOLDER_PHONES.has(phone)) problems.push("teléfono");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.senderEmail)) problems.push("correo");
  // Calle con número ("Av. Providencia 1234"): "Providencia, Santiago" es solo una comuna.
  if (!/[A-Za-zÁÉÍÓÚÑáéíóúñ].*\d/.test(s.senderAddress)) problems.push("dirección (calle y número)");
  return problems;
}

let cached: { at: number; value: ShippingSettings } | null = null;
const TTL_MS = 30_000;

export async function loadShippingSettings(): Promise<ShippingSettings> {
  const now = Date.now();
  if (cached && now - cached.at < TTL_MS) return cached.value;
  try {
    const s = await getSettings();
    const value: ShippingSettings = {
      freeShippingThreshold: Number.isFinite(s.freeShippingThreshold) ? s.freeShippingThreshold : FALLBACK_LOCAL.freeShippingThreshold,
      fallbackShipping: s.fallbackShipping ?? [],
      flatShippingPrice: typeof s.flatShippingPrice === "number" && s.flatShippingPrice > 0 ? Math.round(s.flatShippingPrice) : null,
      carriers: { ...FALLBACK_LOCAL.carriers, ...s.carriers },
      packaging: { ...DEFAULT_PACKAGING, ...s.packaging },
      address: s.address,
      phone: s.phone,
      contactEmail: s.contactEmail,
      storeName: s.storeName,
      shipping: resolveShipping(s.shipping, s),
    };
    cached = { at: now, value };
    return value;
  } catch {
    return cached?.value ?? FALLBACK_LOCAL;
  }
}

export function clearShippingSettingsCache() {
  cached = null;
}

/** Ajustes de envíos (Ajustes → Envíos) con valores por defecto. Cacheados 30 s como el resto. */
export async function getShippingSettings(): Promise<ResolvedShippingSettings> {
  return (await loadShippingSettings()).shipping;
}

