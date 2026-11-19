import { postgres } from "@/server/postgres";
/**
 * Ajustes de la tienda (tabla carosaez-settings, item `store`). Siempre devuelve un objeto completo:
 * lo guardado se mezcla sobre los valores por defecto y, si DynamoDB falla, se usan los defaults.
 */
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { z } from "zod";
import { DEFAULT_PRICING_PARAMS, pricingParamsSchema, resolvePricing } from "@/lib/pricing";
import { ddb, table } from "@/server/aws";
import type { StoreSettings } from "../types";
import { audit } from "./audit";
import { describeError, nowIso, revalidate } from "./util";

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: "Caro Sáez Joyas",
  contactEmail: "hola@carosaez.cl",
  whatsapp: "56944129635",
  phone: "+56 9 4412 9635",
  address: "Providencia, Santiago",
  freeShippingThreshold: 40000,
  fallbackShipping: [
    { id: "rm", name: "Región Metropolitana", price: 3990, regions: ["RM"] },
    { id: "centro", name: "Zona centro", price: 4990, regions: ["VS", "LI", "ML", "NB", "BI"] },
    { id: "norte", name: "Zona norte", price: 6490, regions: ["AP", "TA", "AN", "AT", "CO"] },
    { id: "sur", name: "Zona sur", price: 6490, regions: ["AR", "LR", "LL"] },
    { id: "austral", name: "Zona austral", price: 8990, regions: ["AI", "MA"] },
  ],
  flatShippingPrice: null,
  carriers: { chilexpress: true, bluex: true, retiro: true },
  // Embalaje (caja firma + protección) que se suma al peso de las joyas en la cotización.
  packaging: { weightGrams: 60, l: 16, w: 12, h: 6 },
  lowStockThreshold: 3,
  pricing: DEFAULT_PRICING_PARAMS,
};

export const storeSettingsSchema = z.object({
  storeName: z.string().trim().min(1).max(80),
  contactEmail: z.email(),
  whatsapp: z.string().trim().min(8).max(20),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(160).optional(),
  freeShippingThreshold: z.number().int().min(0).max(100_000_000),
  fallbackShipping: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        name: z.string().min(1).max(80),
        price: z.number().int().min(0).max(1_000_000),
        regions: z.array(z.string()).optional(),
      }),
    )
    .max(40),
  flatShippingPrice: z.number().int().min(0).max(1_000_000).nullable().optional(),
  carriers: z.object({ chilexpress: z.boolean(), bluex: z.boolean(), retiro: z.boolean() }),
  packaging: z.object({
    weightGrams: z.number().min(0).max(5000),
    l: z.number().min(0).max(200),
    w: z.number().min(0).max(200),
    h: z.number().min(0).max(200),
  }),
  lowStockThreshold: z.number().int().min(0).max(1000),
  gs1Prefix: z.string().regex(/^\d{3,10}$/).optional(),
  announcement: z.string().trim().max(200).optional(),
  // Sin esta línea zod descartaría la política al guardar (z.object elimina claves desconocidas).
  pricing: pricingParamsSchema.optional(),
  shipping: z
    .object({
      autoLabel: z.boolean(),
      senderName: z.string().trim().max(80),
      senderPhone: z.string().trim().max(30),
      senderEmail: z.string().trim().max(120),
      senderAddress: z.string().trim().max(120),
      labelFormat: z.string().trim().max(20).optional(),
      certificateCloseHour: z.number().int().min(0).max(23).nullable().optional(),
    })
    .optional(),
  bankTransfer: z
    .object({
      bank: z.string().trim().max(80),
      accountType: z.string().trim().max(40),
      accountNumber: z.string().trim().max(40),
      holderName: z.string().trim().max(80),
      holderRut: z.string().trim().max(14),
      email: z.string().trim().max(120),
    })
    .optional(),
});

function merge(stored: Partial<StoreSettings> | undefined): StoreSettings {
  const base = DEFAULT_STORE_SETTINGS;
  const s = stored ?? {};
  return {
    ...base,
    ...s,
    carriers: { ...base.carriers, ...s.carriers },
    packaging: { ...base.packaging, ...s.packaging },
    fallbackShipping: s.fallbackShipping?.length ? s.fallbackShipping : base.fallbackShipping,
    flatShippingPrice: s.flatShippingPrice === undefined ? base.flatShippingPrice : s.flatShippingPrice,
    pricing: resolvePricing(s.pricing),
  };
}

export async function getSettings(): Promise<StoreSettings> {
  try {
    const item = process.env.DATABASE_URL
      ? (await postgres().query("SELECT document FROM store.settings WHERE key = $1", ["store"])).rows[0]?.document
      : (await ddb().send(new GetCommand({ TableName: table("settings"), Key: { key: "store" } }))).Item;
    const { key: _key, updatedAt: _updatedAt, ...stored } = (item ?? {}) as Record<string, unknown>;
    return merge(stored as Partial<StoreSettings>);
  } catch (error) {
    console.error("[settings] usando valores por defecto:", describeError(error));
    return merge(undefined);
  }
}

export async function saveSettings(settings: StoreSettings, actor = "system"): Promise<StoreSettings> {
  const parsed = storeSettingsSchema.parse(settings) as StoreSettings;
  const item = { key: "store", ...parsed, updatedAt: nowIso() };
  if (process.env.DATABASE_URL) {
    await postgres().query("INSERT INTO store.settings (document) VALUES ($1) ON CONFLICT (key) DO UPDATE SET document = EXCLUDED.document", [item]);
  } else {
    await ddb().send(new PutCommand({ TableName: table("settings"), Item: item }));
  }
  await revalidate("settings", "products");
  await audit.log(actor, "settings.save", "settings", "store");
  return merge(parsed);
}
