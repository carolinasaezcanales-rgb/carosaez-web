import { formatPrice } from "@/lib/format";
import { site } from "@/lib/site";
import {
  C, SANS, SERIF, absolute, accent, button, callout, divider, esc, eyebrow, heading, layout, link, multiline, paragraph, photo, row, stripAccent, txt,
} from "../engine";
import { unsubscribePageUrl } from "../tokens";
import { greet, linesBlock } from "./parts";
import type { OrderLine } from "@/server/types";
import type { CampaignBlock, CampaignContent, CartRecoveryData, NewsletterWelcomeData, ProductBlockItem, RenderContext, RenderedMail } from "../types";

export function newsletterWelcome(data: NewsletterWelcomeData, ctx: RenderContext = {}): RenderedMail {
  const code = data.code ?? "BIENVENIDA10";
  const percent = data.percent ?? 10;
  const email = data.email ?? ctx.to;
  const unsub = email ? unsubscribePageUrl(email) : undefined;
  const subject = `Tu ${percent}% de bienvenida te está esperando`;
  const body = [
    eyebrow("Bienvenida a la comunidad"),
    heading("Qué alegría tenerte *aquí*"),
    paragraph(`Ya eres parte de ${site.name}. Te escribiremos pocas veces, y solo para contarte lo nuevo: lanzamientos, colecciones y pequeñas ideas para regalar.`, { align: "center", pad: "0 52px 22px" }),
    callout(
      `<p style="margin:0 0 10px;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.26em;text-transform:uppercase;font-weight:500;color:${C.goldDeep}" class="t-gold">Tu código de bienvenida</p><p style="margin:0;font-family:${SANS};font-size:26px;line-height:40px;letter-spacing:0.2em;padding-left:0.2em;font-weight:500;color:${C.ink}" class="t-ink code">${esc(code)}</p><p style="margin:10px 0 0;font-family:${SANS};font-size:13px;line-height:20px;color:${C.taupe}" class="t-taupe">${percent}% de descuento en tu primera compra</p>`,
      { dashed: true },
    ),
    button("Elegir mis joyas", "/joyas", "primary", "6px 44px 24px"),
    paragraph("Ingresa el código al pagar. Es válido para todas las joyas de la tienda.", { align: "center", muted: true, size: 12, pad: "0 52px 22px" }),
    divider("0 44px 18px"),
    paragraph(`“${site.message}”`, { align: "center", muted: true, size: 13, pad: "0 56px 24px" }),
  ].join("");
  const text = [
    `Qué alegría tenerte aquí. Ya eres parte de ${site.name}.`,
    "",
    `Tu código de bienvenida: ${code}`,
    `${percent}% de descuento en tu primera compra. Ingrésalo al pagar.`,
    "",
    `Elegir mis joyas: ${site.url}/joyas`,
    txt.footer({ unsubscribeUrl: unsub, reason: "Te escribimos porque te suscribiste en carosaez.cl." }),
  ].join("\n");
  return {
    subject,
    html: layout({ title: subject, preheader: `Usa ${code} en tu primera compra.`, body, footer: "full", unsubscribeUrl: unsub, reason: "Te escribimos porque te suscribiste en carosaez.cl." }),
    text,
  };
}

/* ——— Bolsa abandonada ——— */

const CART_SHOWN = 3;

