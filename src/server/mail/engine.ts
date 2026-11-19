/**
 * Motor mínimo de correos HTML: funciones que devuelven strings con tablas y estilos en línea.
 * Compatible con Gmail, Outlook y Apple Mail; 600 px; modo oscuro tolerante (clases + prefers-color-scheme).
 * Identidad: crema, bronce, dorado en filetes, Playfair Display / Montserrat con fallbacks seguros.
 */
import { site } from "@/lib/site";
import { serverEnv } from "@/server/env";

/* ——— Tokens (idénticos a globals.css) ——— */
export const C = {
  cream: "#faf7f2",
  ivory: "#fffdf9",
  sand: "#f3ebe1",
  beige: "#e8d9c9",
  blush: "#f2e4dc",
  gold: "#c9a964",
  goldLight: "#e4d2a6",
  goldDeep: "#a8873f",
  taupe: "#7a6e60",
  bronze: "#87674a",
  ink: "#3b322a",
  line: "#e5d9cb",
} as const;

export const SERIF = "'Playfair Display',Georgia,'Times New Roman',serif";
export const SANS = "'Montserrat','Helvetica Neue',Helvetica,Arial,sans-serif";

/** Base de los activos públicos (PNG del logo, fotos). En producción https://carosaez.cl; en local APP_URL. */
export const assetBase = () => (process.env.MAIL_ASSET_URL || serverEnv.appUrl).replace(/\/$/, "");
export const siteBase = () => serverEnv.appUrl.replace(/\/$/, "");

/** Convierte una ruta ("/mail/logo.png") o URL en absoluta para el correo. */
export function absolute(src: string): string {
  if (/^(https?:|cid:|data:)/i.test(src)) return src;
  return `${assetBase()}${src.startsWith("/") ? "" : "/"}${src}`;
}
export function link(href: string): string {
  if (/^(https?:|mailto:|tel:)/i.test(href)) return href;
  return `${siteBase()}${href.startsWith("/") ? "" : "/"}${href}`;
}

export const esc = (value: unknown): string =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** Texto con saltos de línea → HTML escapado con <br>. */
export const multiline = (value: string): string => esc(value).replace(/\r?\n/g, "<br>");

/** `*cursiva*` → <em> en bronce (como TextReveal del sitio). Escapa el resto. */
export function accent(value: string): string {
  return esc(value).replace(
    /\*([^*]+)\*/g,
    `<em style="font-style:italic;color:${C.bronze}" class="t-bronze">$1</em>`,
  );
}
export const stripAccent = (value: string) => value.replace(/\*/g, "");

/* ——— Piezas ——— */

type Align = "left" | "center" | "right";

export function spacer(height = 24): string {
  return `<tr><td height="${height}" style="height:${height}px;font-size:0;line-height:0;mso-line-height-rule:exactly">&nbsp;</td></tr>`;
}

/** Fila de contenido con el padding lateral estándar (44 px, 24 px en móvil). */
export function row(inner: string, opts: { align?: Align; pad?: string; cls?: string; style?: string } = {}): string {
  const { align = "left", pad = "0 44px", cls = "", style = "" } = opts;
  return `<tr><td align="${align}" class="px ${cls}" style="padding:${pad};${style}">${inner}</td></tr>`;
}

export function eyebrow(text: string, align: Align = "center"): string {
  return row(
    `<p style="margin:0;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.26em;text-transform:uppercase;font-weight:500;color:${C.goldDeep}" class="t-gold">${esc(text)}</p>`,
    { align, pad: "0 44px 14px" },
  );
}

export function heading(text: string, opts: { align?: Align; size?: number; pad?: string } = {}): string {
  const { align = "center", size = 30, pad = "0 44px 16px" } = opts;
  return row(
    `<h1 style="margin:0;font-family:${SERIF};font-weight:400;font-size:${size}px;line-height:${Math.round(size * 1.22)}px;letter-spacing:-0.01em;color:${C.ink}" class="t-ink h1">${accent(text)}</h1>`,
    { align, pad },
  );
}

export function paragraph(
  html: string,
  opts: { align?: Align; muted?: boolean; size?: number; pad?: string; raw?: boolean } = {},
): string {
  const { align = "left", muted = false, size = 14, pad = "0 44px 16px", raw = false } = opts;
  return row(
    `<p style="margin:0;font-family:${SANS};font-size:${size}px;line-height:${Math.round(size * 1.75)}px;color:${muted ? C.taupe : C.ink}" class="${muted ? "t-taupe" : "t-ink"}">${raw ? html : multiline(html)}</p>`,
    { align, pad },
  );
}

