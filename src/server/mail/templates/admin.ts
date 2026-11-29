import { formatPrice } from "@/lib/format";
import { site } from "@/lib/site";
import { C, SANS, SERIF, button, callout, esc, eyebrow, heading, kv, kvTable, layout, multiline, paragraph, row, siteBase, txt } from "../engine";
import type { AdminLowStockData, AdminShippingNoticeData, OrderMailData, RenderedMail } from "../types";
import { addressLines, carrierLabel, dateCL, paymentInfo } from "./parts";
import { shippingAmountLabel } from "@/lib/shipping-collect";

const th = (t: string, align: "left" | "right" | "center" = "left") =>
  `<td align="${align}" style="padding:6px 8px;font-family:${SANS};font-size:10px;line-height:14px;letter-spacing:0.14em;text-transform:uppercase;font-weight:500;color:${C.taupe};border-bottom:1px solid ${C.line}" class="t-taupe bd-line">${esc(t)}</td>`;
const td = (t: string, align: "left" | "right" | "center" = "left", extra = "") =>
  `<td align="${align}" valign="top" style="padding:8px;font-family:${SANS};font-size:13px;line-height:19px;color:${C.ink};border-bottom:1px solid ${C.line};${extra}" class="t-ink bd-line">${t}</td>`;

const section = (title: string, inner: string) =>
  row(`<p style="margin:0 0 6px;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.22em;text-transform:uppercase;font-weight:500;color:${C.goldDeep}" class="t-gold">${esc(title)}</p>${inner}`, { pad: "0 44px 18px" });

