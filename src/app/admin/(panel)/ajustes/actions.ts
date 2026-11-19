"use server";

import { updateTag } from "next/cache";
import { flattenIssues, type ActionResult } from "@/components/admin/catalog/product-schema";
import { settingsInputSchema, type SettingsInput } from "@/components/admin/catalog/settings-schema";
import { requireAdmin } from "@/server/auth/admin";
import { pingCarriers } from "@/server/shipping";
import { clearShippingSettingsCache } from "@/server/shipping/settings";
import { getSettings, saveSettings } from "@/server/repos/settings";
import type { StoreSettings } from "@/server/types";

export async function saveSettingsAction(input: SettingsInput): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = settingsInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Revisa los campos marcados.", errors: flattenIssues(parsed.error) };
  const d = parsed.data;

  const current = await getSettings();
  const next: StoreSettings = {
    ...current,
    storeName: d.storeName,
    contactEmail: d.contactEmail,
    whatsapp: d.whatsapp,
    phone: d.phone || undefined,
    address: d.address || undefined,
    announcement: d.announcement || undefined,
    freeShippingThreshold: d.freeShippingThreshold,
    flatShippingPrice: d.flatShippingPrice != null && d.flatShippingPrice > 0 ? d.flatShippingPrice : null,
    fallbackShipping: d.fallbackShipping.map((z) => ({ id: z.id, name: z.name, price: z.price, ...(z.regions.length ? { regions: z.regions } : {}) })),
    carriers: d.carriers,
    packaging: d.packaging,
    lowStockThreshold: d.lowStockThreshold,
    gs1Prefix: d.gs1Prefix || undefined,
    shipping: {
      ...current.shipping,
      autoLabel: d.shipping.autoLabel,
      senderName: d.shipping.senderName,
      senderPhone: d.shipping.senderPhone,
      senderEmail: d.shipping.senderEmail,
      senderAddress: d.shipping.senderAddress,
      certificateCloseHour: d.shipping.certificateCloseHour,
    },
    bankTransfer: Object.values(d.bankTransfer).some(Boolean) ? d.bankTransfer : undefined,
  };
  try {
    await saveSettings(next, admin.email);
  } catch (error) {
    console.error("[admin] saveSettings", error);
    return { ok: false, message: error instanceof Error ? error.message : "No pudimos guardar los ajustes." };
  }
  clearShippingSettingsCache();
  updateTag("settings");
  updateTag("products");
  return { ok: true };
}

/** Prueba real de cotización contra Chilexpress y Blue Express (una consulta cada uno). */
export async function testCarriersAction(): Promise<ActionResult<{ results: Record<string, { ok: boolean; detail: string; ms: number }> }>> {
  await requireAdmin();
  try {
    return { ok: true, results: await pingCarriers() };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "No pudimos probar la conexión." };
  }
}