/** Línea fina — estrella — línea fina. */
export function divider(pad = "8px 44px 8px"): string {
  const star = `<img src="${absolute("/mail/star.png")}" width="10" height="10" alt="&#10022;" style="display:block;border:0;width:10px;height:10px;font-family:${SANS};font-size:10px;line-height:10px;color:${C.gold}">`;
  const side = `style="height:6px;line-height:6px;font-size:0;border-bottom:1px solid ${C.goldLight}" class="bd-gold"`;
  return row(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="46%" ${side}>&nbsp;</td><td width="8%" align="center" style="padding:0 6px;height:12px" valign="middle">${star}</td><td width="46%" ${side}>&nbsp;</td></tr></table>`,
    { pad },
  );
}

export function rule(pad = "0 44px"): string {
  return row(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="1" style="height:1px;line-height:1px;font-size:0;border-top:1px solid ${C.line}" class="bd-line">&nbsp;</td></tr></table>`,
    { pad },
  );
}

type ButtonVariant = "primary" | "gold" | "outline";

/** Botón "a prueba de balas": celda con fondo + enlace con padding (Outlook respeta el bgcolor). */
export function buttonHtml(label: string, href: string, variant: ButtonVariant = "primary"): string {
  const v = {
    primary: { bg: C.ink, fg: C.cream, border: C.ink, cls: "btn-primary" },
    gold: { bg: C.gold, fg: C.ink, border: C.gold, cls: "btn-gold" },
    outline: { bg: "transparent", fg: C.ink, border: C.ink, cls: "btn-outline" },
  }[variant];
  const bg = variant === "outline" ? "" : ` bgcolor="${v.bg}"`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto"><tr><td${bg} align="center" class="${v.cls}" style="background:${v.bg};border:1px solid ${v.border};border-radius:2px"><a href="${esc(link(href))}" target="_blank" class="${v.cls}-a" style="display:inline-block;padding:16px 36px;font-family:${SANS};font-size:11px;line-height:16px;font-weight:500;letter-spacing:0.22em;text-transform:uppercase;text-decoration:none;color:${v.fg};mso-padding-alt:0">${esc(label)}</a></td></tr></table>`;
}
export function button(label: string, href: string, variant: ButtonVariant = "primary", pad = "10px 44px 30px"): string {
  return row(buttonHtml(label, href, variant), { align: "center", pad });
}

