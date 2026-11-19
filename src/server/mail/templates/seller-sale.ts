/**
 * Correos del motor de comisiones de Vendedoras: "¡Tuviste una venta!" (al pagarse el pedido) y
 * "Tu comisión ya está disponible" (cuando la clienta recibe su joya). Mismo estilo que `sellers.ts`:
 * letra grande, frases cortas, una sola acción por correo. Nunca incluyen datos personales de la clienta.
 */
import { formatPrice } from "@/lib/format";
import { site } from "@/lib/site";
import { C, SANS, SERIF, button, callout, esc, eyebrow, heading, layout, paragraph, row, txt } from "../engine";
import type { RenderedMail } from "../types";
import { greet } from "./parts";

export type SellerSaleData = {
  name?: string;
  /** Comisión ganada (CLP). */
  amount: number;
  /** Base de la venta sobre la que se calculó (sin envío). */
  base?: number;
  /** Comisión vigente en %, por defecto 5. */
  ratePercent?: number;
  /** Número de joyas del pedido. */
  items?: number;
};

export type SellerCommissionAvailableData = {
  name?: string;
  amount: number;
  /** Total que puede retirar hoy (opcional). */
  available?: number;
};

const BIG = 17;
const reason = "Te escribimos porque una venta se hizo con tu enlace de Vendedoras Caro Sáez.";

const detail = (label: string, value: string) =>
  `<tr><td style="padding:6px 0;font-family:${SANS};font-size:15px;line-height:22px;color:${C.taupe}" class="t-taupe">${esc(label)}</td><td align="right" style="padding:6px 0;font-family:${SANS};font-size:15px;line-height:22px;color:${C.ink}" class="t-ink">${esc(value)}</td></tr>`;

/* ——— Venta ——— */

export function sellerSale(data: SellerSaleData): RenderedMail {
  const amount = formatPrice(data.amount);
  const pct = data.ratePercent ?? 5;
  const name = data.name?.trim();
  const subject = `¡Tuviste una venta! Ganaste ${amount}`;
  const rows = [
    data.items ? detail("Joyas", String(data.items)) : "",
    data.base ? detail("Venta (sin envío)", formatPrice(data.base)) : "",
    detail("Tu comisión", `${pct} %`),
  ].join("");
  const body = [
    eyebrow("Nueva venta"),
    heading("¡Tuviste *una venta*!"),
    paragraph(`${greet(name)} alguien compró con tu enlace. Esto es lo que ganaste:`, { align: "center", size: BIG, pad: "0 44px 18px" }),
    callout(`<p style="margin:0;font-family:${SERIF};font-size:42px;line-height:50px;color:${C.ink}" class="t-ink">${esc(amount)}</p>`),
    row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>`, { pad: "0 44px 18px" }),
    paragraph("Tu comisión se abona a tu monedero cuando el pedido llegue a la clienta. Te avisaremos apenas esté lista para retirar.", {
      align: "center",
      size: BIG,
      pad: "0 44px 18px",
    }),
    button("Ver mi monedero", "/vendedoras/monedero", "primary", "6px 44px 28px"),
  ].join("");
  const text = [
    `${greet(name)} ¡tuviste una venta! Alguien compró con tu enlace.`,
    "",
    `Ganaste: ${amount}`,
    data.items ? `Joyas: ${data.items}` : false,
    data.base ? `Venta (sin envío): ${formatPrice(data.base)}` : false,
    `Tu comisión: ${pct} %`,
    "",
    "Tu comisión se abona a tu monedero cuando el pedido llegue a la clienta. Te avisaremos apenas esté lista para retirar.",
    "",
    `Ver mi monedero: ${site.url}/vendedoras/monedero`,
    txt.footer({ reason }),
  ]
    .filter((line): line is string => line !== false)
    .join("\n");
  return {
    subject,
    html: layout({ title: subject, preheader: `Ganaste ${amount}. Se abona cuando el pedido llegue a la clienta.`, body, footer: "compact", reason }),
    text,
  };
}

/* ——— Comisión disponible ——— */

export function sellerCommissionAvailable(data: SellerCommissionAvailableData): RenderedMail {
  const amount = formatPrice(data.amount);
  const name = data.name?.trim();
  const subject = "Tu comisión ya está disponible para retirar";
  const body = [
    eyebrow("Comisión disponible"),
    heading("Ya la puedes *retirar*"),
    paragraph(`${greet(name)} la clienta recibió su joya, así que tu comisión pasó a tu monedero.`, { align: "center", size: BIG, pad: "0 44px 18px" }),
    callout(`<p style="margin:0;font-family:${SERIF};font-size:42px;line-height:50px;color:${C.ink}" class="t-ink">${esc(amount)}</p>`),
    ...(data.available && data.available > data.amount
      ? [paragraph(`En total tienes ${esc(formatPrice(data.available))} disponibles.`, { align: "center", muted: true, size: 15, pad: "0 44px 18px" })]
      : []),
    button("Retirar mi dinero", "/vendedoras/monedero", "primary", "6px 44px 28px"),
  ].join("");
  const text = [
    `${greet(name)} la clienta recibió su joya, así que tu comisión de ${amount} ya está disponible para retirar.`,
    data.available && data.available > data.amount ? `En total tienes ${formatPrice(data.available)} disponibles.` : false,
    "",
    `Retirar mi dinero: ${site.url}/vendedoras/monedero`,
    txt.footer({ reason }),
  ]
    .filter((line): line is string => line !== false)
    .join("\n");
  return {
    subject,
    html: layout({ title: subject, preheader: `Tienes ${amount} disponibles para retirar.`, body, footer: "compact", reason }),
    text,
  };
}
