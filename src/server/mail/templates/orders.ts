import { formatPrice } from "@/lib/format";
import { commerce, site } from "@/lib/site";
import {
  C, SANS, SERIF, button, callout, divider, esc, eyebrow, heading, infoCell, layout, paragraph, row, rule, twoCols, txt,
} from "../engine";
import type { OrderMailData, RenderedMail } from "../types";
import {
  addressLines, carrierLabel, firstName, giftBlock, greet, linesBlock, orderNumberBlock, orderUrl, paymentInfo, shippingInfo, totalsBlock, trackingLink,
} from "./parts";
import { shippingAmountLabel } from "@/lib/shipping-collect";

const box = (inner: string) => callout(inner, { pad: "4px 44px 22px" });

export function orderConfirmation({ order, etaText, orderUrl: url }: OrderMailData): RenderedMail {
  const pending = order.status === "pending_payment";
  const name = firstName(order);
  const subject = pending ? `Recibimos tu pedido ${order.orderNumber}` : `Tu pedido ${order.orderNumber} está confirmado`;
  const pay = paymentInfo(order);
  const ship = shippingInfo(order, etaText);
  const addr = addressLines(order);
  const link = orderUrl(order, url);
  const payHtml = `${esc(pay.title)}${pay.detail ? `<br><span style="color:${C.taupe}" class="t-taupe">${esc(pay.detail)}</span>` : ""}`;
  const shipHtml = `${esc(ship.title)}${ship.detail ? `<br><span style="color:${C.taupe}" class="t-taupe">${esc(ship.detail)}</span>` : ""}`;
  const addrHtml = `${esc(`${order.customer.firstName} ${order.customer.lastName}`.trim())}<br>${addr.map(esc).join("<br>")}${order.customer.phone ? `<br><span style="color:${C.taupe}" class="t-taupe">${esc(order.customer.phone)}</span>` : ""}`;

  const intro = pending
    ? `${greet(name)} guardamos tu pedido. Estamos esperando tu transferencia: apenas la confirmemos, empezamos a prepararlo con mucho cariño. Si necesitas los datos de la cuenta, escríbenos a ${site.email}.`
    : `${greet(name)} gracias por elegirnos. Ya recibimos tu pago y estamos preparando tu pedido con mucho cariño, listo para regalar o regalarte.`;

  const body = [
    eyebrow(pending ? "Pedido recibido" : "Pago confirmado"),
    heading(pending ? "Recibimos tu *pedido*" : "Gracias por tu *compra*"),
    paragraph(intro, { align: "center", pad: "0 52px 22px" }),
    box(orderNumberBlock(order)),
    linesBlock(order.lines),
    totalsBlock(order),
    rule("0 44px"),
    row("", { pad: "10px 0 0" }),
    twoCols(infoCell("Dirección de envío", addrHtml), infoCell("Método de envío", shipHtml)),
    twoCols(infoCell("Método de pago", payHtml), infoCell("Contacto", `${esc(order.customer.email)}${order.customer.rut ? `<br>RUT ${esc(order.customer.rut)}` : ""}`)),
    order.giftMessage ? callout(giftBlock(order.giftMessage), { pad: "4px 44px 22px" }) : "",
    button("Ver mi pedido", link, "primary", "10px 44px 22px"),
    paragraph(`¿Dudas? Responde este correo o escríbenos por WhatsApp. Tienes ${commerce.returnDays} días para cambios (aros, solo por falla).`, { align: "center", muted: true, size: 12, pad: "0 52px 22px" }),
  ].join("");

  const addrText = [`${order.customer.firstName} ${order.customer.lastName}`.trim(), ...addr].join("\n  ");
  const text = [
    pending ? `${greet(name)} recibimos tu pedido.` : `${greet(name)} gracias por tu compra.`,
    pending ? "Estamos esperando tu transferencia; apenas la confirmemos, lo preparamos." : "Ya recibimos tu pago y estamos preparando tu pedido.",
    "",
    `Pedido ${order.orderNumber}`,
    "",
    ...order.lines.map((l) => `· ${l.name}${l.option ? ` (${l.option})` : ""} x${l.quantity} — ${formatPrice(l.lineTotal)}`),
    "",
    `Subtotal: ${formatPrice(order.subtotal)}`,
    ...(order.discount?.amount ? [`Descuento ${order.discount.code}: -${formatPrice(order.discount.amount)}`] : []),
    `Envío: ${shippingAmountLabel(order.shipment, order.shippingPrice, formatPrice)}`,
    `TOTAL: ${formatPrice(order.total)}`,
    "",
    `Envío a:\n  ${addrText}`,
    `Método de envío: ${ship.title}${ship.detail ? ` (${ship.detail})` : ""}`,
    `Pago: ${pay.title}${pay.detail ? ` (${pay.detail})` : ""}`,
    ...(order.giftMessage ? ["", `Mensaje de regalo: "${order.giftMessage}"`] : []),
    "",
    `Ver mi pedido: ${link}`,
    txt.footer(),
  ].join("\n");

  return {
    subject,
    html: layout({
      title: subject,
      preheader: pending ? `Pedido ${order.orderNumber}: te avisamos apenas confirmemos tu transferencia.` : `Pedido ${order.orderNumber} por ${formatPrice(order.total)}. Ya lo estamos preparando.`,
      body,
      footer: "full",
      reason: "Te escribimos por tu compra en carosaez.cl.",
    }),
    text,
  };
}

