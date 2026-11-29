import { formatPrice } from "@/lib/format";
import { mercadoPagoDetail } from "@/lib/payment-labels";
import { serverEnv } from "@/server/env";
import type { Order, OrderLine } from "@/server/types";
import { C, SANS, SERIF, absolute, esc, kv, kvTable, link, multiline, row, siteBase } from "../engine";
import { shippingAmountLabel } from "@/lib/shipping-collect";

const dateFmt = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "America/Santiago",
});
export const dateCL = (iso?: string) => (iso && !Number.isNaN(Date.parse(iso)) ? dateFmt.format(Date.parse(iso)) : "");

export const firstName = (order: Order) => order.customer.firstName?.trim() || "";
export const greet = (name?: string) => (name?.trim() ? `Hola ${name.trim()},` : "Hola,");

export const orderUrl = (order: Order, override?: string) => override ?? `${siteBase()}/cuenta/pedidos/${order.orderNumber}`;

/** Resuelve la clave de imagen de una línea (URL, ruta pública o clave media:/static:). */
export function lineImage(src?: string): string | null {
  if (!src) return null;
  if (src.startsWith("media:")) {
    const base = serverEnv.media.baseUrl.replace(/\/$/, "");
    return base ? absolute(`${base}/${src.slice(6)}`) : null;
  }
  if (src.startsWith("static:")) return null;
  return absolute(src);
}

export function carrierLabel(order: Order): string {
  const map = { chilexpress: "Chilexpress", bluex: "Blue Express", retiro: "Retiro coordinado", propio: "Reparto propio", por_pagar: "Por pagar (pago en destino)" } as const;
  return map[order.shipment.carrier] ?? order.shipment.serviceName;
}

export function trackingLink(order: Order, override?: string): string {
  const s = order.shipment;
  if (s.trackingUrl) return s.trackingUrl;
  if (s.carrier === "bluex" && s.trackingNumber) return `https://www.bluex.cl/seguimiento/?n_seguimiento=${encodeURIComponent(s.trackingNumber)}`;
  if (s.carrier === "chilexpress") return "https://www.chilexpress.cl/Seguimiento";
  return orderUrl(order, override);
}

export function paymentInfo(order: Order): { title: string; detail?: string } {
  const p = order.payment;
  if (p.provider === "transferencia") {
    return { title: "Transferencia bancaria", detail: order.status === "pending_payment" ? "Pendiente de confirmación" : "Pago confirmado" };
  }
  if (p.provider === "mercadopago") return { title: "Mercado Pago", detail: mercadoPagoDetail(p) };
  const code = p.paymentTypeCode ?? "";
  const n = p.installments ?? 0;
  const card = p.cardLast4 ? ` •••• ${p.cardLast4}` : "";
  let kind = "Tarjeta";
  let cuotas = "";
  if (code === "VD") kind = "Tarjeta de débito";
  else if (code === "VP") kind = "Tarjeta prepago";
  else if (code) kind = "Tarjeta de crédito";
  if (["SI", "S2", "NC"].includes(code) && n > 1) cuotas = `${n} cuotas sin interés`;
  else if (code === "VC" && n > 1) cuotas = `${n} cuotas`;
  else if (code && code !== "VD" && code !== "VP") cuotas = "Pago en 1 cuota";
  return { title: "Webpay Plus", detail: `${kind}${card}${cuotas ? ` · ${cuotas}` : ""}` };
}

export function addressLines(order: Order): string[] {
  const a = order.address;
  return [
    `${a.address}${a.apartment ? `, ${a.apartment}` : ""}`,
    `${a.comuna}, ${a.region}`,
    ...(a.notes ? [`Indicaciones: ${a.notes}`] : []),
  ];
}

export function shippingInfo(order: Order, etaText?: string): { title: string; detail?: string } {
  const s = order.shipment;
  if (s.carrier === "retiro") return { title: s.serviceName || "Retiro coordinado", detail: "Te escribiremos para coordinar el retiro." };
  return { title: s.serviceName || carrierLabel(order), detail: etaText };
}

/* ——— HTML ——— */

