"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/server/auth/admin";
import { sendMail } from "@/server/mail";
import { RepoError } from "@/server/repos/errors";
import { audit } from "@/server/repos/audit";
import { getCommissionByOrder, resolveWithdrawal, setCommissionStatusForOrder, walletFor } from "@/server/repos/seller-ledger";
import { getSellerByEmail, getProgramSettings, rotateInviteToken, saveProgramSettings, updateSeller } from "@/server/repos/sellers";

export type SellerActionResult = { ok: true; message: string; token?: string } | { ok: false; error: string };

const fail = (error: unknown): SellerActionResult => {
  if (error instanceof RepoError) return { ok: false, error: error.message };
  console.error("[admin/revendedoras]", error instanceof Error ? error.message : error);
  return { ok: false, error: "No pudimos completar la acción. Inténtalo de nuevo." };
};

const refresh = () => {
  revalidatePath("/admin/revendedoras", "layout");
  revalidatePath("/admin");
};

const emailSchema = z.string().trim().toLowerCase().email().max(200);

/** Suspende o reactiva una vendedora. Una cuenta "en proceso" no se puede activar a mano: debe verificar su código. */
export async function setSellerStatusAction(email: string, status: "active" | "suspended"): Promise<SellerActionResult> {
  const admin = await requireAdmin();
  try {
    const key = emailSchema.parse(email);
    if (status !== "active" && status !== "suspended") return { ok: false, error: "Estado no válido." };
    const seller = await getSellerByEmail(key);
    if (!seller) return { ok: false, error: "No encontramos a la vendedora." };
    if (seller.status === status) return { ok: true, message: "Sin cambios." };
    if (status === "active" && seller.status === "pending") {
      return { ok: false, error: "Esta cuenta está en proceso: la vendedora aún no verifica su código. Se activa sola al hacerlo." };
    }
    await updateSeller(key, { status, ...(status === "active" && !seller.activatedAt ? { activatedAt: new Date().toISOString() } : {}) }, admin.email);
    await audit.log(admin.email, "seller.status", "seller", key, { from: seller.status, to: status });
    refresh();
    return { ok: true, message: status === "suspended" ? `${seller.name} quedó suspendida. Su enlace deja de sumar ventas nuevas.` : `${seller.name} fue reactivada.` };
  } catch (error) {
    return fail(error);
  }
}

/** Reenvía el correo de bienvenida con su enlace personal. */
export async function resendWelcomeAction(email: string): Promise<SellerActionResult> {
  const admin = await requireAdmin();
  try {
    const seller = await getSellerByEmail(emailSchema.parse(email));
    if (!seller) return { ok: false, error: "No encontramos a la vendedora." };
    if (seller.status !== "active") return { ok: false, error: "Solo se puede reenviar la bienvenida a cuentas activas." };
    const settings = await getProgramSettings();
    const res = await sendMail("seller_welcome", seller.email, {
      name: seller.name.split(" ")[0],
      slug: seller.slug,
      ratePercent: Math.round(settings.rate * 10000) / 100,
    });
    if (!res.ok) return { ok: false, error: res.error ?? "No pudimos enviar el correo." };
    if (res.blocked) return { ok: true, message: "En local el correo se bloquea fuera de la lista de prueba (no salió). En producción sí se enviaría." };
    await audit.log(admin.email, "seller.welcome.resend", "seller", seller.email);
    return { ok: true, message: `Bienvenida enviada a ${seller.email}.` };
  } catch (error) {
    return fail(error);
  }
}

const notesSchema = z.string().max(2000, "Las notas son muy largas (máx. 2.000 caracteres).");

export async function saveSellerNotesAction(email: string, notes: string): Promise<SellerActionResult> {
  const admin = await requireAdmin();
  try {
    const text = notesSchema.parse(notes).trim();
    const key = emailSchema.parse(email);
    await updateSeller(key, { notes: text }, admin.email);
    await audit.log(admin.email, "seller.notes", "seller", key, { length: text.length });
    refresh();
    return { ok: true, message: "Notas guardadas." };
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, error: error.issues[0]?.message ?? "Revisa las notas." };
    return fail(error);
  }
}