export function adminNewOrder({ order, etaText }: OrderMailData): RenderedMail {
  const transfer = order.payment.provider === "transferencia";
  const awaitingTransfer = transfer && order.status === "pending_payment";
  const subject = awaitingTransfer
    ? `Nuevo pedido ${order.orderNumber} por transferencia · ${formatPrice(order.total)} (por confirmar pago)`
    : transfer
      ? `Transferencia confirmada · ${order.orderNumber} · ${formatPrice(order.total)}`
      : `Nuevo pedido ${order.orderNumber} · ${formatPrice(order.total)}`;
  const c = order.customer;
  const pay = paymentInfo(order);
  const addr = addressLines(order);
  const adminUrl = `${siteBase()}/admin/pedidos/${order.orderNumber}`;
  const lines = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${th("Producto")}${th("Cant.", "center")}${th("P. unit.", "right")}${th("Total", "right")}</tr>${order.lines
    .map((l) => `<tr>${td(`${esc(l.name)}${l.option ? `<br><span style="color:${C.taupe}" class="t-taupe">${esc(l.option)}</span>` : ""}<br><span style="color:${C.taupe};font-size:11px" class="t-taupe">${esc(l.slug)}</span>`)}${td(String(l.quantity), "center")}${td(formatPrice(l.unitPrice), "right")}${td(formatPrice(l.lineTotal), "right")}</tr>`)
    .join("")}</table>`;
  const totals = kvTable(
    [
      kv("Subtotal", formatPrice(order.subtotal)),
      order.discount?.amount ? kv(`Descuento ${order.discount.code}${order.discount.percent ? ` (${order.discount.percent}%)` : ""}`, `−${formatPrice(order.discount.amount)}`) : "",
      kv("Envío", shippingAmountLabel(order.shipment, order.shippingPrice, formatPrice)),
      kv("Total", formatPrice(order.total), { strong: true }),
    ].join(""),
  );
  const info = kvTable(
    [
      kv("Estado", order.status === "pending_payment" ? "Pendiente de pago" : order.status === "paid" ? "Pagado" : order.status),
      kv("Fecha", dateCL(order.createdAt)),
      kv("Pago", `${pay.title}${pay.detail ? ` · ${pay.detail}` : ""}`),
      order.payment.authorizationCode ? kv("Autorización", order.payment.authorizationCode) : "",
      order.payment.provider === "mercadopago" && order.payment.paymentId ? kv("N.º de operación", order.payment.paymentId) : "",
      kv("Envío", `${order.shipment.serviceName || carrierLabel(order)}${etaText ? ` · ${etaText}` : ""}`),
      order.newsletterOptIn ? kv("Newsletter", "Aceptó recibir novedades") : "",
    ].join(""),
  );
  const body = [
    eyebrow(awaitingTransfer ? "Nuevo pedido · transferencia por confirmar" : transfer ? "Transferencia confirmada" : "Nuevo pedido", "left"),
    row(`<h1 style="margin:0;font-family:${SANS};font-weight:500;font-size:22px;line-height:30px;letter-spacing:0.04em;color:${C.ink}" class="t-ink">${esc(order.orderNumber)} <span style="color:${C.bronze}" class="t-bronze">&middot; ${formatPrice(order.total)}</span></h1>`, { pad: "0 44px 14px" }),
    section("Resumen", info),
    section("Productos", lines),
    row(totals, { pad: "0 44px 18px" }),
    section("Cliente", `<p style="margin:0;font-family:${SANS};font-size:13px;line-height:21px;color:${C.ink}" class="t-ink">${esc(`${c.firstName} ${c.lastName}`.trim())}<br><a href="mailto:${esc(c.email)}" style="color:${C.bronze}">${esc(c.email)}</a>${c.phone ? `<br>${esc(c.phone)}` : ""}${c.rut ? `<br>RUT ${esc(c.rut)}` : ""}</p>`),
    section("Dirección de envío", `<p style="margin:0;font-family:${SANS};font-size:13px;line-height:21px;color:${C.ink}" class="t-ink">${addr.map(esc).join("<br>")}</p>`),
    order.giftMessage ? section("Mensaje de regalo", `<p style="margin:0;font-family:${SERIF};font-style:italic;font-size:15px;line-height:24px;color:${C.bronze}" class="t-bronze">&ldquo;${multiline(order.giftMessage)}&rdquo;</p>`) : "",
    awaitingTransfer
      ? callout(`<p style="margin:0;font-family:${SANS};font-size:12px;line-height:19px;color:${C.taupe}" class="t-taupe">El cliente eligió pagar por transferencia. Revisa el depósito en tu banco y márcalo como pagado desde el pedido; ahí se envía su confirmación y el stock queda reservado mientras tanto.</p>`, { align: "left", pad: "0 44px 18px" })
      : "",
    button(awaitingTransfer ? "Abrir pedido y confirmar el pago" : "Abrir pedido en el admin", adminUrl, "primary", "6px 44px 22px"),
  ].join("");
  const text = [
    `NUEVO PEDIDO ${order.orderNumber} · ${formatPrice(order.total)}`,
    dateCL(order.createdAt),
    "",
    ...order.lines.map((l) => `· ${l.name}${l.option ? ` (${l.option})` : ""} [${l.slug}] x${l.quantity} — ${formatPrice(l.lineTotal)}`),
    "",
    `Subtotal ${formatPrice(order.subtotal)}${order.discount?.amount ? ` · Descuento ${order.discount.code} -${formatPrice(order.discount.amount)}` : ""} · Envío ${shippingAmountLabel(order.shipment, order.shippingPrice, formatPrice)}`,
    `TOTAL ${formatPrice(order.total)}`,
    "",
    `Cliente: ${c.firstName} ${c.lastName} <${c.email}> ${c.phone ?? ""}${c.rut ? ` RUT ${c.rut}` : ""}`,
    `Dirección: ${addr.join(", ")}`,
    `Envío: ${order.shipment.serviceName || carrierLabel(order)}`,
    `Pago: ${pay.title}${pay.detail ? ` · ${pay.detail}` : ""}`,
    ...(order.giftMessage ? [`Regalo: "${order.giftMessage}"`] : []),
    "",
    `Abrir en el admin: ${adminUrl}`,
    txt.footer({ admin: true }),
  ].join("\n");
  return { subject, html: layout({ title: subject, preheader: `${c.firstName} ${c.lastName} · ${order.lines.length} producto(s) · ${pay.title}`, body, footer: "admin", logo: false }), text };
}

export function adminLowStock({ items, threshold }: AdminLowStockData): RenderedMail {
  const out = items.filter((i) => i.stock <= 0).length;
  const subject = `Stock bajo: ${items.length} ${items.length === 1 ? "joya" : "joyas"} por reponer${out ? ` (${out} agotada${out === 1 ? "" : "s"})` : ""}`;
  const table = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${th("Producto")}${th("Opción")}${th("Stock", "center")}</tr>${items
    .map((i) => `<tr>${td(`${esc(i.name)}<br><span style="color:${C.taupe};font-size:11px" class="t-taupe">${esc(i.slug)}</span>`)}${td(esc(i.option ?? "—"))}${td(`<strong style="color:${i.stock <= 0 ? "#a2533f" : C.ink}">${i.stock <= 0 ? "Agotada" : i.stock}</strong>`, "center")}</tr>`)
    .join("")}</table>`;
  const body = [
    eyebrow("Inventario", "left"),
    heading("Stock *bajo*", { align: "left", size: 26, pad: "0 44px 10px" }),
    paragraph(`${items.length} ${items.length === 1 ? "producto está" : "productos están"} en o bajo el umbral${threshold != null ? ` de ${threshold} unidades` : ""}.`, { muted: true, size: 13, pad: "0 44px 14px" }),
    row(table, { pad: "0 44px 20px" }),
    callout(`<p style="margin:0;font-family:${SANS};font-size:12px;line-height:19px;color:${C.taupe}" class="t-taupe">Repón el stock desde el inventario para evitar ventas de productos agotados.</p>`, { align: "left", pad: "0 44px 18px" }),
    button("Ir al inventario", `${siteBase()}/admin/inventario`, "primary", "0 44px 22px"),
  ].join("");
  const text = [
    subject.toUpperCase(),
    "",
    ...items.map((i) => `· ${i.name}${i.option ? ` (${i.option})` : ""} [${i.slug}] — ${i.stock <= 0 ? "AGOTADA" : `${i.stock} u.`}`),
    "",
    `Inventario: ${siteBase()}/admin/inventario`,
    txt.footer({ admin: true }),
  ].join("\n");
  void site;
  void kv;
  return { subject, html: layout({ title: subject, preheader: items.slice(0, 3).map((i) => i.name).join(", "), body, footer: "admin", logo: false }), text };
}

