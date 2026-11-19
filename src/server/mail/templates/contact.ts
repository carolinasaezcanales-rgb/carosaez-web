import { site, whatsappLink } from "@/lib/site";
import { C, SANS, SERIF, button, callout, esc, eyebrow, heading, kv, kvTable, layout, multiline, paragraph, row, siteBase, txt } from "../engine";
import type { ContactAdminData, ContactReceivedData, RenderedMail } from "../types";

const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export function contactReceived(data: ContactReceivedData): RenderedMail {
  const subject = "Recibimos tu mensaje";
  const meta = [data.reasonLabel, data.order ? `Pedido ${data.order}` : "", data.ticket ? `Ref. ${data.ticket}` : ""].filter(Boolean).join("  ·  ");
  const body = [
    eyebrow("Mensaje recibido"),
    heading(`Gracias por escribirnos, *${first(data.name)}*`),
    paragraph(`Recibimos tu mensaje y te responderemos lo antes posible, por este mismo correo. Nuestro horario de atención es ${site.hours.toLowerCase()}.`, { align: "center", pad: "0 52px 22px" }),
    callout(
      `<p style="margin:0 0 10px;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.24em;text-transform:uppercase;font-weight:500;color:${C.goldDeep}" class="t-gold">Tu mensaje</p>${
        meta ? `<p style="margin:0 0 10px;font-family:${SANS};font-size:12px;line-height:18px;color:${C.taupe}" class="t-taupe">${esc(meta)}</p>` : ""
      }<p style="margin:0;font-family:${SERIF};font-style:italic;font-size:15px;line-height:24px;color:${C.ink}" class="t-ink">&ldquo;${multiline(data.message)}&rdquo;</p>`,
      { align: "left", pad: "4px 44px 24px" },
    ),
    paragraph("Si es algo urgente, también puedes escribirnos por WhatsApp.", { align: "center", muted: true, size: 13, pad: "0 52px 14px" }),
    button("Escribir por WhatsApp", whatsappLink(), "outline", "0 44px 24px"),
  ].join("");
  const text = [
    `Gracias por escribirnos, ${first(data.name)}.`,
    "",
    `Recibimos tu mensaje y te responderemos lo antes posible, por este mismo correo. Horario de atención: ${site.hours}.`,
    "",
    ...(meta ? [meta, ""] : []),
    `"${data.message}"`,
    "",
    `Si es urgente, escríbenos por WhatsApp: ${whatsappLink()}`,
    txt.footer({ reason: "Te enviamos este acuse porque escribiste desde el formulario de contacto de carosaez.cl." }),
  ].join("\n");
  return {
    subject,
    html: layout({ title: subject, preheader: "Te responderemos lo antes posible, por este mismo correo.", body, footer: "full", reason: "Te enviamos este acuse porque escribiste desde el formulario de contacto de carosaez.cl." }),
    text,
  };
}

/** Aviso interno a hola@: el Reply-To es la clienta, así que basta con responder. */
export function contactAdmin(data: ContactAdminData): RenderedMail {
  const subject = `[Contacto] ${data.reasonLabel ?? "Mensaje"} · ${data.name}`;
  const rows = [
    kv("Nombre", data.name, { color: undefined }),
    kv("Correo", `<a href="mailto:${esc(data.email)}" style="color:${C.bronze}">${esc(data.email)}</a>`, { raw: true }),
    data.phone ? kv("Teléfono", data.phone) : "",
    kv("Motivo", data.reasonLabel ?? "—"),
    data.order ? kv("Pedido", data.order) : "",
    data.ticket ? kv("Referencia", data.ticket) : "",
  ].join("");
  const body = [
    eyebrow("Formulario de contacto", "left"),
    heading("Nuevo *mensaje*", { align: "left", size: 24, pad: "0 44px 12px" }),
    row(kvTable(rows), { pad: "0 44px 14px" }),
    callout(`<p style="margin:0;font-family:${SANS};font-size:14px;line-height:23px;color:${C.ink}" class="t-ink">${multiline(data.message)}</p>`, { align: "left", pad: "4px 44px 18px" }),
    paragraph("Responde a este correo: la respuesta le llega directo a la clienta.", { muted: true, size: 12, pad: "0 44px 16px" }),
    button("Responder", `mailto:${data.email}?subject=${encodeURIComponent("Re: tu mensaje a Caro Sáez Joyas")}`, "primary", "0 44px 22px"),
  ].join("");
  const text = [
    `Nuevo mensaje de contacto`,
    "",
    `Nombre: ${data.name}`,
    `Correo: ${data.email}`,
    ...(data.phone ? [`Teléfono: ${data.phone}`] : []),
    `Motivo: ${data.reasonLabel ?? "—"}`,
    ...(data.order ? [`Pedido: ${data.order}`] : []),
    ...(data.ticket ? [`Referencia: ${data.ticket}`] : []),
    "",
    data.message,
    "",
    "Responde a este correo: la respuesta le llega directo a la clienta.",
    txt.footer({ admin: true }),
  ].join("\n");
  void siteBase;
  return { subject, html: layout({ title: subject, preheader: `${data.name}: ${data.message.slice(0, 90)}`, body, footer: "admin", logo: false }), text };
}