export function orderShipped({ order, etaText, orderUrl: url }: OrderMailData): RenderedMail {
  const name = firstName(order);
  const s = order.shipment;
  const subject = `Tu pedido ${order.orderNumber} va en camino`;
  const tracking = trackingLink(order, url);
  const pickup = s.carrier === "retiro";
  const addr = addressLines(order);
  const trackBox = pickup
    ? `<p style="margin:0;font-family:${SERIF};font-size:20px;line-height:28px;color:${C.ink}" class="t-ink">Tu pedido está listo para retirar</p><p style="margin:8px 0 0;font-family:${SANS};font-size:12px;line-height:19px;color:${C.taupe}" class="t-taupe">Te escribimos para coordinar día y hora.</p>`
    : `<p style="margin:0 0 6px;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.26em;text-transform:uppercase;font-weight:500;color:${C.taupe}" class="t-taupe">${esc(carrierLabel(order))}</p>${
        s.trackingNumber
          ? `<p style="margin:0 0 4px;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.2em;text-transform:uppercase;color:${C.taupe}" class="t-taupe">N.º de seguimiento</p><p style="margin:0;font-family:${SANS};font-size:22px;line-height:32px;letter-spacing:0.1em;font-weight:500;color:${C.ink}" class="t-ink">${esc(s.trackingNumber)}</p>`
          : `<p style="margin:0;font-family:${SERIF};font-size:20px;line-height:28px;color:${C.ink}" class="t-ink">${esc(s.serviceName)}</p>`
      }${etaText ? `<p style="margin:10px 0 0;font-family:${SANS};font-size:12px;line-height:19px;color:${C.taupe}" class="t-taupe">Llegada estimada: ${esc(etaText)}</p>` : ""}`;

  const body = [
    eyebrow(pickup ? "Listo para retirar" : "En camino"),
    heading(pickup ? "Tu pedido está *listo*" : "Tu pedido va en *camino*"),
    paragraph(
      pickup
        ? `${greet(name)} tu pedido ${order.orderNumber} ya está preparado en su caja de regalo.`
        : `${greet(name)} tu pedido ${order.orderNumber} ya salió de nuestras manos y viaja hacia ti en su caja de regalo.`,
      { align: "center", pad: "0 52px 22px" },
    ),
    box(trackBox),
    pickup ? "" : button("Rastrear mi envío", tracking, "primary", "6px 44px 26px"),
    rule("0 44px"),
    row("", { pad: "10px 0 0" }),
    linesBlock(order.lines, { size: 56, prices: false, pad: "0 44px 10px" }),
    pickup ? "" : twoCols(infoCell("Dirección de entrega", `${addr.map(esc).join("<br>")}`), infoCell("Servicio", esc(s.serviceName || carrierLabel(order)))),
    paragraph("Al recibirlo, revisa que la caja llegue en buen estado. Si algo no está bien, escríbenos y lo resolvemos.", { align: "center", muted: true, size: 12, pad: "4px 52px 22px" }),
    button("Ver mi pedido", url ?? orderUrl(order), "outline", "0 44px 22px"),
  ].join("");

  const text = [
    pickup ? `${greet(name)} tu pedido ${order.orderNumber} está listo para retirar.` : `${greet(name)} tu pedido ${order.orderNumber} va en camino.`,
    "",
    ...(pickup ? ["Te escribimos para coordinar día y hora."] : [`Transportista: ${carrierLabel(order)}`, ...(s.trackingNumber ? [`N.º de seguimiento: ${s.trackingNumber}`] : []), ...(etaText ? [`Llegada estimada: ${etaText}`] : []), `Rastrear: ${tracking}`]),
    "",
    ...order.lines.map((l) => `· ${l.name}${l.option ? ` (${l.option})` : ""} x${l.quantity}`),
    ...(pickup ? [] : ["", `Dirección: ${addr.join(", ")}`]),
    "",
    `Ver mi pedido: ${url ?? orderUrl(order)}`,
    txt.footer(),
  ].join("\n");

  return {
    subject,
    html: layout({ title: subject, preheader: s.trackingNumber ? `${carrierLabel(order)} · seguimiento ${s.trackingNumber}` : "Ya salió de nuestras manos y viaja hacia ti.", body, footer: "full", reason: "Te escribimos por tu compra en carosaez.cl." }),
    text,
  };
}