const absUrl = (href: string) => (/^https?:\/\//i.test(href) ? href : `${siteBase()}${href.startsWith("/") ? "" : "/"}${href}`);

/** Aviso interno de envíos: etiqueta lista, incidencias del transportista, cierre del retiro. */
export function adminShippingNotice(d: AdminShippingNoticeData): RenderedMail {
  const details = d.details ?? [];
  const actions = (d.actions ?? []).map((a) => ({ ...a, href: absUrl(a.href) }));
  const body = [
    eyebrow(d.eyebrow ?? "Envíos", "left"),
    heading(d.headline, { align: "left", size: 24, pad: "0 44px 10px" }),
    d.message ? paragraph(d.message, { muted: true, size: 13, pad: "0 44px 14px" }) : "",
    details.length ? row(kvTable(details.map((x) => kv(x.label, x.value)).join("")), { pad: "0 44px 18px" }) : "",
    ...actions.map((a, i) => button(a.label, a.href, a.variant ?? (i === 0 ? "primary" : "outline"), "0 44px 14px")),
    row("", { pad: "0 0 8px" }),
  ].join("");
  const text = [
    d.subject.toUpperCase(),
    "",
    ...(d.message ? [d.message, ""] : []),
    ...details.map((x) => `${x.label}: ${x.value}`),
    "",
    ...actions.map((a) => `${a.label}: ${a.href}`),
    txt.footer({ admin: true }),
  ].join("\n");
  return { subject: d.subject, html: layout({ title: d.subject, preheader: d.message ?? d.headline.replace(/\*/g, ""), body, footer: "admin", logo: false }), text };
}
