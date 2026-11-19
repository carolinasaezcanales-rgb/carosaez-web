"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { isTicketNumber, TICKET_MESSAGE_MAX, ticketTopicValues } from "@/lib/support";
import { clientIp, hit } from "@/server/mail/limit";
import { answerHelp, HelpError, type HelpTurn } from "@/server/support/assistant";
import { attachmentsConfigured, storeAttachment, validateAttachment } from "@/server/support/attachments";
import { customerReply, openTicket, rateTicket, resendTicketLink, ServiceError } from "@/server/support/service";
import type { TicketAttachment } from "@/server/support/types";
import { itemsCount, orderStatusMeta } from "@/components/account/order-meta";
import { getCustomerSession } from "@/server/auth/customer";
import { listOrders } from "@/server/repos/orders";
import { publicShipment, type PublicShipment } from "@/server/shipping/public-status";
import type { Order, OrderStatus } from "@/server/types";

const GENERIC = "No pudimos procesar tu consulta en este momento. Inténtalo de nuevo o escríbenos a hola@carosaez.cl.";
const ip = async () => clientIp(await headers());
const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

/* ——— Chat con Luma ——— */

const turnSchema = z.object({ role: z.enum(["clienta", "luma"]), text: z.string().trim().min(1).max(1500) });
const askSchema = z.object({ question: z.string().trim().min(2).max(600), history: z.array(turnSchema).max(14).default([]) });

export type AskResult = { ok: true; answer: string; escalate: boolean; lookupOrder: boolean } | { ok: false; error: string };

export async function askHelpAction(input: { question: string; history: HelpTurn[] }): Promise<AskResult> {
  const parsed = askSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Escribe tu pregunta en pocas palabras (hasta 600 caracteres)." };
  if (!hit(`ayuda:ask:${await ip()}`, 30, 10 * 60_000).ok) {
    return { ok: false, error: "Hiciste muchas preguntas seguidas. Espera un momento o escríbenos directamente." };
  }
  try {
    const answer = await answerHelp(parsed.data);
    return { ok: true, answer: answer.answer, escalate: answer.escalate, lookupOrder: answer.lookupOrder };
  } catch (error) {
    if (error instanceof HelpError) return { ok: false, error: error.message };
    console.error("[ayuda] chat", error instanceof Error ? error.message : error);
    return { ok: false, error: "Luma no pudo responder esta vez. Inténtalo de nuevo o escríbenos directamente." };
  }
}

/* ——— Abrir una consulta ——— */

export type TicketFormField = "name" | "email" | "phone" | "topic" | "order" | "message" | "photo";
export type TicketFormValues = Partial<Record<TicketFormField, string>>;
export type TicketFormState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors: Partial<Record<TicketFormField, string>>; values: TicketFormValues }
  | { status: "success"; number: string; link: string; firstName: string; email: string };

const ticketSchema = z.object({
  name: z.string().trim().min(2, { error: "Cuéntanos tu nombre." }).max(80, { error: "Tu nombre no puede superar los 80 caracteres." }),
  email: z.string().trim().toLowerCase().min(1, { error: "Ingresa tu correo electrónico." }).pipe(z.email({ error: "Ingresa un correo válido, por ejemplo nombre@correo.cl." })),
  phone: z.string().trim().refine((v) => v === "" || /^\+?[\d\s().-]{8,20}$/.test(v), { error: "Ingresa un teléfono válido, por ejemplo +56 9 1234 5678." }),
  topic: z.enum(ticketTopicValues, { error: "Elige el tema de tu consulta." }),
  order: z.string().trim().toUpperCase().max(30, { error: "Revisa el número de pedido." }),
  message: z
    .string()
    .trim()
    .min(10, { error: "Cuéntanos un poco más: al menos 10 caracteres." })
    .max(TICKET_MESSAGE_MAX, { error: "Tu mensaje supera los 2.000 caracteres." }),
});
const transcriptSchema = z.array(turnSchema).max(20);

