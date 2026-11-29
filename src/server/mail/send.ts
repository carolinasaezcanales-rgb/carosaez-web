/**
 * Envío por Amazon SES (SESv2, contenido Simple HTML + texto).
 * - En local solo sale hacia `serverEnv.mail.localAllowlist`; el resto se registra como "blocked".
 * - Cada envío queda en el registro de correos (`store.mail_log` / carosaez-mail-log); un fallo del registro nunca
 *   bloquea el envío. El asunto de los correos con código de acceso se guarda SIN el código.
 * - Newsletter: cabeceras List-Unsubscribe / List-Unsubscribe-Post (baja en un clic).
 * - `sendMail` no consulta la lista de bajas: quien envía marketing filtra antes (campañas, bolsa abandonada). Así un
 *   correo transaccional o de seguridad (código de acceso, pedido) nunca queda bloqueado por una baja del newsletter.
 * - Los registros de consola nunca llevan el correo completo de la destinataria.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { SendEmailCommand, type Attachment, type MessageHeader } from "@aws-sdk/client-sesv2";
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, ses, table } from "@/server/aws";
import { serverEnv } from "@/server/env";
import { maskCodes, maskEmail, scrubEmails } from "@/server/redact";
import { mailLog } from "@/server/repos/mail-log";
import type { MailKind } from "@/server/types";
import { assetBase } from "./engine";
import { renderMail } from "./render";
import { listSubscribedEmails } from "./subscribers-store";
import { unsubscribeOneClickUrl } from "./tokens";
import { campaignToContent } from "./campaign";
import type { MailOptions, RenderedMail, SendResult } from "./types";

const MARKETING: MailKind[] = ["newsletter_welcome", "newsletter_campaign", "cart_recovery"];
/** Correos cuyo asunto lleva un código de acceso: en el registro se guarda con el código tachado. */
const SECRET_SUBJECT: MailKind[] = ["otp", "admin_otp", "seller_otp"];
/** Asunto tal como se guarda en el registro de correos (nunca con un código de acceso). */
const loggedSubject = (kind: MailKind, subject: string) => (SECRET_SUBJECT.includes(kind) ? maskCodes(subject) : subject);
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const isLocalAllowed = (to: string) => serverEnv.mail.localAllowlist.some((a) => a.toLowerCase() === to);

function retryable(error: unknown): boolean {
  const e = error as { name?: string; $metadata?: { httpStatusCode?: number }; $retryable?: unknown };
  const status = e?.$metadata?.httpStatusCode ?? 0;
  return (
    ["ThrottlingException", "TooManyRequestsException", "Throttling", "ServiceUnavailableException", "RequestLimitExceeded", "LimitExceededException"].includes(e?.name ?? "") ||
    status === 429 ||
    status >= 500 ||
    Boolean(e?.$retryable)
  );
}

/** Reintenta con backoff exponencial + jitter ante throttling / errores transitorios. */
async function withBackoff<T>(fn: () => Promise<T>, attempts = 5): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (error) {
      last = error;
      if (!retryable(error) || i === attempts - 1) break;
      await sleep(400 * 2 ** i + Math.random() * 250);
    }
  }
  throw last;
}

