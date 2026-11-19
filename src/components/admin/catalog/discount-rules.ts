/** Reglas de descuentos compartidas entre formulario (navegador) y acciones (servidor). */
import { z } from "zod";
import type { DiscountCode } from "@/server/types";

export const CODE_PATTERN = /^[A-Z0-9_-]{3,24}$/;

/** Instante (ISO UTC) del inicio o fin de un día calendario en hora de Santiago. */
export function santiagoInstant(date: string, endOfDay: boolean): string {
  const [y, m, d] = date.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0);
  const part = new Intl.DateTimeFormat("en-US", { timeZone: "America/Santiago", timeZoneName: "longOffset" })
    .formatToParts(new Date(guess))
    .find((p) => p.type === "timeZoneName")?.value;
  const match = /GMT([+-])(\d{2}):?(\d{2})?/.exec(part ?? "");
  const offset = match ? (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3] ?? 0)) : -180;
  return new Date(guess - offset * 60_000).toISOString();
}

/** "YYYY-MM-DD" (hora de Santiago) de un ISO. */
export function dayOf(iso?: string) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export const discountInputSchema = z
  .object({
    code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => CODE_PATTERN.test(v), "3 a 24 caracteres: letras, números, guion o guion bajo"),
    label: z.string().trim().min(2, "Describe el descuento (ej. 10% de bienvenida)").max(120, "Máximo 120 caracteres"),
    kind: z.enum(["percent", "fixed"]),
    value: z.number({ error: "Ingresa un valor" }).int("Debe ser un número entero").min(1, "Debe ser mayor que 0").max(100_000_000),
    minSubtotal: z.number().int("Debe ser entero").min(0).max(100_000_000).nullable(),
    maxUses: z.number().int("Debe ser entero").min(1, "Mínimo 1 uso").max(1_000_000).nullable(),
    startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida").or(z.literal("")),
    endsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida").or(z.literal("")),
    active: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "percent" && v.value > 100) ctx.addIssue({ code: "custom", path: ["value"], message: "El porcentaje no puede superar 100" });
    if (v.startsAt && v.endsAt && v.endsAt < v.startsAt) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Debe ser posterior al inicio" });
  });

export type DiscountInput = z.infer<typeof discountInputSchema>;

export type DiscountStatus = "active" | "scheduled" | "expired" | "exhausted" | "inactive";

export const discountStatusMeta: Record<DiscountStatus, { label: string; tone: "ok" | "info" | "neutral" | "warn" | "bad" }> = {
  active: { label: "Vigente", tone: "ok" },
  scheduled: { label: "Programado", tone: "info" },
  expired: { label: "Vencido", tone: "neutral" },
  exhausted: { label: "Agotado", tone: "warn" },
  inactive: { label: "Inactivo", tone: "neutral" },
};

export function discountStatus(d: DiscountCode, nowMs: number): DiscountStatus {
  if (!d.active) return "inactive";
  if (d.endsAt && nowMs > new Date(d.endsAt).getTime()) return "expired";
  if (d.startsAt && nowMs < new Date(d.startsAt).getTime()) return "scheduled";
  if (d.maxUses != null && d.uses >= d.maxUses) return "exhausted";
  return "active";
}
