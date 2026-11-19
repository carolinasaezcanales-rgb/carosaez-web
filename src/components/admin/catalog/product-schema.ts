/** Validación del editor de productos (isomórfica: navegador para feedback inmediato, servidor como autoridad). */
import { z } from "zod";
import { isValidEan13, SKU_PATTERN } from "@/lib/identifiers";

export const BADGE_OPTIONS = [
  { value: "nuevo", label: "Nuevo" },
  { value: "mas-vendido", label: "Más vendido" },
  { value: "edicion-limitada", label: "Edición limitada" },
] as const;

export const STATUS_OPTIONS = [
  { value: "active", label: "Activo", hint: "Visible y a la venta en la tienda." },
  { value: "draft", label: "Borrador", hint: "Oculto: solo lo ves tú en el admin." },
  { value: "archived", label: "Archivado", hint: "Retirado de la tienda; se conserva el historial." },
] as const;

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Slugs que chocarían con rutas de la tienda. */
export const RESERVED_SLUGS = ["nuevo", "admin", "api"];

export type ProductChoices = { categories: string[]; collections: string[]; materials: string[] };

const intField = (label: string, max = 100_000_000) =>
  z
    .number({ error: `Ingresa ${label}` })
    .int(`${label[0].toUpperCase()}${label.slice(1)} debe ser un número entero`)
    .min(0, `${label[0].toUpperCase()}${label.slice(1)} no puede ser negativo`)
    .max(max, "El valor es demasiado alto");

export const productInputSchema = (choices: ProductChoices) =>
  z
    .object({
      name: z.string().trim().min(2, "Escribe el nombre de la joya").max(120, "Máximo 120 caracteres"),
      slug: z
        .string()
        .trim()
        .min(2, "El slug es obligatorio")
        .max(80, "Máximo 80 caracteres")
        .regex(SLUG_PATTERN, "Usa minúsculas, números y guiones (ej. collar-luna)")
        .refine((v) => !RESERVED_SLUGS.includes(v), "Ese slug está reservado"),
      /** Vacío = se asigna solo al guardar. */
      sku: z.string().trim().toUpperCase().refine((v) => v === "" || SKU_PATTERN.test(v), "Usa letras, números y guiones (ej. CS-COL-0001)"),
      /** Vacío = se asigna solo al guardar (con el prefijo GS1 de Ajustes o el rango interno). */
      ean: z.string().trim().refine((v) => v === "" || isValidEan13(v), "EAN-13 inválido: deben ser 13 dígitos con dígito verificador correcto"),
      /** Código del fabricante: solo admin, nunca público. */
      supplierCode: z.string().trim().max(60, "Máximo 60 caracteres"),
      tagline: z.string().trim().max(140, "Máximo 140 caracteres"),
      description: z.string().trim().max(3000, "Máximo 3.000 caracteres"),
      price: intField("el precio"),
      compareAtPrice: z.number().int("Debe ser un número entero").min(0).max(100_000_000).nullable(),
      costPrice: z.number({ error: "Ingresa un monto" }).int("El costo debe ser un número entero").min(0, "No puede ser negativo").max(100_000_000, "El valor es demasiado alto").nullable(),
      category: z.string().refine((v) => choices.categories.includes(v), "Elige una categoría"),
      collection: z.string().refine((v) => choices.collections.includes(v), "Elige una colección"),
      material: z.string().refine((v) => choices.materials.includes(v), "Elige un material"),
      tone: z.enum(["dorado", "plateado"], { error: "Elige un tono" }),
      badges: z.array(z.enum(["nuevo", "mas-vendido", "edicion-limitada"])).max(3),
      option: z
        .object({
          name: z.string().trim().min(1, "Nombra la opción (ej. Talla)").max(30, "Máximo 30 caracteres"),
          values: z
            .array(z.string().trim().min(1, "Valor vacío").max(30, "Máximo 30 caracteres"))
            .min(1, "Agrega al menos un valor")
            .max(40, "Máximo 40 valores"),
        })
        .nullable(),
      /** Stock por valor de opción; sin opción, la clave "_". */
      stock: z.record(z.string(), intField("el stock", 100_000)),
      weightGrams: intField("el peso", 50_000),
      dimensions: z
        .object({ l: intField("el largo", 500), w: intField("el ancho", 500), h: intField("el alto", 500) })
        .nullable(),
      details: z
        .array(
          z.object({
            label: z.string().trim().min(1, "Falta la etiqueta").max(40, "Máximo 40 caracteres"),
            value: z.string().trim().min(1, "Falta el valor").max(160, "Máximo 160 caracteres"),
          }),
        )
        .max(14, "Máximo 14 detalles"),
      featured: z.boolean(),
      status: z.enum(["active", "draft", "archived"]),
      releasedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
      rating: z.number({ error: "Ingresa un número" }).min(0, "Mínimo 0").max(5, "Máximo 5"),
      reviewCount: intField("las reseñas", 1_000_000),
      images: z
        .array(
          z.object({
            key: z.string().min(1),
            alt: z.string().trim().max(160, "Máximo 160 caracteres"),
          }),
        )
        .max(12, "Máximo 12 imágenes"),
    })
    .superRefine((v, ctx) => {
      const add = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
      if (v.compareAtPrice != null && v.compareAtPrice <= v.price) {
        add(["compareAtPrice"], "Debe ser mayor que el precio de venta");
      }
      if (v.option) {
        const seen = new Set<string>();
        v.option.values.forEach((value, i) => {
          const k = value.trim().toLowerCase();
          if (k && seen.has(k)) add(["option", "values", i], "Valor repetido");
          seen.add(k);
        });
      }
      if (v.status === "active") {
        if (v.price < 1) add(["price"], "Un producto activo necesita precio");
        if (v.tagline.length < 3) add(["tagline"], "Agrega una frase corta para publicarlo");
        if (v.description.length < 20) add(["description"], "Escribe una descripción (mín. 20 caracteres) para publicarlo");
        if (v.images.length === 0) add(["images"], "Sube al menos una imagen para publicarlo");
      }
    });

export type ProductInput = z.infer<ReturnType<typeof productInputSchema>>;

/** Aplana los issues de zod a `{ "ruta.campo": "mensaje" }` (primer mensaje por campo). */
export function flattenIssues(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = issue.path.join(".") || "_";
    if (!(path in out)) out[path] = issue.message;
  }
  return out;
}

export type ActionResult<T = unknown> =
  | ({ ok: true } & T)
  | { ok: false; message: string; errors?: Record<string, string> };

export function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/ñ/g, "n")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