/** En local las imágenes (logo, fotos) apuntan a localhost, que ningún cliente de correo alcanza: se adjuntan en línea (cid:). */
async function inlineLocalAssets(html: string): Promise<{ html: string; attachments: Attachment[] }> {
  const base = assetBase();
  if (/^https:\/\//i.test(base)) return { html, attachments: [] };
  const escaped = base.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const re = new RegExp(`${escaped}/mail/([\\w./-]+\\.(?:png|jpe?g))`, "g");
  const found = new Map<string, string>();
  for (const m of html.matchAll(re)) found.set(m[1], `cs-${found.size}@carosaez.cl`);
  if (!found.size) return { html, attachments: [] };
  const attachments: Attachment[] = [];
  for (const [rel, cid] of found) {
    try {
      const data = await readFile(path.join(process.cwd(), "public", "mail", rel));
      attachments.push({
        RawContent: data,
        FileName: path.basename(rel),
        ContentDisposition: "INLINE",
        ContentId: cid,
        ContentTransferEncoding: "BASE64",
        ContentType: rel.endsWith(".png") ? "image/png" : "image/jpeg",
      });
    } catch {
      found.delete(rel);
    }
  }
  const out = html.replace(re, (all, rel: string) => (found.has(rel) ? `cid:${found.get(rel)}` : all));
  return { html: out, attachments };
}

async function writeLog(entry: Parameters<typeof mailLog.add>[0]) {
  try {
    await mailLog.add(entry);
  } catch (error) {
    console.warn("[mail] no se pudo registrar en mail-log:", (error as Error).message);
  }
}

const safeTag = (v: string) => v.replace(/[^A-Za-z0-9_\-.@]/g, "_").slice(0, 256);

/**
 * Renderiza y envía una plantilla. Nunca lanza: devuelve `{ok:false, error}` si algo falla.
 * `blocked: true` (con ok:true) indica que en local el destinatario no está en MAIL_LOCAL_ALLOWLIST.
 */
export async function sendMail(kind: MailKind, to: string, data: unknown, opts: MailOptions = {}): Promise<SendResult> {
  const recipient = String(to ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(recipient)) return { ok: false, error: "Destinatario inválido" };

  let rendered: RenderedMail;
  try {
    rendered = renderMail(kind, data, { to: recipient });
    if (opts.subjectPrefix) rendered = { ...rendered, subject: `${opts.subjectPrefix}${rendered.subject}` };
  } catch (error) {
    const message = (error as Error).message;
    console.error(`[mail] error al renderizar ${kind}:`, message);
    await writeLog({ to: recipient, kind, status: "failed", error: `render: ${message}`, meta: opts.tags });
    return { ok: false, error: message };
  }
  const meta = { ...(opts.tags ?? {}), ...(opts.campaignId ? { campaignId: opts.campaignId } : {}) };
  const subject = loggedSubject(kind, rendered.subject);

  if (!serverEnv.isProduction && !opts.skipAllowlist && !isLocalAllowed(recipient)) {
    console.info(`[mail] bloqueado en local: ${kind} → ${maskEmail(recipient)} (fuera de MAIL_LOCAL_ALLOWLIST)`);
    await writeLog({ to: recipient, kind, subject, status: "blocked", meta });
    return { ok: true, blocked: true };
  }

  try {
    const { html, attachments: inlineAttachments } = await inlineLocalAssets(rendered.html);
    const attachments: Attachment[] = [
      ...inlineAttachments,
      ...(opts.attachments ?? []).map((a) => ({
        RawContent: a.content,
        FileName: a.filename,
        ContentDisposition: "ATTACHMENT" as const,
        ContentTransferEncoding: "BASE64" as const,
        ContentType: a.contentType,
      })),
    ];
    const headers: MessageHeader[] = [];
    if (MARKETING.includes(kind)) {
      headers.push(
        { Name: "List-Unsubscribe", Value: `<${unsubscribeOneClickUrl(recipient)}>, <mailto:${serverEnv.mail.replyTo}?subject=baja>` },
        { Name: "List-Unsubscribe-Post", Value: "List-Unsubscribe=One-Click" },
      );
    }
    const out = await withBackoff(() =>
      ses().send(
        new SendEmailCommand({
          FromEmailAddress: serverEnv.mail.from,
          Destination: { ToAddresses: [recipient] },
          ReplyToAddresses: [opts.replyTo ?? serverEnv.mail.replyTo],
          ...(serverEnv.mail.configurationSet ? { ConfigurationSetName: serverEnv.mail.configurationSet } : {}),
          EmailTags: [{ Name: "kind", Value: safeTag(kind) }, ...(opts.campaignId ? [{ Name: "campaign", Value: safeTag(opts.campaignId) }] : [])],
          Content: {
            Simple: {
              Subject: { Data: rendered.subject, Charset: "UTF-8" },
              Body: { Html: { Data: html, Charset: "UTF-8" }, Text: { Data: rendered.text, Charset: "UTF-8" } },
              ...(headers.length ? { Headers: headers } : {}),
              ...(attachments.length ? { Attachments: attachments } : {}),
            },
          },
        }),
      ),
    );
    await writeLog({ to: recipient, kind, subject, status: "sent", messageId: out.MessageId, meta });
    return { ok: true, id: out.MessageId };
  } catch (error) {
    const message = (error as Error).message || "Error desconocido de SES";
    // SES a veces repite la dirección en su mensaje: el detalle completo queda en el registro de correos (que ya
    // guarda a quién iba), pero ni la consola ni quien llama (que suele registrarlo) reciben el correo completo.
    const safe = scrubEmails(message);
    console.error(`[mail] fallo al enviar ${kind} a ${maskEmail(recipient)}:`, safe);
    await writeLog({ to: recipient, kind, subject, status: "failed", error: message, meta });
    return { ok: false, error: safe };
  }
}

/* ——— Campañas ——— */

/** Tope de envío: SES permite 14/s en esta cuenta; usamos 12/s de margen. */
const SEND_RATE = Math.min(14, Math.max(1, Number(process.env.MAIL_MAX_RATE) || 12));

/**
 * Envía una campaña de la tabla carosaez-campaigns a todas las suscritas (status=subscribed),
 * por lotes de SEND_RATE por segundo, con baja personalizada por destinataria.
 * En local solo llega a las direcciones permitidas (el resto no cuenta como enviado ni fallido).
 */
export async function sendNewsletterCampaign(campaignId: string): Promise<{ sent: number; failed: number }> {
  const key = { id: campaignId };
  const got = await ddb().send(new GetCommand({ TableName: table("campaigns"), Key: key }));
  const campaign = got.Item as (Record<string, unknown> & { status?: string }) | undefined;
  if (!campaign) throw new Error(`Campaña no encontrada: ${campaignId}`);
  if (campaign.status === "sending") throw new Error("La campaña ya se está enviando");
  if (campaign.status === "sent") throw new Error("La campaña ya fue enviada");

  const content = campaignToContent(campaign);
  if (!content.subject) throw new Error("La campaña no tiene asunto");

  // Marca "sending" de forma condicional para evitar envíos dobles.
  await ddb().send(
    new UpdateCommand({
      TableName: table("campaigns"),
      Key: key,
      UpdateExpression: "SET #s = :sending, updatedAt = :now",
      ConditionExpression: "attribute_exists(id) AND (attribute_not_exists(#s) OR #s IN (:draft, :failed))",
      ExpressionAttributeNames: { "#s": "status" },
      ExpressionAttributeValues: { ":sending": "sending", ":draft": "draft", ":failed": "failed", ":now": new Date().toISOString() },
    }),
  );

  let sent = 0;
  let failed = 0;
  try {
    const recipients = await listSubscribedEmails();
    for (let i = 0; i < recipients.length; i += SEND_RATE) {
      const started = Date.now();
      const batch = recipients.slice(i, i + SEND_RATE);
      const results = await Promise.all(batch.map((email) => sendMail("newsletter_campaign", email, content, { campaignId })));
      for (const r of results) {
        if (r.blocked) continue;
        if (r.ok) sent++;
        else failed++;
      }
      const spent = Date.now() - started;
      if (i + SEND_RATE < recipients.length && spent < 1000) await sleep(1000 - spent);
    }
    await ddb().send(
      new UpdateCommand({
        TableName: table("campaigns"),
        Key: key,
        UpdateExpression: "SET #s = :s, sentAt = :now, updatedAt = :now, stats = :stats",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: { ":s": failed > 0 && sent === 0 ? "failed" : "sent", ":now": new Date().toISOString(), ":stats": { sent, failed } },
      }),
    );
  } catch (error) {
    await ddb()
      .send(
        new UpdateCommand({
          TableName: table("campaigns"),
          Key: key,
          UpdateExpression: "SET #s = :s, updatedAt = :now, stats = :stats",
          ExpressionAttributeNames: { "#s": "status" },
          ExpressionAttributeValues: { ":s": "failed", ":now": new Date().toISOString(), ":stats": { sent, failed } },
        }),
      )
      .catch(() => undefined);
    throw error;
  }
  return { sent, failed };
}