export function cartRecovery(data: CartRecoveryData, ctx: RenderContext = {}): RenderedMail {
  const email = data.email ?? ctx.to;
  const unsub = email ? unsubscribePageUrl(email) : undefined;
  const reason = "Te escribimos porque aceptaste recibir novedades de Caro Sáez en carosaez.cl.";
  const subject = data.reminder === 2 ? "Tu bolsa te sigue esperando" : "Dejaste algo en tu bolsa";
  const items = data.items ?? [];
  const shown: OrderLine[] = items.slice(0, CART_SHOWN).map((i) => ({
    slug: i.slug,
    name: i.name,
    option: i.option,
    unitPrice: i.unitPrice,
    quantity: i.quantity,
    lineTotal: i.unitPrice * i.quantity,
    image: i.image,
  }));
  const extra = Math.max(0, items.length - shown.length);
  const code = data.code;
  const percent = data.percent ?? 10;
  const name = data.name?.trim();
  const intro = name
    ? `${greet(name)} guardamos tu bolsa tal como la dejaste, por si quieres volver a mirarla con calma.`
    : "Guardamos tu bolsa tal como la dejaste, por si quieres volver a mirarla con calma.";
  const body = [
    eyebrow("Tu bolsa"),
    heading("Dejaste algo en tu *bolsa*"),
    paragraph(intro, { align: "center", pad: "0 52px 20px" }),
    linesBlock(shown, { pad: "0 44px 4px" }),
    extra > 0 ? paragraph(`y ${extra} joya${extra === 1 ? "" : "s"} más en tu bolsa`, { align: "center", muted: true, size: 12, pad: "6px 52px 8px" }) : "",
    button("Volver a mi bolsa", "/carrito", "primary", "18px 44px 22px"),
    paragraph("Tus joyas llegan en su caja de regalo.", { align: "center", muted: true, size: 13, pad: "0 52px 20px" }),
    code
      ? callout(
          `<p style="margin:0 0 8px;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.26em;text-transform:uppercase;font-weight:500;color:${C.goldDeep}" class="t-gold">Para tu primera compra</p><p style="margin:0;font-family:${SANS};font-size:22px;line-height:34px;letter-spacing:0.2em;padding-left:0.2em;font-weight:500;color:${C.ink}" class="t-ink code">${esc(code)}</p><p style="margin:8px 0 0;font-family:${SANS};font-size:13px;line-height:20px;color:${C.taupe}" class="t-taupe">${percent}% de descuento. Ingrésalo al pagar.</p>`,
          { dashed: true, pad: "0 44px 22px" },
        )
      : "",
    divider("0 44px 18px"),
    paragraph(`“${site.message}”`, { align: "center", muted: true, size: 13, pad: "0 56px 24px" }),
  ].join("");
  const text = [
    "Dejaste algo en tu bolsa",
    "",
    intro,
    "",
    ...shown.map((l) => `· ${l.name}${l.option ? ` (${l.option})` : ""} x${l.quantity} — ${formatPrice(l.lineTotal)}`),
    ...(extra > 0 ? [`y ${extra} joya${extra === 1 ? "" : "s"} más`] : []),
    "",
    `Volver a mi bolsa: ${site.url}/carrito`,
    "Tus joyas llegan en su caja de regalo.",
    ...(code ? ["", `Para tu primera compra: ${code} (${percent}% de descuento). Ingrésalo al pagar.`] : []),
    txt.footer({ unsubscribeUrl: unsub, reason }),
  ].join("\n");
  return {
    subject,
    html: layout({ title: subject, preheader: "Tus joyas siguen en tu bolsa, esperándote.", body, footer: "full", unsubscribeUrl: unsub, reason }),
    text,
  };
}

/* ——— Campaña flexible ——— */

function productCell(p: ProductBlockItem): string {
  const img = p.image
    ? `<img src="${esc(absolute(p.image))}" width="248" alt="${esc(p.name)}" style="display:block;width:100%;height:auto;border:0;border-radius:2px;background:${C.sand};font-family:${SANS};font-size:12px;color:${C.taupe}">`
    : `<div style="height:160px;background:${C.sand}"></div>`;
  const href = p.href ? esc(link(p.href)) : "";
  const wrap = (inner: string) => (href ? `<a href="${href}" target="_blank" style="text-decoration:none;color:${C.ink}">${inner}</a>` : inner);
  const price = `<span style="font-family:${SANS};font-size:13px;color:${C.ink}" class="t-ink">${formatPrice(p.price)}</span>${
    p.compareAtPrice && p.compareAtPrice > p.price ? `&nbsp;&nbsp;<span style="font-family:${SANS};font-size:12px;color:${C.taupe};text-decoration:line-through" class="t-taupe">${formatPrice(p.compareAtPrice)}</span>` : ""
  }`;
  return `${wrap(img)}<p style="margin:12px 0 2px;font-family:${SERIF};font-size:16px;line-height:22px;color:${C.ink}" class="t-ink">${wrap(esc(p.name))}</p>${
    p.subtitle ? `<p style="margin:0 0 4px;font-family:${SANS};font-size:12px;line-height:18px;color:${C.taupe}" class="t-taupe">${esc(p.subtitle)}</p>` : ""
  }<p style="margin:0">${price}</p>`;
}

