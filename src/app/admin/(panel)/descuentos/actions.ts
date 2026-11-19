"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import {
  discountInputSchema,
  santiagoInstant,
  type DiscountInput,
} from "@/components/admin/catalog/discount-rules";
import { flattenIssues, type ActionResult } from "@/components/admin/catalog/product-schema";
import { logAudit } from "@/components/admin/catalog/server/audit";
import { requireAdmin } from "@/server/auth/admin";
import { deleteDiscount, getDiscount, saveDiscount, validateDiscount } from "@/server/repos/discounts";
import type { DiscountCode } from "@/server/types";

/** Crea o edita un código. En edición el código no cambia y se conservan los usos. */
export async function saveDiscountAction(
  input: DiscountInput,
  mode: "create" | "update",
): Promise<ActionResult<{ discount: DiscountCode }>> {
  const admin = await requireAdmin();
  const parsed = discountInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Revisa los campos marcados.", errors: flattenIssues(parsed.error) };
  const d = parsed.data;

  const existing = await getDiscount(d.code);
  if (mode === "create" && existing) {
    return { ok: false, message: "Ya existe un código con ese nombre.", errors: { code: "Ese código ya existe" } };
  }
  if (mode === "update" && !existing) return { ok: false, message: "El código ya no existe." };

  try {
    const saved = await saveDiscount({
      code: d.code,
      label: d.label,
      kind: d.kind,
      value: d.value,
      active: d.active,
      ...(d.minSubtotal ? { minSubtotal: d.minSubtotal } : {}),
      ...(d.maxUses != null ? { maxUses: d.maxUses } : {}),
      ...(d.startsAt ? { startsAt: santiagoInstant(d.startsAt, false) } : {}),
      ...(d.endsAt ? { endsAt: santiagoInstant(d.endsAt, true) } : {}),
      uses: existing?.uses ?? 0,
      createdAt: existing?.createdAt,
    });
    updateTag("discounts");
    await logAudit(admin.email, mode === "create" ? "discount.create" : "discount.update", "discount", saved.code, {
      kind: saved.kind,
      value: saved.value,
      active: saved.active,
    });
    return { ok: true, discount: saved };
  } catch (error) {
    console.error("[admin] saveDiscount", error);
    return { ok: false, message: error instanceof Error ? error.message : "No pudimos guardar el código." };
  }
}

export async function toggleDiscountAction(code: string, active: boolean): Promise<ActionResult<{ discount: DiscountCode }>> {
  const admin = await requireAdmin();
  const existing = await getDiscount(code);
  if (!existing) return { ok: false, message: "El código ya no existe." };
  try {
    const saved = await saveDiscount({ ...existing, active });
    updateTag("discounts");
    await logAudit(admin.email, active ? "discount.activate" : "discount.deactivate", "discount", saved.code);
    return { ok: true, discount: saved };
  } catch (error) {
    console.error("[admin] toggleDiscount", error);
    return { ok: false, message: "No pudimos actualizar el código." };
  }
}

export async function deleteDiscountAction(code: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const existing = await getDiscount(code);
  if (!existing) return { ok: false, message: "El código ya no existe." };
  if (existing.uses > 0) {
    return { ok: false, message: "Este código ya se usó en pedidos: desactívalo en lugar de borrarlo para conservar el historial." };
  }
  try {
    await deleteDiscount(code);
    updateTag("discounts");
    await logAudit(admin.email, "discount.delete", "discount", existing.code, { label: existing.label });
    return { ok: true };
  } catch (error) {
    console.error("[admin] deleteDiscount", error);
    return { ok: false, message: "No pudimos eliminar el código." };
  }
}

const testSchema = z.object({ code: z.string().trim().min(1).max(32), subtotal: z.number().int().min(0).max(100_000_000) });

/** Simula el código con las mismas reglas que usa el checkout (validateDiscount). */
export async function testDiscountAction(input: z.input<typeof testSchema>): Promise<ActionResult<{ amount: number; message: string }>> {
  await requireAdmin();
  const parsed = testSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Ingresa un código y un subtotal válidos." };
  const verdict = await validateDiscount(parsed.data.code, parsed.data.subtotal);
  if (!verdict.ok) return { ok: false, message: verdict.message };
  return { ok: true, amount: verdict.amount, message: `Aplica: descuenta ${verdict.amount.toLocaleString("es-CL")} CLP.` };
}
