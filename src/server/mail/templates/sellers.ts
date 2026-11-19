/**
 * Correos del programa de vendedoras. Pensados para personas que leen desde el celular y no están muy
 * acostumbradas a la tecnología: letra grande, frases cortas, una sola acción por correo.
 */
import { formatPrice } from "@/lib/format";
import { site } from "@/lib/site";
import { C, SANS, SERIF, button, callout, divider, esc, eyebrow, heading, layout, paragraph, row, txt } from "../engine";
import type { RenderedMail } from "../types";
import { dateCL, greet } from "./parts";

export type SellerOtpData = { code: string; name?: string; minutes?: number };
export type SellerWelcomeData = { name?: string; slug: string; link?: string; /** Comisión vigente en %, por defecto 5. */ ratePercent?: number };
export type SellerWithdrawalPaidData = {
  name?: string;
  amount: number;
  bank?: string;
  accountLast4?: string;
  transferRef?: string;
  paidAt?: string;
};

const BIG = 17;
const personalLink = (slug: string, link?: string) => link ?? `https://carosaez.cl/r/${slug}`;
const whatsapp = `https://wa.me/${site.whatsapp}`;

/* ——— Código de 4 números ——— */

export function sellerOtp(data: SellerOtpData): RenderedMail {
  const minutes = data.minutes ?? 10;
  const code = String(data.code).replace(/\s/g, "");
  const subject = `${code} es tu código de Vendedoras ${site.shortName}`;
  const body = [
    eyebrow("Vendedoras Caro Sáez"),
    heading("Tu código para *entrar*"),
    paragraph(`${greet(data.name)} escribe estos ${code.length} números en la página para entrar. Te sirve por ${minutes} minutos.`, { align: "center", size: BIG, pad: "0 44px 22px" }),
    callout(
      `<p class="code t-ink" style="margin:0;font-family:${SANS};font-size:56px;line-height:64px;letter-spacing:0.3em;padding-left:0.3em;color:${C.ink};font-weight:500">${esc(code)}</p>`,
    ),
    paragraph(`Si no pediste este código, no hagas nada: sin él nadie puede entrar a tu cuenta. No se lo des a nadie: ${site.shortName} nunca te lo pedirá por WhatsApp ni por teléfono.`, {
      align: "center",
      muted: true,
      size: 14,
      pad: "0 44px 24px",
    }),
  ].join("");
  const text = [
    `${greet(data.name)} escribe estos ${code.length} números en la página para entrar a Vendedoras ${site.shortName}:`,
    "",
    `    ${code}`,
    "",
    `Te sirve por ${minutes} minutos.`,
    "",
    `Si no pediste este código, no hagas nada. No se lo des a nadie: ${site.shortName} nunca te lo pedirá por WhatsApp ni por teléfono.`,
    txt.footer(),
  ].join("\n");
  return {
    subject,
    html: layout({ title: subject, preheader: `Tu código es ${code}. Te sirve por ${minutes} minutos.`, body, footer: "compact", reason: "Te enviamos este código porque alguien pidió entrar con tu correo." }),
    text,
  };
}

/* ——— Bienvenida ——— */

