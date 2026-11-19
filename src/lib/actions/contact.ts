"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { serverEnv } from "@/server/env";
import { clientIp, hit } from "@/server/mail/limit";
import { sendMail } from "@/server/mail/send";
import { openTicket } from "@/server/support/service";
import type { TicketTopic } from "@/lib/support";
import {
  contactReasons,
  contactReasonValues,
  MESSAGE_MAX_LENGTH,
  type ContactField,
  type ContactReason,
} from "@/components/content/contact-options";

/** Motivo del formulario → tema del centro de ayuda. */
const topicFor: Record<ContactReason, TicketTopic> = { producto: "joya", pedido: "pedido", cambios: "cambios", corporativo: "regalo", otro: "otro" };

export type ContactValues = Partial<Record<ContactField, string>>;

export type ContactState =
  | { status: "idle" }
  | {
      status: "error";
      message: string;
      fieldErrors: Partial<Record<ContactField, string>>;
      values: ContactValues;
    }
  | { status: "success"; firstName: string; email: string; ticket: string };

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { error: "Cuéntanos tu nombre." })
    .max(80, { error: "Tu nombre no puede superar los 80 caracteres." }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, { error: "Ingresa tu correo electrónico." })
    .pipe(z.email({ error: "Ingresa un correo válido, por ejemplo nombre@correo.cl." })),
  phone: z
    .string()
    .trim()
    .refine((value) => value === "" || /^\+?[\d\s().-]{8,20}$/.test(value), {
      error: "Ingresa un teléfono válido, por ejemplo +56 9 1234 5678.",
    }),
  reason: z.enum(contactReasonValues, { error: "Elige el motivo de tu mensaje." }),
  order: z.string().trim().max(30, { error: "Revisa el número de pedido." }),
  message: z
    .string()
    .trim()
    .min(10, { error: "Cuéntanos un poco más: al menos 10 caracteres." })
    .max(MESSAGE_MAX_LENGTH, { error: "Tu mensaje supera los 2.000 caracteres." }),
});

/**
 * Recibe el formulario de contacto: valida con zod, aplica límite por IP (en memoria), envía el mensaje
 * al buzón de la tienda (Reply-To = correo de la clienta) y un acuse de recibo a la clienta.
 */
export async function sendContactMessage(_previous: ContactState, formData: FormData): Promise<ContactState> {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };

  // Campo trampa invisible para personas: si viene con contenido, es un bot.
  if (text("company")) {
    return { status: "success", firstName: "", email: "", ticket: "" };
  }

  const values: ContactValues = {
    name: text("name"),
    email: text("email"),
    phone: text("phone"),
    reason: text("reason"),
    order: text("order"),
    message: text("message"),
  };

  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    const errors: Partial<Record<ContactField, string>> = {};
    for (const [field, messages] of Object.entries(fieldErrors) as [ContactField, string[] | undefined][]) {
      if (messages?.[0]) errors[field] = messages[0];
    }
    return {
      status: "error",
      message: "Revisa los campos marcados para poder enviar tu mensaje.",
      fieldErrors: errors,
      values,
    };
  }

  const ip = clientIp(await headers());
  if (!hit(`contact:${ip}`, 5, 10 * 60 * 1000).ok) {
    return { status: "error", message: "Enviaste varios mensajes seguidos. Prueba de nuevo en unos minutos o escríbenos por WhatsApp.", fieldErrors: {}, values };
  }

  const { name, email, phone, reason, order, message } = parsed.data;
  const firstName = name.split(/\s+/)[0] ?? name;
  // Camino principal: la consulta entra al centro de ayuda (ticket con seguimiento y bandeja en el admin).
  try {
    const { ticket } = await openTicket({ name, email, phone: phone || undefined, topic: topicFor[reason], orderNumber: order || undefined, message, channel: "contacto", pagePath: "/contacto" });
    return { status: "success", firstName, email, ticket: ticket.number };
  } catch (error) {
    console.error("[contacto] no se pudo abrir el ticket, se envía por correo:", error instanceof Error ? error.message : error);
  }
  // Respaldo: correo directo a hola@ (como antes), con una referencia.
  const ticket = `REF-${crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;
  const payload = { name, email, phone: phone || undefined, reasonLabel: contactReasons[reason], order: order || undefined, ticket, message };

  const toStore = await sendMail("contact_admin", serverEnv.mail.adminInbox, payload, { replyTo: email, tags: { ticket } });
  if (!toStore.ok) {
    return {
      status: "error",
      message: "No pudimos enviar tu mensaje en este momento. Inténtalo de nuevo o escríbenos a hola@carosaez.cl.",
      fieldErrors: {},
      values,
    };
  }
  // El acuse es secundario: si falla, el mensaje igualmente llegó al equipo.
  await sendMail("contact_received", email, payload, { tags: { ticket } });

  return { status: "success", firstName, email, ticket };
}