/** Anula a mano una comisión por abonar o disponible (motivo obligatorio). */
export async function voidCommissionAction(orderNumber: string, reason: string): Promise<SellerActionResult> {
  const admin = await requireAdmin();
  try {
    const why = z.string().trim().min(5, "Escribe el motivo (mínimo 5 caracteres).").max(300).parse(reason);
    const commission = await getCommissionByOrder(z.string().trim().min(3).max(40).parse(orderNumber));
    if (!commission) return { ok: false, error: "No encontramos esa comisión." };
    if (commission.status !== "pending" && commission.status !== "available") {
      return { ok: false, error: commission.status === "paid" ? "Esta comisión ya se pagó: no se puede anular." : "Esta comisión ya está anulada." };
    }
    if (commission.status === "available") {
      // No dejar un retiro solicitado sin respaldo.
      const wallet = await walletFor(commission.sellerSlug);
      if (wallet.requested > 0 && wallet.available < commission.amount) {
        return { ok: false, error: "La vendedora tiene un retiro solicitado que depende de esta venta. Resuelve primero el retiro (pagar o rechazar) y luego anula la comisión." };
      }
    }
    const updated = await setCommissionStatusForOrder(commission.orderNumber, "void", { voidReason: `Anulada por el administrador: ${why}` }, admin.email);
    if (!updated || updated.status !== "void") return { ok: false, error: "No pudimos anular la comisión. Revisa su estado e inténtalo de nuevo." };
    await audit.log(admin.email, "seller.commission.void", "commission", commission.id, { reason: why, amount: commission.amount });
    refresh();
    return { ok: true, message: `Comisión de ${commission.orderNumber} anulada.` };
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, error: error.issues[0]?.message ?? "Revisa los datos." };
    return fail(error);
  }
}

/** Marca un retiro como pagado (con referencia) o lo rechaza (con motivo). */
export async function resolveWithdrawalAction(id: string, outcome: "paid" | "rejected", reference: string, note: string): Promise<SellerActionResult> {
  const admin = await requireAdmin();
  try {
    const wdId = z.string().trim().regex(/^WD-[0-9A-Z-]+$/i, "Retiro no válido.").parse(id);
    if (outcome === "paid") {
      const ref = z.string().trim().min(3, "Escribe la referencia o N.° de transferencia.").max(80).parse(reference);
      const extra = z.string().trim().max(300).parse(note ?? "");
      const w = await resolveWithdrawal(wdId, "paid", admin.email, ref, extra || undefined);
      refresh();
      return { ok: true, message: `Retiro de $${new Intl.NumberFormat("es-CL").format(w.amount)} marcado como pagado. Avisamos a la vendedora por correo.` };
    }
    const why = z.string().trim().min(5, "Escribe el motivo del rechazo (mínimo 5 caracteres).").max(300).parse(note ?? "");
    await resolveWithdrawal(wdId, "rejected", admin.email, undefined, why);
    refresh();
    return { ok: true, message: "Retiro rechazado. El monto vuelve al saldo disponible de la vendedora." };
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, error: error.issues[0]?.message ?? "Revisa los datos." };
    return fail(error);
  }
}

const settingsSchema = z.object({
  enabled: z.boolean(),
  ratePercent: z.number().min(0, "La comisión no puede ser negativa.").max(50, "La comisión máxima es 50 %."),
  minWithdrawal: z.number().int("El mínimo debe ser un monto entero.").min(0).max(10_000_000),
  cookieDays: z.number().int("Los días deben ser un número entero.").min(1, "Mínimo 1 día.").max(365, "Máximo 365 días."),
});

export async function saveProgramSettingsAction(input: z.input<typeof settingsSchema>): Promise<SellerActionResult> {
  const admin = await requireAdmin();
  try {
    const v = settingsSchema.parse(input);
    await saveProgramSettings(
      { enabled: v.enabled, rate: Math.round(v.ratePercent * 100) / 10000, minWithdrawal: v.minWithdrawal, cookieDays: v.cookieDays },
      admin.email,
    );
    refresh();
    return { ok: true, message: "Ajustes guardados. La nueva comisión aplica solo a ventas futuras." };
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, error: error.issues[0]?.message ?? "Revisa los datos." };
    return fail(error);
  }
}

/** Genera un nuevo enlace de registro; el anterior deja de funcionar. */
export async function rotateInviteAction(): Promise<SellerActionResult> {
  const admin = await requireAdmin();
  try {
    const token = await rotateInviteToken(admin.email);
    refresh();
    return { ok: true, message: "Nuevo enlace generado. El anterior ya no funciona.", token };
  } catch (error) {
    return fail(error);
  }
}