async function readAttachment(form: FormData, field: string): Promise<{ attachment?: TicketAttachment; error?: string }> {
  const file = form.get(field);
  if (!(file instanceof File) || file.size === 0) return {};
  const invalid = validateAttachment(file);
  if (invalid) return { error: invalid };
  if (!attachmentsConfigured()) return {};
  try {
    return { attachment: await storeAttachment(file) };
  } catch (error) {
    console.error("[ayuda] adjunto", error instanceof Error ? error.message : error);
    return { error: "No pudimos subir el archivo. Envía tu consulta sin él y lo adjuntas después desde tu enlace." };
  }
}

export async function openTicketAction(_previous: TicketFormState, form: FormData): Promise<TicketFormState> {
  // Campo trampa invisible para personas: si trae contenido, es un bot.
  if (text(form, "company")) return { status: "success", number: "", link: "", firstName: "", email: "" };
  const values: TicketFormValues = {
    name: text(form, "name"),
    email: text(form, "email"),
    phone: text(form, "phone"),
    topic: text(form, "topic"),
    order: text(form, "order"),
    message: text(form, "message"),
  };
  const parsed = ticketSchema.safeParse(values);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    const errors: Partial<Record<TicketFormField, string>> = {};
    for (const [field, messages] of Object.entries(fieldErrors) as [TicketFormField, string[] | undefined][]) {
      if (messages?.[0]) errors[field] = messages[0];
    }
    return { status: "error", message: "Revisa los campos marcados para enviar tu consulta.", fieldErrors: errors, values };
  }
  if (!hit(`ayuda:ticket:${await ip()}`, 5, 10 * 60_000).ok) {
    return { status: "error", message: "Enviaste varias consultas seguidas. Prueba de nuevo en unos minutos o escríbenos por WhatsApp.", fieldErrors: {}, values };
  }
  const photo = await readAttachment(form, "photo");
  if (photo.error) return { status: "error", message: photo.error, fieldErrors: { photo: photo.error }, values };

  let transcript: HelpTurn[] | undefined;
  const rawTranscript = text(form, "transcript");
  if (rawTranscript) {
    try {
      const t = transcriptSchema.safeParse(JSON.parse(rawTranscript));
      if (t.success && t.data.length) transcript = t.data;
    } catch {
      transcript = undefined;
    }
  }
  const page = text(form, "page");
  const { name, email, phone, topic, order, message } = parsed.data;
  try {
    const { ticket, link } = await openTicket({
      name,
      email,
      phone: phone || undefined,
      topic,
      orderNumber: order || undefined,
      message,
      channel: "web",
      pagePath: /^\/[\w\-/?=&%.]{0,200}$/.test(page) ? page : undefined,
      attachments: photo.attachment ? [photo.attachment] : undefined,
      transcript,
    });
    return { status: "success", number: ticket.number, link, firstName: name.split(/\s+/)[0] ?? name, email };
  } catch (error) {
    console.error("[ayuda] abrir consulta", error instanceof Error ? error.message : error);
    return { status: "error", message: GENERIC, fieldErrors: {}, values };
  }
}

/* ——— Responder desde el enlace ——— */

export type ReplyState = { status: "idle" } | { status: "error"; message: string } | { status: "success"; at: string };

export async function replyTicketAction(_previous: ReplyState, form: FormData): Promise<ReplyState> {
  const number = text(form, "number").toUpperCase();
  const token = text(form, "k");
  const body = text(form, "message").trim();
  if (!isTicketNumber(number)) return { status: "error", message: "Este enlace no es válido." };
  if (body.length < 2) return { status: "error", message: "Escribe tu mensaje antes de enviarlo." };
  if (body.length > TICKET_MESSAGE_MAX) return { status: "error", message: "Tu mensaje supera los 2.000 caracteres." };
  if (!hit(`ayuda:reply:${await ip()}`, 10, 10 * 60_000).ok) return { status: "error", message: "Enviaste varios mensajes seguidos. Espera unos minutos." };
  const photo = await readAttachment(form, "photo");
  if (photo.error) return { status: "error", message: photo.error };
  try {
    await customerReply({ number, token, body, attachments: photo.attachment ? [photo.attachment] : undefined });
    return { status: "success", at: new Date().toISOString() };
  } catch (error) {
    if (error instanceof ServiceError) return { status: "error", message: error.message };
    console.error("[ayuda] responder", error instanceof Error ? error.message : error);
    return { status: "error", message: GENERIC };
  }
}