const step = (n: number, title: string, text: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>` +
  `<td width="44" valign="top" style="padding:0 14px 0 0"><div style="width:36px;height:36px;line-height:36px;border:1px solid ${C.gold};border-radius:18px;text-align:center;font-family:${SERIF};font-size:18px;color:${C.bronze}" class="t-bronze">${n}</div></td>` +
  `<td valign="top"><p style="margin:0 0 4px;font-family:${SERIF};font-size:19px;line-height:26px;color:${C.ink}" class="t-ink">${esc(title)}</p>` +
  `<p style="margin:0;font-family:${SANS};font-size:16px;line-height:25px;color:${C.taupe}" class="t-taupe">${esc(text)}</p></td></tr></table>`;

export function sellerWelcome(data: SellerWelcomeData): RenderedMail {
  const name = data.name?.trim();
  const url = personalLink(data.slug, data.link);
  const pct = data.ratePercent ?? 5;
  const subject = "Ya eres parte de Vendedoras Caro Sáez";
  const steps = [
    step(1, "Comparte tu enlace", "Envíalo por WhatsApp a tus amigas, familia y conocidas. Es solo tuyo."),
    step(2, "Ellas compran", "Cada vez que alguien compra con tu enlace, la venta queda a tu nombre."),
    step(3, `Tú ganas el ${pct} %`, "Cuando la clienta recibe su joya, tu comisión pasa a tu monedero y la puedes retirar."),
  ];
  const body = [
    eyebrow("Bienvenida"),
    heading(name ? `Qué alegría tenerte, *${name}*` : "Qué alegría *tenerte*"),
    paragraph("Tu cuenta ya está lista. Este es tu enlace personal para compartir:", { align: "center", size: BIG, pad: "0 44px 18px" }),
    callout(
      `<p style="margin:0;font-family:${SANS};font-size:18px;line-height:28px;font-weight:500;word-break:break-all"><a href="${esc(url)}" target="_blank" style="color:${C.ink};text-decoration:none" class="t-ink">${esc(url)}</a></p>`,
      { dashed: false },
    ),
    divider("4px 44px 22px"),
    ...steps.map((s, i) => row(s, { pad: `0 44px ${i === steps.length - 1 ? 8 : 20}px` })),
    button("Entrar a mi cuenta", "/vendedoras/ingresar", "primary", "22px 44px 12px"),
    paragraph(`¿Dudas? Escríbenos por WhatsApp y te ayudamos.`, { align: "center", muted: true, size: 14, pad: "6px 44px 24px" }),
  ].join("");
  const text = [
    name ? `Qué alegría tenerte, ${name}.` : "Qué alegría tenerte.",
    "",
    "Tu cuenta de Vendedoras Caro Sáez ya está lista. Este es tu enlace personal para compartir:",
    "",
    `    ${url}`,
    "",
    "1. Comparte tu enlace por WhatsApp con tus amigas, familia y conocidas.",
    "2. Cada vez que alguien compra con tu enlace, la venta queda a tu nombre.",
    `3. Cuando la clienta recibe su joya, tu comisión del ${pct} % pasa a tu monedero y la puedes retirar.`,
    "",
    `Entrar a mi cuenta: ${site.url}/vendedoras/ingresar`,
    `¿Dudas? Escríbenos por WhatsApp: ${whatsapp}`,
    txt.footer({ reason: "Te escribimos porque te registraste en Vendedoras Caro Sáez." }),
  ].join("\n");
  return {
    subject,
    html: layout({ title: subject, preheader: "Este es tu enlace personal para compartir y empezar a ganar.", body, footer: "compact", reason: "Te escribimos porque te registraste en Vendedoras Caro Sáez." }),
    text,
  };
}

/* ——— Retiro pagado ——— */

export function sellerWithdrawalPaid(data: SellerWithdrawalPaidData): RenderedMail {
  const amount = formatPrice(data.amount);
  const name = data.name?.trim();
  const subject = `Te depositamos ${amount}`;
  const destination = data.bank ? `${data.bank}${data.accountLast4 ? `, cuenta terminada en ${data.accountLast4}` : ""}` : "";
  const when = dateCL(data.paidAt);
  const detail = (label: string, value: string) =>
    `<tr><td style="padding:6px 0;font-family:${SANS};font-size:15px;line-height:22px;color:${C.taupe}" class="t-taupe">${esc(label)}</td><td align="right" style="padding:6px 0;font-family:${SANS};font-size:15px;line-height:22px;color:${C.ink}" class="t-ink">${esc(value)}</td></tr>`;
  const rows = [
    destination ? detail("Cuenta", destination) : "",
    data.transferRef ? detail("Referencia", data.transferRef) : "",
    when ? detail("Fecha", when) : "",
  ].join("");
  const body = [
    eyebrow("Retiro pagado"),
    heading("Tu retiro *fue pagado*"),
    paragraph(`${greet(name)} ya hicimos la transferencia a tu cuenta.`, { align: "center", size: BIG, pad: "0 44px 18px" }),
    callout(`<p style="margin:0;font-family:${SERIF};font-size:42px;line-height:50px;color:${C.ink}" class="t-ink">${esc(amount)}</p>`),
    ...(rows ? [row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>`, { pad: "0 44px 18px" })] : []),
    paragraph("Según tu banco, puede demorar unas horas en verse en tu cuenta.", { align: "center", muted: true, size: 14, pad: "0 44px 18px" }),
    button("Ver mi monedero", "/vendedoras/monedero", "primary", "6px 44px 28px"),
  ].join("");
  const text = [
    `${greet(name)} tu retiro fue pagado.`,
    "",
    `Monto: ${amount}`,
    destination ? `Cuenta: ${destination}` : false,
    data.transferRef ? `Referencia: ${data.transferRef}` : false,
    when ? `Fecha: ${when}` : false,
    "",
    "Según tu banco, puede demorar unas horas en verse en tu cuenta.",
    "",
    `Ver mi monedero: ${site.url}/vendedoras/monedero`,
    txt.footer({ reason: "Te escribimos porque pediste un retiro en Vendedoras Caro Sáez." }),
  ]
    .filter((line): line is string => line !== false)
    .join("\n");
  return {
    subject,
    html: layout({ title: subject, preheader: `Depositamos ${amount} en tu cuenta.`, body, footer: "compact", reason: "Te escribimos porque pediste un retiro en Vendedoras Caro Sáez." }),
    text,
  };
}
