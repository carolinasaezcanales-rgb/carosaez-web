import { commerce, site } from "@/lib/site";
import { C, SANS, SERIF, button, callout, divider, esc, eyebrow, heading, layout, paragraph, row, txt } from "../engine";
import type { OtpData, RenderedMail, WelcomeData } from "../types";
import { greet } from "./parts";

/** Código para entrar al panel de administración (8 dígitos). Solo se envía a los correos autorizados. */
export function adminOtp(data: OtpData): RenderedMail {
  const minutes = data.minutes ?? 10;
  const code = String(data.code).replace(/\s/g, "");
  const shown = code.length === 8 ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
  const subject = `${code} es tu código para el panel de ${site.shortName}`;
  const body = [
    eyebrow("Administración"),
    heading("Entra al *panel*"),
    paragraph(`Usa este código para ingresar a la administración de ${site.name}. Vence en ${minutes} minutos y sirve una sola vez.`, { align: "center", pad: "0 56px 22px" }),
    callout(
      `<p class="code t-ink" style="margin:0;font-family:${SANS};font-size:34px;line-height:48px;letter-spacing:0.24em;padding-left:0.24em;color:${C.ink};font-weight:500">${esc(shown)}</p>`,
    ),
    paragraph(
      "¿No fuiste tú? No hagas nada: sin este código nadie puede entrar. No lo reenvíes ni lo dictes a nadie; si te llegan códigos que no pediste, avisa a quien administra la tienda.",
      { align: "center", muted: true, size: 12, pad: "0 56px 24px" },
    ),
  ].join("");
  const text = [
    `Usa este código para ingresar a la administración de ${site.name}:`,
    "",
    `    ${shown}`,
    "",
    `Vence en ${minutes} minutos y sirve una sola vez.`,
    "",
    "¿No fuiste tú? No hagas nada: sin este código nadie puede entrar. No lo reenvíes ni lo dictes a nadie.",
    txt.footer(),
  ].join("\n");
  return {
    subject,
    html: layout({ title: subject, preheader: `Tu código es ${shown}. Vence en ${minutes} minutos.`, body, footer: "compact", reason: "Te enviamos este código porque alguien pidió entrar al panel con tu correo." }),
    text,
  };
}

export function otp(data: OtpData): RenderedMail {
  const minutes = data.minutes ?? 10;
  const code = String(data.code).replace(/\s/g, "");
  const subject = `${code} es tu código de ${site.shortName}`;
  const body = [
    eyebrow("Tu código de acceso"),
    heading("Entra a tu *cuenta*"),
    paragraph(`${greet(data.name)} usa este código para ingresar a ${site.name}. Vence en ${minutes} minutos.`, { align: "center", pad: "0 56px 22px" }),
    callout(
      `<p class="code t-ink" style="margin:0;font-family:${SANS};font-size:38px;line-height:48px;letter-spacing:0.32em;padding-left:0.32em;color:${C.ink};font-weight:500">${esc(code)}</p>`,
    ),
    paragraph(
      `¿No fuiste tú? Ignora este correo: sin el código nadie puede entrar a tu cuenta. Por tu seguridad, no lo compartas: ${site.shortName} nunca te lo pedirá por WhatsApp, teléfono ni redes sociales.`,
      { align: "center", muted: true, size: 12, pad: "0 56px 24px" },
    ),
  ].join("");
  const text = [
    `${greet(data.name)} usa este código para ingresar a ${site.name}:`,
    "",
    `    ${code}`,
    "",
    `Vence en ${minutes} minutos.`,
    "",
    `¿No fuiste tú? Ignora este correo: sin el código nadie puede entrar a tu cuenta. No lo compartas: ${site.shortName} nunca te lo pedirá por WhatsApp, teléfono ni redes sociales.`,
    txt.footer(),
  ].join("\n");
  return {
    subject,
    html: layout({ title: subject, preheader: `Tu código es ${code}. Vence en ${minutes} minutos.`, body, footer: "compact", reason: "Te enviamos este código porque alguien pidió ingresar con tu correo." }),
    text,
  };
}

const pillar = (title: string, text: string) =>
  `<p style="margin:0 0 6px;font-family:${SERIF};font-size:16px;line-height:22px;color:${C.ink}" class="t-ink">${esc(title)}</p><p style="margin:0;font-family:${SANS};font-size:12px;line-height:19px;color:${C.taupe}" class="t-taupe">${esc(text)}</p>`;

export function welcome(data: WelcomeData): RenderedMail {
  const name = data.name?.trim();
  const subject = `Te damos la bienvenida a ${site.name}`;
  const pillars = [
    pillar("Acero hipoalergénico", "Acero quirúrgico 316L de grado médico, con baño de oro 18k."),
    pillar("Para regalar", "Presentación de regalo en cada pedido, con tarjeta si quieres."),
    pillar("Todo Chile", `Envíos a todo el país y cambios en ${commerce.returnDays} días (aros, solo por falla).`),
  ];
  const cols = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${pillars
    .map((p, i) => `<td class="col" width="33%" valign="top" style="padding:0 ${i < 2 ? 14 : 0}px 16px 0">${p}</td>`)
    .join("")}</tr></table>`;
  const body = [
    eyebrow("Bienvenida"),
    heading(name ? `Te damos la bienvenida, *${name}*` : "Te damos la *bienvenida*"),
    paragraph("Tu cuenta ya está lista. Desde ahora puedes seguir tus pedidos, guardar tus favoritas y comprar más rápido, siempre con tu correo y un código, sin contraseñas.", { align: "center", pad: "0 52px 20px" }),
    divider("6px 44px 22px"),
    row(cols, { pad: "0 44px 8px" }),
    button("Descubrir las joyas", "/joyas", "primary", "14px 44px 26px"),
    paragraph(`“${site.message}”`, { align: "center", muted: true, size: 13, pad: "0 56px 26px" }),
  ].join("");
  const text = [
    name ? `Te damos la bienvenida, ${name}.` : "Te damos la bienvenida.",
    "",
    "Tu cuenta en Caro Sáez Joyas ya está lista. Desde ahora puedes seguir tus pedidos, guardar tus favoritas y comprar más rápido, siempre con tu correo y un código, sin contraseñas.",
    "",
    "· Acero hipoalergénico: acero quirúrgico 316L de grado médico, con baño de oro 18k.",
    "· Para regalar: presentación de regalo en cada pedido.",
    `· Envíos a todo Chile y cambios en ${commerce.returnDays} días (aros, solo por falla).`,
    "",
    `Descubre las joyas: ${site.url}/joyas`,
    "",
    `"${site.message}"`,
    txt.footer({ reason: "Te escribimos porque creaste una cuenta en carosaez.cl." }),
  ].join("\n");
  return {
    subject,
    html: layout({ title: subject, preheader: "Tu cuenta está lista: sigue tus pedidos y guarda tus favoritas.", body, footer: "full", reason: "Te escribimos porque creaste una cuenta en carosaez.cl." }),
    text,
  };
}
