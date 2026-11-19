"use server";

import { after } from "next/server";
import { updateTag } from "next/cache";
import { z } from "zod";
import { campaignInputSchema, campaignSummary, type CampaignInput } from "@/components/admin/marketing/campaign-schema";
import { flattenIssues, type ActionResult } from "@/components/admin/catalog/product-schema";
import { logAudit } from "@/components/admin/catalog/server/audit";
import { renderMail, sendMail, sendNewsletterCampaign } from "@/server/mail";
import { requireAdmin } from "@/server/auth/admin";
import { serverEnv } from "@/server/env";
import { campaigns, type Campaign } from "@/server/repos/campaigns";
import { countSubscribers, getSubscriber, listSubscribers, subscribe } from "@/server/repos/subscribers";
import { unsubscribeEmail } from "@/server/mail";

const EMAIL = z.email("Correo inválido");

/* ——— Suscriptores ——— */

export async function addSubscriberAction(email: string): Promise<ActionResult<{ created: boolean }>> {
  const admin = await requireAdmin();
  const parsed = EMAIL.safeParse(email.trim().toLowerCase());
  if (!parsed.success) return { ok: false, message: "Ingresa un correo válido." };
  const before = await getSubscriber(parsed.data);
  const sub = await subscribe(parsed.data, "admin");
  await logAudit(admin.email, before?.status === "subscribed" ? "subscriber.exists" : "subscriber.add", "subscriber", sub.email);
  updateTag("subscribers");
  return { ok: true, created: before?.status !== "subscribed" };
}

export async function unsubscribeSubscriberAction(email: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = EMAIL.safeParse(email.trim().toLowerCase());
  if (!parsed.success) return { ok: false, message: "Correo inválido." };
  if (!(await getSubscriber(parsed.data))) return { ok: false, message: "No encontramos ese suscriptor." };
  await unsubscribeEmail(parsed.data);
  await logAudit(admin.email, "subscriber.unsubscribe", "subscriber", parsed.data);
  updateTag("subscribers");
  return { ok: true };
}

/* ——— Campañas ——— */

type CampaignRecord = Campaign & {
  eyebrow?: string;
  headline?: string;
  blocks?: CampaignInput["blocks"];
  scheduledAt?: string;
};

const asRecord = (c: Campaign) => c as CampaignRecord;

export async function saveCampaignAction(id: string | null, input: CampaignInput): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdmin();
  const parsed = campaignInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Revisa los campos marcados.", errors: flattenIssues(parsed.error) };
  const d = parsed.data;

  const existing = id ? await campaigns.get(id) : null;
  if (id && !existing) return { ok: false, message: "La campaña ya no existe." };
  if (existing && !["draft", "failed"].includes(existing.status)) {
    return { ok: false, message: "Esta campaña ya se envió o se está enviando: no se puede editar. Duplícala para crear una nueva." };
  }

  const record = {
    ...(existing ? asRecord(existing) : { status: "draft" as const }),
    ...(id ? { id } : {}),
    subject: d.subject,
    preheader: d.preheader || undefined,
    eyebrow: d.eyebrow || undefined,
    headline: d.headline || undefined,
    blocks: d.blocks,
    body: campaignSummary(d) || d.subject,
    createdBy: existing?.createdBy ?? admin.email,
  } as unknown as Parameters<typeof campaigns.save>[0];
  const saved = await campaigns.save(record);
  await logAudit(admin.email, existing ? "campaign.update" : "campaign.create", "campaign", saved.id, { subject: saved.subject });
  return { ok: true, id: saved.id };
}

export async function deleteCampaignAction(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const c = await campaigns.get(id);
  if (!c) return { ok: false, message: "La campaña ya no existe." };
  if (c.status === "sending") return { ok: false, message: "No se puede borrar una campaña que se está enviando." };
  await campaigns.remove(id);
  await logAudit(admin.email, "campaign.delete", "campaign", id, { subject: c.subject, status: c.status });
  return { ok: true };
}

export async function duplicateCampaignAction(id: string): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdmin();
  const c = await campaigns.get(id);
  if (!c) return { ok: false, message: "La campaña ya no existe." };
  const src = asRecord(c);
  const copy = await campaigns.save({
    subject: `${c.subject} (copia)`,
    body: c.body,
    preheader: c.preheader,
    createdBy: admin.email,
    status: "draft",
    ...(src.blocks ? { blocks: src.blocks } : {}),
    ...(src.eyebrow ? { eyebrow: src.eyebrow } : {}),
    ...(src.headline ? { headline: src.headline } : {}),
  } as Parameters<typeof campaigns.save>[0]);
  await logAudit(admin.email, "campaign.duplicate", "campaign", copy.id, { from: id });
  return { ok: true, id: copy.id };
}

