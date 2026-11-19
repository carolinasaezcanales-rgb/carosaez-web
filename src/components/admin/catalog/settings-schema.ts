/** Validación de Ajustes (isomórfica). Montos en CLP enteros. */
import { z } from "zod";

const money = (label: string, max = 100_000_000) =>
  z.number({ error: `Ingresa ${label}` }).int(`${label[0].toUpperCase()}${label.slice(1)}: usa un número entero`).min(0, "No puede ser negativo").max(max, "Valor demasiado alto");

export const settingsInputSchema = z.object({
  storeName: z.string().trim().min(2, "Escribe el nombre de la tienda").max(80, "Máximo 80 caracteres"),
  contactEmail: z.email("Correo inválido"),
  whatsapp: z
    .string()
    .trim()
    .regex(/^\d{8,15}$/, "Solo dígitos con código de país, ej. 56912345678"),
  phone: z.string().trim().max(30, "Máximo 30 caracteres"),
  address: z.string().trim().max(160, "Máximo 160 caracteres"),
  announcement: z.string().trim().max(200, "Máximo 200 caracteres"),
  freeShippingThreshold: money("el umbral"),
  /** Vacío (null) = sin tarifa plana: se usa la cotización del transportista y las zonas de respaldo. */
  flatShippingPrice: z.number({ error: "Ingresa un número" }).int("Usa un número entero").min(0, "No puede ser negativo").max(1_000_000, "Valor demasiado alto").nullable(),
  fallbackShipping: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        name: z.string().trim().min(2, "Escribe el nombre de la zona").max(80, "Máximo 80 caracteres"),
        price: money("la tarifa", 1_000_000),
        regions: z.array(z.string()).max(16),
      }),
    )
    .min(1, "Define al menos una tarifa de respaldo")
    .max(20, "Máximo 20 zonas"),
  carriers: z.object({ chilexpress: z.boolean(), bluex: z.boolean(), retiro: z.boolean() }),
  packaging: z.object({
    weightGrams: z.number({ error: "Ingresa un número" }).min(0, "No puede ser negativo").max(5000, "Máximo 5.000 g"),
    l: z.number({ error: "Ingresa un número" }).min(0).max(200, "Máximo 200 cm"),
    w: z.number({ error: "Ingresa un número" }).min(0).max(200, "Máximo 200 cm"),
    h: z.number({ error: "Ingresa un número" }).min(0).max(200, "Máximo 200 cm"),
  }),
  lowStockThreshold: money("el umbral", 1000),
  gs1Prefix: z.string().trim().refine((v) => v === "" || /^\d{3,10}$/.test(v), "Solo dígitos (3 a 10), ej. 780123456"),
  shipping: z.object({
    autoLabel: z.boolean(),
    senderName: z.string().trim().max(80, "Máximo 80 caracteres"),
    senderPhone: z.string().trim().max(30, "Máximo 30 caracteres").refine((v) => v === "" || v.replace(/\D/g, "").length >= 8, "Escribe un teléfono válido"),
    senderEmail: z.string().trim().max(120).refine((v) => v === "" || /^\S+@\S+\.\S+$/.test(v), "Correo inválido"),
    senderAddress: z.string().trim().max(47, "Máximo 47 caracteres (calle y número)"),
    certificateCloseHour: z.number().int().min(0).max(23).nullable(),
  }),
  bankTransfer: z.object({
    bank: z.string().trim().max(80),
    accountType: z.string().trim().max(40),
    accountNumber: z.string().trim().max(40),
    holderName: z.string().trim().max(80),
    holderRut: z.string().trim().max(14),
    email: z.string().trim().max(120).refine((v) => v === "" || /^\S+@\S+\.\S+$/.test(v), "Correo inválido"),
  }),
});

export type SettingsInput = z.infer<typeof settingsInputSchema>;

export type IntegrationStatus = {
  id: string;
  label: string;
  state: "ok" | "warn" | "off";
  value: string;
  detail: string;
};