/** Caja destacada (código, aviso): fondo arena, filete dorado fino. */
export function callout(inner: string, opts: { dashed?: boolean; pad?: string; align?: Align } = {}): string {
  const { dashed = false, pad = "4px 44px 24px", align = "center" } = opts;
  return row(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="${align}" bgcolor="${C.sand}" class="bg-sand bd-gold" style="background:${C.sand};border:1px ${dashed ? "dashed" : "solid"} ${C.gold};border-radius:2px;padding:26px 20px">${inner}</td></tr></table>`,
    { pad },
  );
}

/** Par etiqueta / valor en dos columnas. */
export function kv(label: string, value: string, opts: { bold?: boolean; strong?: boolean; color?: string; raw?: boolean } = {}): string {
  const { bold, strong, color, raw } = opts;
  const size = strong ? 17 : 13;
  return `<tr><td style="padding:6px 0;font-family:${SANS};font-size:${size}px;line-height:20px;color:${color ?? (strong ? C.ink : C.taupe)};${bold || strong ? "font-weight:500;" : ""}" class="${strong ? "t-ink" : "t-taupe"}">${esc(label)}</td><td align="right" style="padding:6px 0;font-family:${SANS};font-size:${size}px;line-height:20px;color:${color ?? C.ink};${bold || strong ? "font-weight:500;" : ""}" class="t-ink">${raw ? value : esc(value)}</td></tr>`;
}
export function kvTable(rows: string, opts: { topRule?: boolean } = {}): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${opts.topRule ? `border-top:1px solid ${C.line};` : ""}" class="${opts.topRule ? "bd-line" : ""}">${rows}</table>`;
}

/** Bloque "etiqueta pequeña + contenido" (dirección, envío, pago). */
export function infoCell(title: string, html: string): string {
  return `<p style="margin:0 0 6px;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.22em;text-transform:uppercase;font-weight:500;color:${C.goldDeep}" class="t-gold">${esc(title)}</p><p style="margin:0;font-family:${SANS};font-size:13px;line-height:21px;color:${C.ink}" class="t-ink">${html}</p>`;
}
/** Dos columnas que apilan en móvil. */
export function twoCols(left: string, right: string, pad = "0 44px 8px"): string {
  return row(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="col" width="50%" valign="top" style="padding:0 12px 18px 0">${left}</td><td class="col" width="50%" valign="top" style="padding:0 0 18px 12px">${right}</td></tr></table>`,
    { pad },
  );
}

export function photo(src: string, alt: string, opts: { href?: string; width?: number; pad?: string } = {}): string {
  const { href, width = 600, pad = "0" } = opts;
  const img = `<img src="${esc(absolute(src))}" width="${width}" alt="${esc(alt)}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0;font-family:${SANS};font-size:13px;color:${C.taupe}" class="fluid">`;
  return row(href ? `<a href="${esc(link(href))}" target="_blank">${img}</a>` : img, { pad });
}

/* ——— Marco ——— */

const fontLinks =
  "https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500&family=Playfair+Display:ital,wght@0,400;1,400&display=swap";

const css = `
  body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
  table,td{mso-table-lspace:0;mso-table-rspace:0}
  img{-ms-interpolation-mode:bicubic}
  a{color:${C.bronze}}
  @media only screen and (max-width:620px){
    .wrap{width:100%!important}
    .px{padding-left:24px!important;padding-right:24px!important}
    .h1{font-size:26px!important;line-height:32px!important}
    .col{display:block!important;width:100%!important;padding:0 0 18px 0!important}
    .fluid{width:100%!important;height:auto!important}
    .hide-m{display:none!important}
    .code{font-size:34px!important;letter-spacing:0.22em!important}
  }
  .dm-only{display:none;max-height:0;overflow:hidden;mso-hide:all}
  @media (prefers-color-scheme:dark){
    body,.bg-page{background:#17120e!important}
    .bg-card{background:#211a14!important}
    .bg-sand{background:#2b231b!important}
    .t-ink{color:#f1e8dc!important}
    .t-taupe{color:#b9a995!important}
    .t-bronze{color:#ead9b4!important}
    .t-gold{color:#d7bb78!important}
    .bd-line{border-color:#3a3027!important}
    .bd-card{border-color:#3a3027!important}
    .bd-gold{border-color:#6b5a36!important}
    .btn-primary{background:#ead9b4!important;border-color:#ead9b4!important}
    .btn-primary-a{color:#211a14!important}
    .btn-outline{border-color:#ead9b4!important}
    .btn-outline-a{color:#ead9b4!important}
    .lm-only{display:none!important;max-height:0!important;overflow:hidden!important}
    .dm-only{display:block!important;max-height:none!important;overflow:visible!important}
    a{color:#ead9b4}
  }
  [data-ogsc] .bg-card{background:#211a14!important}
  [data-ogsc] .t-ink{color:#f1e8dc!important}
`;

export type Footer = "full" | "compact" | "admin";

export type LayoutOptions = {
  title: string;
  preheader: string;
  /** Filas (`<tr>…</tr>`) del cuerpo de la tarjeta. */
  body: string;
  footer?: Footer;
  /** Si existe, el pie incluye el enlace de baja. */
  unsubscribeUrl?: string;
  /** Motivo del correo, en el pie ("Recibes este correo porque…"). */
  reason?: string;
  /** Muestra el logo en la cabecera (por defecto sí; los internos van sin). */
  logo?: boolean;
};

function logoHeader(): string {
  const img = (src: string, cls: string, extra = "") =>
    `<img src="${absolute(src)}" width="196" height="81" alt="Caro Sáez Joyas" class="${cls}" style="display:block;margin:0 auto;border:0;width:196px;height:auto;font-family:${SERIF};font-size:26px;line-height:32px;color:${C.bronze};text-align:center;${extra}">`;
  return `<tr><td align="center" style="padding:44px 44px 30px" class="px"><a href="${esc(siteBase())}" target="_blank" style="text-decoration:none">${img("/mail/logo.png", "lm-only")}<div class="dm-only">${img("/mail/logo-light.png", "")}</div></a></td></tr>`;
}

function footerHtml(kind: Footer, unsubscribeUrl?: string, reason?: string): string {
  const link1 = (label: string, href: string) =>
    `<a href="${esc(href)}" target="_blank" style="color:${C.bronze};text-decoration:none;font-weight:500" class="t-bronze">${esc(label)}</a>`;
  const dot = `<span style="color:${C.gold}">&nbsp;&nbsp;&middot;&nbsp;&nbsp;</span>`;
  const small = (html: string, extra = "") =>
    `<p style="margin:0;font-family:${SANS};font-size:12px;line-height:20px;color:${C.taupe};${extra}" class="t-taupe">${html}</p>`;

  if (kind === "admin") {
    return `<tr><td align="center" style="padding:20px 24px 0"><p style="margin:0;font-family:${SANS};font-size:11px;line-height:18px;color:${C.taupe}" class="t-taupe">Aviso interno de ${esc(site.name)} &middot; ${link1("Abrir el admin", `${siteBase()}/admin`)}</p></td></tr>`;
  }

  const parts: string[] = [];
  if (kind === "full") {
    parts.push(
      `<p style="margin:0 0 14px;font-family:${SERIF};font-style:italic;font-size:17px;line-height:26px;color:${C.bronze}" class="t-bronze">${esc(site.tagline)}</p>`,
      `<p style="margin:0 0 18px;font-family:${SANS};font-size:10px;line-height:16px;letter-spacing:0.2em;text-transform:uppercase;font-weight:500;color:${C.goldDeep}" class="t-gold">Plata 925 &middot; Ba&ntilde;o de oro 18k &middot; Acero quir&uacute;rgico</p>`,
      `<p style="margin:0 0 18px;font-family:${SANS};font-size:12px;line-height:20px">${link1("Instagram", site.instagram)}${dot}${link1("WhatsApp", `https://wa.me/${site.whatsapp}`)}${dot}${link1("Tienda", siteBase())}</p>`,
      small(`${link1(site.email, `mailto:${site.email}`)}<br>${esc(site.location)} &middot; ${esc(site.hours)}`, "margin-bottom:14px"),
    );
  } else {
    parts.push(small(`${link1(site.email, `mailto:${site.email}`)}${dot}${link1("carosaez.cl", siteBase())}`, "margin-bottom:12px"));
  }
  if (reason) parts.push(small(esc(reason), "font-size:11px;line-height:18px;margin-bottom:6px"));
  if (unsubscribeUrl) {
    parts.push(small(`${link1("Darme de baja", unsubscribeUrl)} de estos correos cuando quieras.`, "font-size:11px;line-height:18px"));
  }
  parts.push(small(`&copy; ${site.year} ${esc(site.name)}`, "font-size:11px;line-height:18px;margin-top:10px;opacity:0.8"));
  return `<tr><td align="center" class="px" style="padding:30px 44px 0">${parts.join("")}</td></tr>`;
}

export function layout(o: LayoutOptions): string {
  const { footer = "full", logo = true } = o;
  const pre = `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${esc(o.preheader)}${"&nbsp;&zwnj;".repeat(60)}</div>`;
  return `<!doctype html>
<html lang="es-CL" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(o.title)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<link href="${fontLinks}" rel="stylesheet">
<style>${css}</style>
</head>
<body style="margin:0;padding:0;background:${C.cream};word-spacing:normal" bgcolor="${C.cream}" class="bg-page">
${pre}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.cream}" class="bg-page" style="background:${C.cream}"><tr><td align="center" style="padding:28px 12px 40px">
<!--[if mso]><table role="presentation" align="center" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px">
<tr><td>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.ivory}" class="bg-card bd-card" style="background:${C.ivory};border:1px solid ${C.line};border-radius:3px">
${logo ? logoHeader() : spacer(36)}
${o.body}
${spacer(14)}
</table>
</td></tr>
${footerHtml(footer, o.unsubscribeUrl, o.reason)}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>`;
}

/* ——— Texto plano ——— */

export const txt = {
  rule: "------------------------------------------------",
  footer(opts: { unsubscribeUrl?: string; reason?: string; admin?: boolean } = {}): string {
    if (opts.admin) return `\n${txt.rule}\nAviso interno de ${site.name} · ${siteBase()}/admin\n`;
    const lines = [
      "",
      txt.rule,
      site.tagline,
      "Plata 925 · Baño de oro 18k · Acero quirúrgico",
      "",
      `${site.email} · ${site.location}`,
      `Instagram: ${site.instagram}`,
      `WhatsApp: https://wa.me/${site.whatsapp}`,
    ];
    if (opts.reason) lines.push("", opts.reason);
    if (opts.unsubscribeUrl) lines.push(`Darte de baja: ${opts.unsubscribeUrl}`);
    lines.push("", `© ${site.year} ${site.name}`);
    return lines.join("\n") + "\n";
  },
};
