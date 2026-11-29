/**
 * Validación del checkout (zod), compartida entre el formulario y la Server Action.
 */
import { z } from "zod";
import { GIFT_MESSAGE_MAX } from "@/components/cart/gift";
import { paymentMethodIds, shippingMethodIds } from "@/components/checkout/pricing";
import { isComunaOf, isRegionId, isValidMobile, isValidRut, METROPOLITAN_REGION } from "@/lib/chile";
import { BRANCH_MAX_LENGTH, collectCourierIds, collectFieldErrors } from "@/lib/shipping-collect";
import { MAX_QUANTITY } from "@/stores/cart";

/** Cotización de transportista elegida (viaja firmada: el servidor la verifica con `verifyRate`). */
export const shippingRateSchema = z.object({
  carrier: z.enum(["chilexpress", "bluex", "retiro", "propio"]),
  serviceCode: z.string().trim().min(1).max(60),
  serviceName: z.string().trim().max(120).optional(),
  price: z.number().int().min(0).max(1_000_000),
  etaDays: z.object({ min: z.number(), max: z.number() }).optional(),
  live: z.boolean().optional(),
  token: z.string().max(400).optional(),
});

const text = (max: number) => z.string().trim().max(max, { error: `Máximo ${max} caracteres.` });
const required = (message: string, max: number) =>
  z.string({ error: message }).trim().min(1, { error: message }).max(max, { error: `Máximo ${max} caracteres.` });

export const checkoutSchema = z.object({
  email: required("Ingresa tu correo.", 254).pipe(z.email({ error: "Revisa tu correo, parece incompleto." })),
  phone: z.string({ error: "Ingresa tu celular." }).refine(isValidMobile, {
    error: "Ingresa los 8 dígitos de tu celular.",
  }),
  newsletter: z.boolean(),
  firstName: required("Ingresa tu nombre.", 60),
  lastName: required("Ingresa tu apellido.", 60),
  rut: text(14).refine((value) => value === "" || isValidRut(value), {
    error: "Este RUT no es válido. ¿Lo revisas?",
  }),
  region: z.string({ error: "Elige tu región." }).refine(isRegionId, { error: "Elige tu región." }),
  comuna: required("Elige tu comuna.", 60),
  address: required("Ingresa tu calle y número.", 120),
  apartment: text(60),
  notes: text(240),
  /** Comprobante firmado de que la dirección se encontró en el mapa del transportista (`/api/envio/direccion`). Opcional. */
  addressToken: z.string().max(400).optional(),
  // Método fijo de respaldo (id) o tarifa de transportista firmada por el servidor. Con envío por pagar no se usa.
  shipping: z.union([z.enum(shippingMethodIds), shippingRateSchema], { error: "Elige cómo quieres recibir tu pedido." }).optional(),
  /** `pagado` (se cobra en la tienda) o `por_pagar` (lo paga al recibir, al courier). Por defecto, pagado. */
  shippingPayment: z.enum(["pagado", "por_pagar"]).optional(),
  /** Solo por pagar: a domicilio o retiro en sucursal; courier y sucursal escrita a mano. */
  collectMode: z.enum(["", "domicilio", "sucursal"]).optional(),
  collectCourier: z.enum(["", ...collectCourierIds]).optional(),
  collectBranch: text(BRANCH_MAX_LENGTH).optional(),
  collectBranchId: z.string().max(80).optional(),
  collectBranchLat: z.number().min(-90).max(90).nullable().optional(),
  collectBranchLng: z.number().min(-180).max(180).nullable().optional(),
  payment: z.enum(paymentMethodIds, { error: "Elige un medio de pago." }),
  discountCode: text(32),
  giftMessage: text(GIFT_MESSAGE_MAX),
  items: z
    .array(
      z.object({
        slug: z.string().max(80),
        option: z.string().max(40).optional(),
        quantity: z.number().int().min(1).max(MAX_QUANTITY),
      }),
      { error: "Tu bolsa está vacía." },
    )
    .min(1, { error: "Tu bolsa está vacía." })
    .max(40),
});

export type CheckoutInput = z.input<typeof checkoutSchema>;
export type CheckoutData = z.output<typeof checkoutSchema>;
export type CheckoutField = keyof CheckoutInput;
export type FieldErrors = Partial<Record<CheckoutField, string>>;

/** Orden de los campos en pantalla: define a qué error se lleva el foco. */
export const fieldOrder: CheckoutField[] = [
  "email",
  "phone",
  "firstName",
  "lastName",
  "region",
  "comuna",
  "address",
  "apartment",
  "rut",
  "notes",
  "giftMessage",
  "shipping",
  "collectMode",
  "collectCourier",
  "collectBranch",
  "payment",
  "discountCode",
  "items",
];

const asText = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/**
 * Valida el checkout completo, incluidas las reglas entre campos
 * (comuna de la región, express solo en RM, código vigente).
 * Devuelve todos los errores a la vez, uno por campo.
 */
export function validateCheckout(input: unknown): { data: CheckoutData | null; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const given = typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};
  // Con envío por pagar la tarifa del paso «Envío» no cuenta (ni siquiera una vencida o a medio elegir).
  const collect = given.shippingPayment === "por_pagar";
  const result = checkoutSchema.safeParse(collect ? { ...given, shipping: undefined } : input);

  if (!result.success) {
    for (const issue of result.error.issues) {
      const key = issue.path[0];
      if (typeof key === "string" && key in checkoutSchema.shape && !errors[key as CheckoutField]) {
        errors[key as CheckoutField] =
          key === "items" && issue.path.length > 1 ? "Revisa las joyas de tu bolsa." : issue.message;
      }
    }
  }

  const raw = given;
  const region = asText(raw.region);
  const comuna = asText(raw.comuna);
  const discountCode = asText(raw.discountCode);

  if (!errors.region && !errors.comuna && !isComunaOf(region, comuna)) {
    errors.comuna = "Elige una comuna de tu región.";
  }
  if (collect) {
    for (const [field, message] of Object.entries(collectFieldErrors(raw)) as [CheckoutField, string][]) {
      errors[field] ??= message;
    }
  } else {
    if (!errors.shipping && (raw.shipping === undefined || raw.shipping === "")) errors.shipping = "Elige cómo quieres recibir tu pedido.";
    if (!errors.shipping && raw.shipping === "express" && region && region !== METROPOLITAN_REGION) {
      errors.shipping = "El envío express solo está disponible en la Región Metropolitana.";
    }
  }
  // El código se valida de verdad en el servidor (`validateDiscount`); aquí solo su forma.
  if (!errors.discountCode && discountCode && !/^[A-Za-z0-9_-]{2,32}$/.test(discountCode)) {
    errors.discountCode = "Este código no es válido.";
  }

  const valid = result.success && Object.keys(errors).length === 0;
  return { data: valid ? result.data : null, errors };
}
