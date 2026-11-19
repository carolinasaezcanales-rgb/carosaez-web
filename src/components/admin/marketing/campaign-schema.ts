/** Esquema del editor de campañas (isomórfico). Los bloques son los de `src/server/mail/types.ts`. */
import { z } from "zod";

const linkSchema = z
  .string()
  .trim()
  .max(500, "Enlace demasiado largo")
  .refine((v) => /^(https?:\/\/|\/|mailto:)/i.test(v), "Usa un enlace completo (https://…) o una ruta de la tienda (/joyas)");

const imageSrc = z
  .string()
  .trim()
  .min(1, "Elige una imagen")
  .max(600)
  .refine((v) => /^(https?:\/\/|\/)/i.test(v), "La imagen debe ser una URL (https://…)");

export const productItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  price: z.number().int().min(0),
  compareAtPrice: z.number().int().min(0).optional(),
  image: z.string().trim().max(600).optional(),
  href: z.string().trim().max(500).optional(),
  subtitle: z.string().trim().max(120).optional(),
});

export const blockSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    heading: z.string().trim().max(140, "Máximo 140 caracteres").optional(),
    body: z.string().trim().min(1, "Escribe el texto").max(5000, "Máximo 5.000 caracteres"),
    align: z.enum(["left", "center"]).optional(),
  }),
  z.object({
    type: z.literal("image"),
    src: imageSrc,
    alt: z.string().trim().max(160, "Máximo 160 caracteres").optional(),
    href: linkSchema.optional().or(z.literal("")),
  }),
  z.object({
    type: z.literal("button"),
    label: z.string().trim().min(1, "Escribe el texto del botón").max(40, "Máximo 40 caracteres"),
    href: linkSchema,
    variant: z.enum(["primary", "gold", "outline"]).optional(),
  }),
  z.object({
    type: z.literal("products"),
    title: z.string().trim().max(120).optional(),
    items: z.array(productItemSchema).min(1, "Elige al menos un producto").max(8, "Máximo 8 productos"),
  }),
  z.object({ type: z.literal("divider") }),
]);

export const campaignInputSchema = z.object({
  subject: z.string().trim().min(3, "El asunto es obligatorio").max(150, "Máximo 150 caracteres"),
  preheader: z.string().trim().max(150, "Máximo 150 caracteres").optional(),
  eyebrow: z.string().trim().max(60, "Máximo 60 caracteres").optional(),
  headline: z.string().trim().max(140, "Máximo 140 caracteres").optional(),
  blocks: z.array(blockSchema).min(1, "Agrega al menos un bloque").max(30, "Máximo 30 bloques"),
});

export type CampaignInput = z.infer<typeof campaignInputSchema>;
export type BlockInput = CampaignInput["blocks"][number];
export type ProductChoice = {
  slug: string;
  name: string;
  price: number;
  compareAtPrice?: number;
  image: string;
  subtitle: string;
};

/** Resumen de texto plano para el campo `body` del repositorio. */
export function campaignSummary(input: CampaignInput) {
  return input.blocks
    .map((b) => (b.type === "text" ? [b.heading, b.body].filter(Boolean).join("\n") : ""))
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 2000);
}