/** Render en vivo con la plantilla real de correo (la misma que se envía). */
export async function previewCampaignAction(input: unknown): Promise<ActionResult<{ subject: string; html: string }>> {
  await requireAdmin();
  const subject = (input as { subject?: string })?.subject?.trim() || "Sin asunto";
  const blocks = (input as { blocks?: unknown[] })?.blocks;
  if (!Array.isArray(blocks)) return { ok: false, message: "Sin contenido." };
  try {
    const content = { ...(input as object), subject, blocks: blocks.filter((b) => safeBlock(b)) };
    const out = renderMail("newsletter_campaign", content, { to: "vista-previa@carosaez.cl" });
    return { ok: true, subject: out.subject, html: out.html };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "No pudimos generar la vista previa." };
  }
}

function safeBlock(b: unknown) {
  const r = campaignInputSchema.shape.blocks.element.safeParse(b);
  return r.success;
}

/** Envía UNA prueba a una sola dirección con el contenido actual del editor (aunque no esté guardado). */
export async function sendCampaignTestAction(input: CampaignInput, to: string): Promise<ActionResult<{ to: string; blocked: boolean }>> {
  const admin = await requireAdmin();
  const email = EMAIL.safeParse(to.trim().toLowerCase());
  if (!email.success) return { ok: false, message: "Ingresa un correo válido para la prueba." };
  const parsed = campaignInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Completa el asunto y los bloques antes de enviar una prueba.", errors: flattenIssues(parsed.error) };
  const res = await sendMail("newsletter_campaign", email.data, parsed.data, { subjectPrefix: "[PRUEBA] ", tags: { test: "campaign" } });
  if (!res.ok) return { ok: false, message: `No se pudo enviar la prueba: ${res.error ?? "error desconocido"}` };
  await logAudit(admin.email, "campaign.test", "campaign", "editor", { to: email.data, subject: parsed.data.subject, blocked: Boolean(res.blocked) });
  return { ok: true, to: email.data, blocked: Boolean(res.blocked) };
}

export async function scheduleCampaignAction(id: string, iso: string | null): Promise<ActionResult> {
  const admin = await requireAdmin();
  const c = await campaigns.get(id);
  if (!c) return { ok: false, message: "La campaña ya no existe." };
  if (!["draft", "failed"].includes(c.status)) return { ok: false, message: "Esta campaña ya no admite cambios de programación." };
  if (iso) {
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t) || t < Date.now() + 60_000) return { ok: false, message: "Elige una fecha y hora futuras." };
  }
  await campaigns.save({ ...(asRecord(c)), id, scheduledAt: iso ?? undefined } as Parameters<typeof campaigns.save>[0]);
  await logAudit(admin.email, iso ? "campaign.schedule" : "campaign.unschedule", "campaign", id, iso ? { at: iso } : undefined);
  return { ok: true };
}

/** Cuántas personas recibirían la campaña (para la confirmación). */
export async function countRecipientsAction(): Promise<ActionResult<{ count: number; localOnly: boolean; allowed: string[] }>> {
  await requireAdmin();
  return { ok: true, count: await countSubscribers("subscribed"), localOnly: !serverEnv.isProduction, allowed: serverEnv.mail.localAllowlist };
}

/** Lanza el envío a todas las suscritas en segundo plano; el avance se consulta con `campaignStatusAction`. */
export async function sendCampaignNowAction(id: string, expectedCount: number): Promise<ActionResult<{ recipients: number }>> {
  const admin = await requireAdmin();
  const c = await campaigns.get(id);
  if (!c) return { ok: false, message: "La campaña ya no existe." };
  if (!["draft", "failed"].includes(c.status)) return { ok: false, message: "Esta campaña ya se envió o se está enviando." };
  const recipients = await countSubscribers("subscribed");
  if (recipients === 0) return { ok: false, message: "No hay suscriptores activos a quienes enviar." };
  if (recipients !== expectedCount) {
    return { ok: false, message: `La lista cambió (ahora son ${recipients} suscritos). Revisa y confirma de nuevo.` };
  }
  await logAudit(admin.email, "campaign.send", "campaign", id, { subject: c.subject, recipients });
  after(async () => {
    try {
      const out = await sendNewsletterCampaign(id);
      await logAudit(admin.email, "campaign.sent", "campaign", id, out);
    } catch (error) {
      console.error("[admin] sendNewsletterCampaign", error instanceof Error ? error.message : error);
      await logAudit(admin.email, "campaign.send_failed", "campaign", id, { error: error instanceof Error ? error.message : String(error) });
    }
  });
  return { ok: true, recipients };
}

export async function campaignStatusAction(id: string): Promise<ActionResult<{ status: Campaign["status"]; stats?: Campaign["stats"] }>> {
  await requireAdmin();
  const c = await campaigns.get(id);
  if (!c) return { ok: false, message: "La campaña ya no existe." };
  return { ok: true, status: c.status, stats: c.stats };
}

export async function listAllSubscribersAction() {
  await requireAdmin();
  return listSubscribers({ limit: 1000 });
}
