/** Correos del centro de ayuda (tickets): acuse, respuesta, cierre, enlace y aviso interno. */
import { site, whatsappLink } from "@/lib/site";
import { C, SANS, SERIF, button, callout, esc, eyebrow, heading, kv, kvTable, layout, multiline, paragraph, row, txt } from "../engine";
import type { RenderedMail, TicketAdminData, TicketLinkData, TicketOpenedData, TicketReplyData, TicketResolvedData } from "../types";

const first = (name: string) => name.trim().split(/\s+/)[0] || name;
const REASON = "Te enviamos este correo porque abriste una consulta en el centro de ayuda de carosaez.cl.";

/** Fila de estrellas para calificar con un clic (1 a 5), cada una un enlace con ?calificar=N. */
function stars(link: string) {
  const items = [1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<a href="${esc(`${link}&calificar=${n}`)}" style="display:inline-block;margin:0 3px;min-width:34px;padding:9px 0;border:1px solid ${C.gold};border-radius:2px;font-family:${SANS};font-size:12px;line-height:14px;color:${C.ink};text-decoration:none" class="t-ink">${n}&nbsp;&#9733;</a>`,
    )
    .join("");
  return row(
    `<p style="margin:0 0 12px;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.24em;text-transform:uppercase;font-weight:500;color:${C.goldDeep}" class="t-gold">¿Cómo te atendimos?</p><div>${items}</div><p style="margin:12px 0 0;font-family:${SANS};font-size:12px;line-height:18px;color:${C.taupe}" class="t-taupe">1 = mal · 5 = excelente. Un clic basta.</p>`,
    { pad: "0 44px 26px", align: "center" },
  );
}

export function ticketOpened(data: TicketOpenedData): RenderedMail {
  const subject = `Recibimos tu consulta ${data.number}`;
  const meta = [data.topicLabel, data.orderNumber ? `Pedido ${data.orderNumber}` : ""].filter(Boolean).join("  ·  ");
  const body = [
    eyebrow("Consulta recibida"),
    heading(`Gracias por escribirnos, *${first(data.name)}*`),
    paragraph(
      `Tu consulta quedó registrada con el número <strong style="color:${C.ink}">${esc(data.number)}</strong>. Caro la revisa personalmente y te responde dentro de 24 horas hábiles (${site.hours.toLowerCase()}).`,
      { align: "center", pad: "0 52px 22px", raw: true },
    ),
    callout(
      `<p style="margin:0 0 10px;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.24em;text-transform:uppercase;font-weight:500;color:${C.goldDeep}" class="t-gold">Tu mensaje</p>${
        meta ? `<p style="margin:0 0 10px;font-family:${SANS};font-size:12px;line-height:18px;color:${C.taupe}" class="t-taupe">${esc(meta)}</p>` : ""
      }<p style="margin:0;font-family:${SERIF};font-style:italic;font-size:15px;line-height:24px;color:${C.ink}" class="t-ink">&ldquo;${multiline(data.message)}&rdquo;</p>`,
      { align: "left", pad: "4px 44px 24px" },
    ),
    paragraph("Desde este enlace puedes seguir la conversación y agregar lo que quieras, sin contraseña.", { align: "center", muted: true, size: 13, pad: "0 52px 14px" }),
    button("Seguir mi consulta", data.link, "primary", "0 44px 14px"),
    button("Escribir por WhatsApp", whatsappLink(`Hola Caro Sáez, escribo por mi consulta ${data.number}`), "outline", "0 44px 26px"),
  ].join("");
  const text = [
    `Recibimos tu consulta ${data.number}`,
    "",
    `Gracias por escribirnos, ${first(data.name)}. Caro la revisa personalmente y te responde dentro de 24 horas hábiles (${site.hours}).`,
    "",
    ...(meta ? [meta, ""] : []),
    `"${data.message}"`,
    "",
    `Sigue tu consulta aquí (sin contraseña): ${data.link}`,
    `WhatsApp: ${whatsappLink()}`,
    txt.footer({ reason: REASON }),
  ].join("\n");
  return { subject, html: layout({ title: subject, preheader: `Tu consulta ${data.number} quedó registrada. Te respondemos dentro de 24 horas hábiles.`, body, footer: "full", reason: REASON }), text };
}

export function ticketReply(data: TicketReplyData): RenderedMail {
  const subject = data.resolved ? `Resolvimos tu consulta ${data.number}` : `Caro te respondió · ${data.number}`;
  const body = [
    eyebrow(data.resolved ? "Consulta resuelta" : "Nueva respuesta"),
    heading(`Hola, *${first(data.name)}*`),
    callout(`<p style="margin:0;font-family:${SANS};font-size:15px;line-height:25px;color:${C.ink}" class="t-ink">${multiline(data.body)}</p>`, { align: "left", pad: "4px 44px 24px" }),
    paragraph(
      data.resolved
        ? "Si quedó algo pendiente, responde desde el enlace y la consulta se reabre sola."
        : "¿Quieres agregar algo? Responde desde el enlace: ahí queda toda la conversación.",
      { align: "center", muted: true, size: 13, pad: "0 52px 14px" },
    ),
    button(data.resolved ? "Ver la conversación" : "Responder", data.link, "primary", "0 44px 26px"),
    ...(data.resolved ? [stars(data.link)] : []),
  ].join("");
  const text = [
    subject,
    "",
    `Hola, ${first(data.name)}:`,
    "",
    data.body,
    "",
    data.resolved ? "Si quedó algo pendiente, responde desde el enlace y la consulta se reabre sola." : "¿Quieres agregar algo? Responde desde el enlace: ahí queda toda la conversación.",
    data.link,
    ...(data.resolved ? ["", `¿Cómo te atendimos? Califica de 1 a 5: ${data.link}&calificar=5`] : []),
    txt.footer({ reason: REASON }),
  ].join("\n");
  return { subject, html: layout({ title: subject, preheader: data.body.slice(0, 110), body, footer: "full", reason: REASON }), text };
}