/* ——— Calificar ——— */

export async function rateTicketAction(input: { number: string; token: string; rating: number; comment?: string }): Promise<{ ok: boolean; error?: string }> {
  const schema = z.object({ number: z.string().refine(isTicketNumber), token: z.string().min(10).max(64), rating: z.number().int().min(1).max(5), comment: z.string().trim().max(500).optional() });
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Elige una calificación de 1 a 5." };
  if (!hit(`ayuda:rate:${await ip()}`, 10, 10 * 60_000).ok) return { ok: false, error: "Espera un momento e inténtalo de nuevo." };
  try {
    await rateTicket(parsed.data);
    return { ok: true };
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false, error: error.message };
    console.error("[ayuda] calificar", error instanceof Error ? error.message : error);
    return { ok: false, error: GENERIC };
  }
}

/* ——— Reenviar enlace ——— */

export type ResendState = { status: "idle" } | { status: "sent" } | { status: "error"; message: string };

export async function resendTicketLinkAction(_previous: ResendState, form: FormData): Promise<ResendState> {
  const number = text(form, "number").trim().toUpperCase();
  const email = text(form, "email").trim().toLowerCase();
  if (!isTicketNumber(number) || !z.email().safeParse(email).success) {
    return { status: "error", message: "Escribe el número de tu consulta (AY-00001) y el correo con el que la abriste." };
  }
  if (!hit(`ayuda:link:${await ip()}`, 3, 10 * 60_000).ok) return { status: "error", message: "Hiciste varios intentos. Espera unos minutos." };
  // Respuesta neutra: no revela si la consulta existe o si el correo coincide.
  await resendTicketLink(number, email).catch((error) => console.error("[ayuda] reenviar enlace", error instanceof Error ? error.message : error));
  return { status: "sent" };
}

/* ——— Mis pedidos (con sesión) ——— */

export type MyOrder = {
  orderNumber: string;
  createdAt: string;
  status: OrderStatus;
  statusLabel: string;
  hint: string;
  total: number;
  count: number;
  /** Resumen de las joyas, p. ej. "Collar Huellita, Aros Pradera × 2". */
  items: string;
  shipment: PublicShipment | null;
};
export type MyOrdersResult = { ok: true; email: string; orders: MyOrder[] } | { ok: false; reason: "anon" | "error" };

function toMyOrder(order: Order): MyOrder {
  const meta = orderStatusMeta[order.status];
  return {
    orderNumber: order.orderNumber,
    createdAt: order.createdAt,
    status: order.status,
    statusLabel: meta.label,
    hint: meta.hint,
    total: order.total,
    count: itemsCount(order),
    items: order.lines.map((l) => `${l.name}${l.quantity > 1 ? ` × ${l.quantity}` : ""}`).join(", "),
    shipment: publicShipment(order),
  };
}

/** Pedidos recientes de la clienta con sesión (sin pedir número ni correo). Solo datos que ella ya ve en /cuenta. */
export async function myOrdersAction(): Promise<MyOrdersResult> {
  const session = await getCustomerSession();
  if (!session) return { ok: false, reason: "anon" };
  try {
    const { items } = await listOrders({ email: session.email, limit: 5 });
    const orders = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(toMyOrder);
    return { ok: true, email: session.email, orders };
  } catch (error) {
    console.error("[ayuda] mis pedidos", error instanceof Error ? error.message : error);
    return { ok: false, reason: "error" };
  }
}
