"use server";

import { headers } from "next/headers";
import { activeCampaign, codesNotCombinableMessage } from "@/lib/campaign";
import { validateDiscount } from "@/server/repos/discounts";
import { clientIp, hit } from "@/server/mail/limit";

export type DiscountLookup =
  | { ok: true; code: string; kind: "percent" | "fixed"; value: number; label: string }
  | { ok: false; message: string };

/**
 * Valida un código de descuento contra la base (vigencia, mínimo, usos) para mostrarlo en el checkout.
 * La validación definitiva se repite en el servidor al crear el pedido (`placeOrder`).
 * Con límite de intentos por IP para que no se puedan adivinar códigos.
 */
export async function lookupDiscount(code: string, subtotal: number): Promise<DiscountLookup> {
  const clean = String(code ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,32}$/.test(clean)) return { ok: false, message: "Este código no es válido." };
  const limited = hit(`discount:${clientIp(await headers())}`, 12, 5 * 60_000);
  if (!limited.ok) return { ok: false, message: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." };
  // `subtotal` es la parte de la bolsa sobre la que puede actuar un código (`OrderQuote.codeSubtotal`): con una
  // campaña que no se combina con códigos y toda la bolsa rebajada, es 0 y el código no aplica.
  const amount = Math.max(0, Math.floor(Number(subtotal) || 0));
  const campaign = activeCampaign(Date.now());
  if (campaign && !campaign.combinableWithCodes && amount <= 0) {
    return { ok: false, message: codesNotCombinableMessage(campaign.name) };
  }
  const verdict = await validateDiscount(clean, amount);
  if (!verdict.ok) return { ok: false, message: verdict.message };
  return { ok: true, code: verdict.discount.code, kind: verdict.discount.kind, value: verdict.discount.value, label: verdict.discount.label };
}
