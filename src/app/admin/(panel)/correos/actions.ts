"use server";

import { z } from "zod";
import type { ActionResult } from "@/components/admin/catalog/product-schema";
import { logAudit } from "@/components/admin/catalog/server/audit";
import { mailKinds, previewMailData, renderMail, sendMail } from "@/server/mail";
import { requireAdmin } from "@/server/auth/admin";
import type { MailKind } from "@/server/types";

const kindSchema = z.enum(mailKinds.map((k) => k.kind) as [string, ...string[]]);

export async function previewTemplateAction(kind: string): Promise<ActionResult<{ subject: string; html: string; text: string }>> {
  await requireAdmin();
  const k = kindSchema.safeParse(kind);
  if (!k.success) return { ok: false, message: "Plantilla desconocida." };
  try {
    const out = renderMail(k.data as MailKind, previewMailData(k.data as MailKind), { to: "vista-previa@carosaez.cl" });
    return { ok: true, ...out };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "No pudimos generar la vista previa." };
  }
}

/** Envía la plantilla con datos de ejemplo a UNA dirección (prueba). */
export async function sendTemplateTestAction(kind: string, to: string): Promise<ActionResult<{ to: string; blocked: boolean }>> {
  const admin = await requireAdmin();
  const k = kindSchema.safeParse(kind);
  const email = z.email().safeParse(to.trim().toLowerCase());
  if (!k.success) return { ok: false, message: "Plantilla desconocida." };
  if (!email.success) return { ok: false, message: "Ingresa un correo válido." };
  const res = await sendMail(k.data as MailKind, email.data, previewMailData(k.data as MailKind), {
    subjectPrefix: "[PRUEBA] ",
    tags: { test: "template" },
  });
  if (!res.ok) return { ok: false, message: `No se pudo enviar: ${res.error ?? "error desconocido"}` };
  await logAudit(admin.email, "mail.test", "mail", k.data, { to: email.data, blocked: Boolean(res.blocked) });
  return { ok: true, to: email.data, blocked: Boolean(res.blocked) };
}
