"use server";

/**
 * Server Actions del panel de vendedoras (cuentas bancarias, retiros y perfil). Cada acción exige sesión
 * (`requireSeller`), valida con zod y devuelve mensajes en español claro, sin jerga.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fullMobile, isValidMobile, isValidRut } from "@/lib/chile";
import { requireSeller } from "@/server/auth/seller";
import { rateLimit } from "@/server/auth/seller-shared";
import type { SellerActionResult } from "@/server/auth/seller-types";
import { RepoError } from "@/server/repos/errors";
import { WithdrawalError, requestWithdrawal } from "@/server/repos/seller-ledger";
import { addBankAccount, removeBankAccount, setDefaultBankAccount, updateBankAccount, updateSeller } from "@/server/repos/sellers";
import { BANK_ACCOUNT_TYPES, validateBankAccount } from "@/server/sellers/rules";

const PANEL = "/vendedoras/panel";

function friendly(error: unknown, fallback: string) {
  if (error instanceof RepoError) return error.message;
  console.error("[vendedoras] acción falló:", (error as Error)?.message);
  return fallback;
}

/* ——— Cuentas bancarias ——— */

const accountSchema = z.object({
  id: z.string().trim().max(32).optional(),
  bank: z.string().trim().min(2, { error: "Elige tu banco." }).max(60),
  accountType: z.enum(BANK_ACCOUNT_TYPES, { error: "Elige el tipo de cuenta." }),
  accountNumber: z.string().trim().max(30),
  holderName: z.string().trim().min(3, { error: "Escribe el nombre completo de la titular." }).max(80),
  holderRut: z.string().trim().max(14).refine(isValidRut, { error: "Este RUT no es válido. ¿Lo revisas?" }),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email({ error: "Revisa el correo, parece incompleto." })),
  isDefault: z.boolean().optional(),
});

export type BankAccountFormInput = z.input<typeof accountSchema>;

function fieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
  return errors;
}

/** Crea (sin `id`) o edita (con `id`) una cuenta bancaria de la vendedora. */
export async function saveBankAccountAction(input: BankAccountFormInput): Promise<SellerActionResult> {
  const seller = await requireSeller();
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Revisa los campos marcados.", errors: fieldErrors(parsed.error) };
  const { id, ...data } = parsed.data;
  try {
    if (id) {
      await updateBankAccount(seller.email, id, data, seller.email);
    } else {
      const problem = validateBankAccount({ ...data, isDefault: data.isDefault });
      if (problem) return { ok: false, message: problem, errors: { accountNumber: problem } };
      await addBankAccount(seller.email, data, seller.email);
    }
  } catch (error) {
    return { ok: false, message: friendly(error, "No pudimos guardar tu cuenta ahora. Inténtalo de nuevo en un momento.") };
  }
  revalidatePath(`${PANEL}/cuentas`);
  return { ok: true };
}

export async function removeBankAccountAction(accountId: string): Promise<SellerActionResult> {
  const seller = await requireSeller();
  try {
    await removeBankAccount(seller.email, String(accountId), seller.email);
  } catch (error) {
    return { ok: false, message: friendly(error, "No pudimos eliminar la cuenta. Inténtalo de nuevo.") };
  }
  revalidatePath(`${PANEL}/cuentas`);
  return { ok: true };
}

export async function setDefaultBankAccountAction(accountId: string): Promise<SellerActionResult> {
  const seller = await requireSeller();
  try {
    await setDefaultBankAccount(seller.email, String(accountId), seller.email);
  } catch (error) {
    return { ok: false, message: friendly(error, "No pudimos cambiar tu cuenta principal. Inténtalo de nuevo.") };
  }
  revalidatePath(`${PANEL}/cuentas`);
  return { ok: true };
}

/* ——— Retiro ——— */

export async function requestWithdrawalAction(input: { amount: number; accountId: string }): Promise<SellerActionResult<{ id: string; amount: number }>> {
  const seller = await requireSeller();
  const limited = rateLimit(`seller:withdraw:${seller.slug}`, 6, 10 * 60_000);
  if (!limited.allowed) return { ok: false, message: "Intentaste varias veces seguidas. Espera unos minutos y vuelve a probar." };
  const amount = Number(input?.amount);
  try {
    const withdrawal = await requestWithdrawal({ sellerSlug: seller.slug, amount: Number.isFinite(amount) ? Math.trunc(amount) : 0, accountId: String(input?.accountId ?? "") || undefined }, seller.email);
    revalidatePath(`${PANEL}/monedero`);
    revalidatePath(PANEL);
    return { ok: true, data: { id: withdrawal.id, amount: withdrawal.amount } };
  } catch (error) {
    if (error instanceof WithdrawalError) return { ok: false, message: error.message, code: error.code };
    return { ok: false, message: friendly(error, "No pudimos enviar tu solicitud ahora. Tu dinero sigue seguro: inténtalo de nuevo en un momento.") };
  }
}

/* ——— Perfil ——— */

const profileSchema = z.object({
  name: z.string().trim().min(3, { error: "Escribe tu nombre completo." }).max(80),
  phone: z.string().trim().max(20).refine(isValidMobile, { error: "Escribe los 8 números de tu celular, después del 9." }),
  city: z.string().trim().min(2, { error: "Escribe tu ciudad o comuna." }).max(60),
});

export async function updateProfileAction(input: { name: string; phone: string; city: string }): Promise<SellerActionResult> {
  const seller = await requireSeller();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Revisa los campos marcados.", errors: fieldErrors(parsed.error) };
  try {
    await updateSeller(seller.email, { name: parsed.data.name, phone: fullMobile(parsed.data.phone), city: parsed.data.city }, seller.email);
  } catch (error) {
    return { ok: false, message: friendly(error, "No pudimos guardar tus datos ahora. Inténtalo de nuevo.") };
  }
  revalidatePath(PANEL);
  return { ok: true };
}
