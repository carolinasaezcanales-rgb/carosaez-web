/**
 * Casos de uso del centro de ayuda: abrir una consulta, responder (clienta o tienda), resolver, reabrir, calificar.
 * Cada acción deja el registro en la tabla y avisa por correo a quien corresponde.
 */
import { ticketStatusMeta, ticketTopics, type TicketStatus, type TicketTopic } from "@/lib/support";
import { serverEnv } from "@/server/env";
import { sendMail } from "@/server/mail/send";
import { normalizeEmail, nowIso } from "@/server/repos/util";
import { adminTicketLink, ticketLink, verifyTicketToken } from "./access";
import type { HelpTurn } from "./assistant";
import { appendMessage, createTicket, getThread, getTicket, newMessageId, nextTicketNumber, updateTicket } from "./repo";
import type { Ticket, TicketAttachment, TicketChannel, TicketMessage, TicketThread } from "./types";

export type ServiceErrorCode = "no_existe" | "enlace" | "estado" | "correo";
export class ServiceError extends Error {
  constructor(
    readonly code: ServiceErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const tags = (number: string) => ({ tags: { ticket: number } });
const firstWords = (text: string, max: number) => {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6)).trimEnd()}…`;
};
const subjectFor = (topic: TicketTopic, message: string) => `${ticketTopics[topic]} · ${firstWords(message, 70)}`;

export type OpenTicketInput = {
  name: string;
  email: string;
  phone?: string;
  topic: TicketTopic;
  orderNumber?: string;
  message: string;
  channel: TicketChannel;
  pagePath?: string;
  attachments?: TicketAttachment[];
  /** Conversación previa con Luma (si la clienta pidió hablar con una persona). */
  transcript?: HelpTurn[];
};

/** Abre una consulta: crea el ticket, el acuse para la clienta y el aviso interno. */
export async function openTicket(input: OpenTicketInput): Promise<{ ticket: Ticket; link: string }> {
  const now = nowIso();
  const number = await nextTicketNumber();
  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  const messages: TicketMessage[] = [];
  if (input.transcript?.length) {
    const before = new Date(new Date(now).getTime() - 1000).toISOString();
    const body = input.transcript.map((t) => `${t.role === "clienta" ? name : "Luma"}: ${t.text}`).join("\n\n");
    messages.push({ id: newMessageId(), ticket: number, author: "luma", authorName: "Luma", body, createdAt: before });
  }
  messages.push({
    id: newMessageId(),
    ticket: number,
    author: "clienta",
    authorName: name,
    body: input.message.trim(),
    ...(input.attachments?.length ? { attachments: input.attachments } : {}),
    createdAt: now,
  });
  const ticket: Ticket = {
    number,
    status: "abierta",
    topic: input.topic,
    subject: subjectFor(input.topic, input.message),
    customerEmail: email,
    customerName: name,
    ...(input.phone ? { customerPhone: input.phone } : {}),
    ...(input.orderNumber ? { orderNumber: input.orderNumber.toUpperCase() } : {}),
    channel: input.channel,
    ...(input.pagePath ? { pagePath: input.pagePath } : {}),
    createdAt: now,
    updatedAt: now,
    lastMessageAt: now,
    lastCustomerAt: now,
    messageCount: messages.length,
    unreadAgent: 1,
    unreadCustomer: 0,
  };
  await createTicket(ticket, messages);
  const link = ticketLink(number);
  await Promise.all([
    sendMail("ticket_opened", email, { name, number, topicLabel: ticketTopics[input.topic], message: input.message.trim(), link, orderNumber: ticket.orderNumber }, tags(number)),
    notifyAdmin(ticket, "nueva", input.message.trim()),
  ]);
  return { ticket, link };
}

async function notifyAdmin(ticket: Ticket, event: "nueva" | "respuesta" | "calificacion", body: string) {
  await sendMail(
    "ticket_admin",
    serverEnv.mail.adminInbox,
    {
      number: ticket.number,
      name: ticket.customerName,
      email: ticket.customerEmail,
      phone: ticket.customerPhone,
      topicLabel: ticketTopics[ticket.topic],
      orderNumber: ticket.orderNumber,
      body,
      adminLink: adminTicketLink(ticket.number),
      event,
      channel: ticket.channel,
      pagePath: ticket.pagePath,
      rating: ticket.rating,
    },
    tags(ticket.number),
  );
}

/** Hilo accesible con el enlace mágico (clienta) — lanza si el enlace no sirve. */
export async function openThreadWithToken(number: string, token: string | null | undefined): Promise<TicketThread> {
  if (!verifyTicketToken(number, token)) throw new ServiceError("enlace", "Este enlace no es válido.");
  const thread = await getThread(number);
  if (!thread) throw new ServiceError("no_existe", "No encontramos esta consulta.");
  return thread;
}

/** La clienta agrega un mensaje desde su enlace: la consulta vuelve a "por responder" y se avisa a la tienda. */
export async function customerReply(input: { number: string; token: string | null | undefined; body: string; attachments?: TicketAttachment[] }): Promise<Ticket> {
  if (!verifyTicketToken(input.number, input.token)) throw new ServiceError("enlace", "Este enlace no es válido.");
  const ticket = await getTicket(input.number);
  if (!ticket) throw new ServiceError("no_existe", "No encontramos esta consulta.");
  const message: TicketMessage = {
    id: newMessageId(),
    ticket: ticket.number,
    author: "clienta",
    authorName: ticket.customerName,
    body: input.body.trim(),
    ...(input.attachments?.length ? { attachments: input.attachments } : {}),
    createdAt: nowIso(),
  };
  await appendMessage(ticket.number, message, { status: "abierta", unread: "agent" });
  await notifyAdmin({ ...ticket, status: "abierta" }, "respuesta", message.body);
  return { ...ticket, status: "abierta" };
}

/** Respuesta de la tienda (o nota interna). Con `resolve`, cierra la consulta en el mismo paso. */
export async function agentReply(input: { number: string; actor: string; actorName?: string; body: string; internal?: boolean; resolve?: boolean }): Promise<Ticket> {
  const ticket = await getTicket(input.number);
  if (!ticket) throw new ServiceError("no_existe", "No encontramos esta consulta.");
  const message: TicketMessage = {
    id: newMessageId(),
    ticket: ticket.number,
    author: "tienda",
    authorName: input.actorName ?? "Caro",
    body: input.body.trim(),
    ...(input.internal ? { internal: true } : {}),
    createdAt: nowIso(),
  };
  if (input.internal) {
    await appendMessage(ticket.number, message);
    return ticket;
  }
  const status: TicketStatus = input.resolve ? "resuelta" : "esperando";
  await appendMessage(ticket.number, message, { status, firstResponse: true, unread: "customer" });
  await sendMail(
    "ticket_reply",
    ticket.customerEmail,
    { name: ticket.customerName, number: ticket.number, body: message.body, link: ticketLink(ticket.number), resolved: input.resolve === true },
    tags(ticket.number),
  );
  return { ...ticket, status };
}

/** Cambia el estado sin mensaje: resolver avisa a la clienta; reabrir o volver a "por responder" no. */
export async function setTicketStatus(number: string, status: TicketStatus): Promise<Ticket> {
  const ticket = await getTicket(number);
  if (!ticket) throw new ServiceError("no_existe", "No encontramos esta consulta.");
  if (ticket.status === status) return ticket;
  await updateTicket(number, { status });
  if (status === "resuelta") {
    await sendMail("ticket_resolved", ticket.customerEmail, { name: ticket.customerName, number, link: ticketLink(number) }, tags(number));
  }
  return { ...ticket, status };
}

/** Calificación de la clienta (1 a 5) sobre una consulta resuelta. */
export async function rateTicket(input: { number: string; token: string | null | undefined; rating: number; comment?: string }): Promise<void> {
  if (!verifyTicketToken(input.number, input.token)) throw new ServiceError("enlace", "Este enlace no es válido.");
  const ticket = await getTicket(input.number);
  if (!ticket) throw new ServiceError("no_existe", "No encontramos esta consulta.");
  if (ticket.status !== "resuelta") throw new ServiceError("estado", "La consulta todavía está en curso.");
  const rating = Math.min(5, Math.max(1, Math.round(input.rating)));
  const comment = input.comment?.trim() || undefined;
  await updateTicket(input.number, { rating, ratedAt: nowIso(), ...(comment ? { ratingComment: comment } : {}) });
  await notifyAdmin({ ...ticket, rating }, "calificacion", comment ?? "");
}

/** Reenvía el enlace de seguimiento al correo con el que se abrió la consulta (respuesta neutra si no coincide). */
export async function resendTicketLink(number: string, email: string): Promise<void> {
  const ticket = await getTicket(number).catch(() => null);
  if (!ticket || ticket.customerEmail !== normalizeEmail(email)) return;
  await sendMail(
    "ticket_link",
    ticket.customerEmail,
    { name: ticket.customerName, number, link: ticketLink(number), statusLabel: ticketStatusMeta[ticket.status].customerLabel },
    tags(number),
  );
}