function thumb(line: OrderLine, size: number): string {
  const src = lineImage(line.image);
  if (src) {
    return `<img src="${esc(src)}" width="${size}" height="${size}" alt="${esc(line.name)}" style="display:block;width:${size}px;height:${size}px;object-fit:cover;border:0;border-radius:2px;background:${C.sand};font-family:${SANS};font-size:10px;color:${C.taupe}">`;
  }
  return `<table role="presentation" width="${size}" height="${size}" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" valign="middle" bgcolor="${C.sand}" class="bg-sand" style="width:${size}px;height:${size}px;background:${C.sand};border-radius:2px"><img src="${absolute("/mail/star.png")}" width="14" height="14" alt="" style="display:block;border:0"></td></tr></table>`;
}

/** Filas de productos con miniatura, opción, cantidad y precio. */
export function linesBlock(lines: OrderLine[], opts: { size?: number; prices?: boolean; pad?: string } = {}): string {
  const { size = 72, prices = true, pad = "0 44px 6px" } = opts;
  const rows = lines
    .map((l, i) => {
      const meta = [l.option, `Cant. ${l.quantity}`].filter(Boolean).join(" · ");
      return `<tr>
<td width="${size + 16}" valign="top" style="padding:14px 16px 14px 0;${i > 0 ? `border-top:1px solid ${C.line}` : ""}" class="${i > 0 ? "bd-line" : ""}">${thumb(l, size)}</td>
<td valign="top" style="padding:14px 0;${i > 0 ? `border-top:1px solid ${C.line}` : ""}" class="${i > 0 ? "bd-line" : ""}"><p style="margin:2px 0 4px;font-family:${SERIF};font-size:16px;line-height:22px;color:${C.ink}" class="t-ink">${esc(l.name)}</p><p style="margin:0;font-family:${SANS};font-size:12px;line-height:18px;color:${C.taupe}" class="t-taupe">${esc(meta)}</p></td>
${prices ? `<td align="right" valign="top" style="padding:16px 0 14px 12px;white-space:nowrap;${i > 0 ? `border-top:1px solid ${C.line}` : ""}" class="${i > 0 ? "bd-line" : ""}"><p style="margin:0;font-family:${SANS};font-size:13px;line-height:20px;color:${C.ink}" class="t-ink">${formatPrice(l.lineTotal)}</p></td>` : ""}
</tr>`;
    })
    .join("");
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>`, { pad });
}

export function totalsBlock(order: Order, pad = "6px 44px 24px"): string {
  const rows = [
    kv("Subtotal", formatPrice(order.subtotal)),
    order.discount && order.discount.amount > 0
      ? kv(`Descuento ${order.discount.code}`, `−${formatPrice(order.discount.amount)}`, { color: C.goldDeep })
      : "",
    kv("Envío", shippingAmountLabel(order.shipment, order.shippingPrice, formatPrice)),
    `<tr><td colspan="2" style="padding:6px 0 0;border-bottom:1px solid ${C.line}" class="bd-line">&nbsp;</td></tr>`,
    kv("Total", formatPrice(order.total), { strong: true }),
  ].join("");
  return row(kvTable(rows), { pad });
}

export const orderNumberBlock = (order: Order) =>
  `<p style="margin:0 0 6px;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.26em;text-transform:uppercase;font-weight:500;color:${C.taupe}" class="t-taupe">N.º de pedido</p><p style="margin:0;font-family:${SANS};font-size:24px;line-height:32px;letter-spacing:0.12em;font-weight:500;color:${C.ink}" class="t-ink">${esc(order.orderNumber)}</p><p style="margin:6px 0 0;font-family:${SANS};font-size:12px;line-height:18px;color:${C.taupe}" class="t-taupe">${esc(dateCL(order.createdAt))}</p>`;

export const giftBlock = (message: string) =>
  `<p style="margin:0 0 8px;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.22em;text-transform:uppercase;font-weight:500;color:${C.goldDeep}" class="t-gold">Mensaje de regalo</p><p style="margin:0;font-family:${SERIF};font-style:italic;font-size:16px;line-height:25px;color:${C.bronze}" class="t-bronze">&ldquo;${multiline(message)}&rdquo;</p>`;

export { link };