function productsBlock(block: Extract<CampaignBlock, { type: "products" }>): string {
  const items = block.items.slice(0, 8);
  const rows: string[] = [];
  for (let i = 0; i < items.length; i += 2) {
    const a = items[i];
    const b = items[i + 1];
    rows.push(
      `<tr><td width="50%" valign="top" style="padding:0 9px 26px 0">${productCell(a)}</td><td width="50%" valign="top" style="padding:0 0 26px 9px">${b ? productCell(b) : ""}</td></tr>`,
    );
  }
  return [
    block.title ? heading(block.title, { size: 22, pad: "6px 44px 18px" }) : "",
    row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("")}</table>`, { pad: "0 44px 4px" }),
  ].join("");
}

function renderBlock(block: CampaignBlock): string {
  switch (block.type) {
    case "text": {
      const align = block.align ?? "left";
      const paras = block.body.split(/\n{2,}/).filter(Boolean);
      return [
        block.heading ? heading(block.heading, { size: 22, align, pad: "4px 44px 12px" }) : "",
        ...paras.map((t) => paragraph(t, { align, pad: "0 44px 14px" })),
      ].join("");
    }
    case "image":
      return photo(block.src, block.alt ?? "", { href: block.href, pad: "6px 0 24px" });
    case "button":
      return button(block.label, block.href, block.variant ?? "primary", "6px 44px 26px");
    case "products":
      return productsBlock(block);
    case "divider":
      return divider("4px 44px 22px");
  }
}

function blockText(block: CampaignBlock): string {
  switch (block.type) {
    case "text":
      return [block.heading ? stripAccent(block.heading).toUpperCase() : "", block.body].filter(Boolean).join("\n");
    case "image":
      return block.alt ? `[${block.alt}]${block.href ? ` ${link(block.href)}` : ""}` : "";
    case "button":
      return `${block.label}: ${link(block.href)}`;
    case "products":
      return [block.title ?? "", ...block.items.map((p) => `· ${p.name} — ${formatPrice(p.price)}${p.href ? ` ${link(p.href)}` : ""}`)].filter(Boolean).join("\n");
    case "divider":
      return "· · ·";
  }
}

export function newsletterCampaign(data: CampaignContent, ctx: RenderContext = {}): RenderedMail {
  const unsub = ctx.to ? unsubscribePageUrl(ctx.to) : `${site.url}/baja`;
  const subject = data.subject?.trim() || `Novedades de ${site.name}`;
  const body = [
    data.eyebrow ? eyebrow(data.eyebrow) : "",
    data.headline ? heading(data.headline, { size: 32, pad: "0 44px 20px" }) : "",
    ...(data.blocks ?? []).map(renderBlock),
    divider("4px 44px 14px"),
    paragraph(`“${site.message}”`, { align: "center", muted: true, size: 13, pad: "0 56px 22px" }),
  ].join("");
  const text = [
    data.headline ? stripAccent(data.headline) : subject,
    "",
    ...(data.blocks ?? []).map(blockText).filter(Boolean).flatMap((t) => [t, ""]),
    txt.footer({ unsubscribeUrl: unsub, reason: "Recibes este correo porque te suscribiste en carosaez.cl." }),
  ].join("\n");
  return {
    subject,
    html: layout({
      title: subject,
      preheader: data.preheader ?? "",
      body,
      footer: "full",
      unsubscribeUrl: unsub,
      reason: "Recibes este correo porque te suscribiste en carosaez.cl.",
    }),
    text,
  };
}

void accent;
void multiline;