const tip = (n: string, t: string) =>
  `<tr><td width="28" valign="top" style="padding:0 0 10px;font-family:${SERIF};font-style:italic;font-size:15px;line-height:22px;color:${C.goldDeep}" class="t-gold">${n}</td><td valign="top" style="padding:0 0 10px;font-family:${SANS};font-size:13px;line-height:21px;color:${C.ink}" class="t-ink">${esc(t)}</td></tr>`;

export function orderDelivered({ order, orderUrl: url }: OrderMailData): RenderedMail {
  const name = firstName(order);
  const subject = `Tu pedido ${order.orderNumber} ya llegó`;
  // Con la ficha de Google configurada, la reseña va ahí (cuentan para el SEO local y las estrellas en Google).
  // Sin ella, la opinión llega por el formulario de contacto: el sitio no publica reseñas.
  const googleReview = site.googleReviewUrl;
  const reviewUrl = googleReview || "/contacto";
  const reviewLabel = googleReview ? "Dejar mi reseña" : "Cuéntanos qué te pareció";
  const tips = [
    "Guárdala en su caja o bolsita cuando no la uses.",
    "Evita perfumes, cremas, agua de mar y piscina.",
    "Límpiala con un paño suave y seco.",
  ];
  const body = [
    eyebrow("Entregado"),
    heading("Tu pedido *llegó*"),
    paragraph(`${greet(name)} esperamos que tus joyas te acompañen en todas tus historias. Para que se mantengan luminosas, te dejamos tres cuidados simples.`, { align: "center", pad: "0 52px 20px" }),
    linesBlock(order.lines, { size: 56, prices: false, pad: "0 44px 14px" }),
    callout(
      `<p style="margin:0 0 14px;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.24em;text-transform:uppercase;font-weight:500;color:${C.goldDeep}" class="t-gold">Cuidados</p><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="left">${tips.map((t, i) => tip(`0${i + 1}`, t)).join("")}</table>`,
      { pad: "4px 44px 22px", align: "left" },
    ),
    button("Cuidado de tus joyas", "/cuidados", "outline", "0 44px 28px"),
    divider("0 44px 18px"),
    heading("¿Qué te pareció?", { size: 22, pad: "0 44px 10px" }),
    paragraph(
      googleReview
        ? "Tu opinión nos ayuda a seguir eligiendo joyas para mujeres reales, y a otras clientas a elegir mejor. Te toma un minuto."
        : "Tu opinión nos ayuda a seguir eligiendo joyas para mujeres reales. Te toma un minuto.",
      { align: "center", pad: "0 52px 18px" },
    ),
    button(reviewLabel, reviewUrl, "primary", "0 44px 20px"),
    paragraph(`¿Algo no salió como esperabas? Escríbenos a ${site.email}: tienes ${commerce.returnDays} días para cambios (aros, solo por falla).`, { align: "center", muted: true, size: 12, pad: "0 52px 22px" }),
  ].join("");

  const text = [
    `${greet(name)} tu pedido ${order.orderNumber} ya llegó. Esperamos que tus joyas te acompañen en todas tus historias.`,
    "",
    ...order.lines.map((l) => `· ${l.name}${l.option ? ` (${l.option})` : ""} x${l.quantity}`),
    "",
    "Cuidados:",
    ...tips.map((t, i) => `  ${i + 1}. ${t}`),
    `Más cuidados: ${site.url}/cuidados`,
    "",
    googleReview ? `¿Qué te pareció? Deja tu reseña: ${googleReview}` : `¿Qué te pareció? Cuéntanos: ${site.url}${reviewUrl}`,
    `¿Algo no salió bien? Escríbenos a ${site.email}: tienes ${commerce.returnDays} días para cambios (aros, solo por falla).`,
    txt.footer(),
  ].join("\n");

  void url;
  return {
    subject,
    html: layout({ title: subject, preheader: "Cuidados para que tus joyas brillen, y cuéntanos qué te parecieron.", body, footer: "full", reason: "Te escribimos por tu compra en carosaez.cl." }),
    text,
  };
}