export function ticketResolved(data: TicketResolvedData): RenderedMail {
  const subject = `Tu consulta ${data.number} quedó resuelta`;
  const body = [
    eyebrow("Consulta resuelta"),
    heading(`Listo, *${first(data.name)}*`),
    paragraph(`Marcamos tu consulta ${esc(data.number)} como resuelta. Si quedó algo pendiente, responde desde el enlace y se reabre sola.`, {
      align: "center",
      pad: "0 52px 22px",
    }),
    button("Ver la conversación", data.link, "outline", "0 44px 26px"),
    stars(data.link),
  ].join("");
  const text = [
    subject,
    "",
    `Listo, ${first(data.name)}. Marcamos tu consulta ${data.number} como resuelta. Si quedó algo pendiente, responde desde el enlace y se reabre sola.`,
    data.link,
    "",
    `¿Cómo te atendimos? Califica de 1 a 5: ${data.link}&calificar=5`,
    txt.footer({ reason: REASON }),
  ].join("\n");
  return { subject, html: layout({ title: subject, preheader: "Gracias por escribirnos. ¿Cómo te atendimos?", body, footer: "full", reason: REASON }), text };
}

export function ticketLink(data: TicketLinkData): RenderedMail {
  const subject = `Tu enlace para seguir la consulta ${data.number}`;
  const body = [
    eyebrow("Centro de ayuda"),
    heading(`Aquí está tu enlace, *${first(data.name)}*`),
    paragraph(`Tu consulta ${esc(data.number)} está ${esc(data.statusLabel.toLowerCase())}. Con este enlace la sigues y respondes sin contraseña.`, { align: "center", pad: "0 52px 22px" }),
    button("Abrir mi consulta", data.link, "primary", "0 44px 26px"),
  ].join("");
  const text = [subject, "", `Tu consulta ${data.number} está ${data.statusLabel.toLowerCase()}.`, data.link, txt.footer({ reason: REASON })].join("\n");
  return { subject, html: layout({ title: subject, preheader: "Sigue y responde tu consulta sin contraseña.", body, footer: "full", reason: REASON }), text };
}

/** Aviso interno a hola@: consulta nueva, respuesta de la clienta o calificación. Se responde desde el admin. */
export function ticketAdmin(data: TicketAdminData): RenderedMail {
  const label = data.event === "nueva" ? "Nueva consulta" : data.event === "respuesta" ? "La clienta respondió" : "Calificación recibida";
  const subject = `[Ayuda ${data.number}] ${label} · ${data.name}`;
  const rows = [
    kv("Consulta", data.number),
    kv("Nombre", data.name),
    kv("Correo", `<a href="mailto:${esc(data.email)}" style="color:${C.bronze}">${esc(data.email)}</a>`, { raw: true }),
    data.phone ? kv("Teléfono", data.phone) : "",
    kv("Tema", data.topicLabel),
    data.orderNumber ? kv("Pedido", data.orderNumber) : "",
    kv("Canal", data.channel),
    data.pagePath ? kv("Página", data.pagePath) : "",
    data.rating ? kv("Calificación", `${data.rating} de 5`) : "",
  ].join("");
  const body = [
    eyebrow("Centro de ayuda", "left"),
    heading(`*${label}*`, { align: "left", size: 24, pad: "0 44px 12px" }),
    row(kvTable(rows), { pad: "0 44px 14px" }),
    ...(data.body ? [callout(`<p style="margin:0;font-family:${SANS};font-size:14px;line-height:23px;color:${C.ink}" class="t-ink">${multiline(data.body)}</p>`, { align: "left", pad: "4px 44px 18px" })] : []),
    paragraph("Responde desde el admin: la clienta recibe el correo con el enlace a su hilo y todo queda registrado.", { muted: true, size: 12, pad: "0 44px 16px" }),
    button("Abrir en el admin", data.adminLink, "primary", "0 44px 22px"),
  ].join("");
  const text = [
    `${label} · ${data.number}`,
    "",
    `Nombre: ${data.name}`,
    `Correo: ${data.email}`,
    ...(data.phone ? [`Teléfono: ${data.phone}`] : []),
    `Tema: ${data.topicLabel}`,
    ...(data.orderNumber ? [`Pedido: ${data.orderNumber}`] : []),
    `Canal: ${data.channel}`,
    ...(data.rating ? [`Calificación: ${data.rating} de 5`] : []),
    "",
    data.body,
    "",
    `Responder en el admin: ${data.adminLink}`,
    txt.footer({ admin: true }),
  ].join("\n");
  return { subject, html: layout({ title: subject, preheader: `${data.name}: ${data.body.slice(0, 90)}`, body, footer: "admin", logo: false }), text };
}
