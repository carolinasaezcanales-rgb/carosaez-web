/**
 * Herramientas de dibujo del catálogo PDF de vendedoras (pdf-lib): paleta, fuentes de marca, medición y salto de
 * líneas, texto espaciado, ornamentos (estrella, monograma, wordmark), íconos vectoriales, QR vectorial y velos.
 * Solo servidor. Sin datos del negocio: eso vive en `catalog-pdf.ts`.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { PDFDocument, PDFFont, PDFPage, PDFString, StandardFonts, rgb, type Color } from "pdf-lib";

/* ——— Paleta de marca ——— */
const hex = (value: string) => {
  const n = parseInt(value.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
export const C = {
  cream: hex("#faf7f2"),
  ivory: hex("#fffdf9"),
  sand: hex("#f3ebe1"),
  beige: hex("#e8d9c9"),
  line: hex("#e5d9cb"),
  gold: hex("#c9a964"),
  goldDeep: hex("#a8873f"),
  taupe: hex("#7a6e60"),
  bronze: hex("#87674a"),
  ink: hex("#3b322a"),
  white: rgb(1, 1, 1),
};

/* ——— Fuentes ——— */
export type Fonts = { serif: PDFFont; serifItalic: PDFFont; sans: PDFFont; sansMed: PDFFont; sansBold: PDFFont; custom: boolean };

const FONT_FILES = {
  serif: "PlayfairDisplay-Regular.ttf",
  serifItalic: "PlayfairDisplay-Italic.ttf",
  sans: "Montserrat-Regular.ttf",
  sansMed: "Montserrat-Medium.ttf",
  sansBold: "Montserrat-SemiBold.ttf",
} as const;

const fontCache = ((globalThis as unknown as { __csCatalogFonts?: Map<string, Buffer> }).__csCatalogFonts ??= new Map());

async function fontBytes(file: string): Promise<Buffer> {
  const hit = fontCache.get(file);
  if (hit) return hit;
  const bytes = await readFile(path.join(process.cwd(), "src", "assets", "fonts", file));
  fontCache.set(file, bytes);
  return bytes;
}

/** Fuentes de marca (Playfair Display + Montserrat, subconjunto embebido); si algo falla, las estándar del PDF. */
export async function embedFonts(pdf: PDFDocument): Promise<Fonts> {
  try {
    pdf.registerFontkit(fontkit);
    const [serif, serifItalic, sans, sansMed, sansBold] = await Promise.all(
      (Object.values(FONT_FILES) as string[]).map(async (file) => pdf.embedFont(await fontBytes(file), { subset: true })),
    );
    return { serif: serif!, serifItalic: serifItalic!, sans: sans!, sansMed: sansMed!, sansBold: sansBold!, custom: true };
  } catch (error) {
    console.error("[catalogo] fuentes de marca no disponibles, uso las estándar:", (error as Error).message);
    const [serif, serifItalic, sans, sansBold] = await Promise.all([
      pdf.embedFont(StandardFonts.TimesRoman),
      pdf.embedFont(StandardFonts.TimesRomanItalic),
      pdf.embedFont(StandardFonts.Helvetica),
      pdf.embedFont(StandardFonts.HelveticaBold),
    ]);
    return { serif, serifItalic, sans, sansMed: sans, sansBold, custom: false };
  }
}

/* ——— Texto ——— */

/** Quita lo que la fuente no puede codificar (las tildes y la ñ se conservan). */
export function clean(font: PDFFont, text: string) {
  const set = new Set(font.getCharacterSet());
  return [...text.normalize("NFC").replace(/[  ]/g, " ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')]
    .map((ch) => (set.has(ch.codePointAt(0) as number) ? ch : ch === " " ? " " : ""))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

export const widthOf = (font: PDFFont, text: string, size: number, spacing = 0) =>
  font.widthOfTextAtSize(clean(font, text), size) + spacing * Math.max(0, clean(font, text).length - 1);

/** Todas las líneas de un párrafo (nunca corta palabras; una palabra más ancha que el ancho queda sola). */
export function wrapAll(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const words = clean(font, text).split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (!line || font.widthOfTextAtSize(next, size) <= maxWidth) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Como `wrapAll` pero con un máximo de líneas: lo que sobra se resume con "…" en la última. */
export function wrapMax(font: PDFFont, text: string, size: number, maxWidth: number, maxLines: number): string[] {
  const all = wrapAll(font, text, size, maxWidth);
  if (all.length <= maxLines) return all;
  const kept = all.slice(0, maxLines);
  let last = `${kept[maxLines - 1]} ${all.slice(maxLines).join(" ")}`.trim();
  const ellipsis = clean(font, "…") ? "…" : "...";
  while (last.length > 1 && font.widthOfTextAtSize(last + ellipsis, size) > maxWidth) last = last.slice(0, last.lastIndexOf(" ") > 0 ? last.lastIndexOf(" ") : -1);
  kept[maxLines - 1] = `${last.replace(/[,;:.\s]+$/, "")}${ellipsis}`;
  return kept;
}

/** Recorta un texto largo en el último punto que cabe en `max` caracteres. */
export function trimAtSentence(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  let end = -1;
  for (const m of cut.matchAll(/[.!?](?=\s+[A-ZÁÉÍÓÚÑ¡¿"])/g)) end = m.index! + 1;
  if (cut.endsWith(".")) end = cut.length;
  if (end >= 120) return cut.slice(0, end);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > 0 ? space : max).replace(/[,;:\s]+$/, "")}…`;
}

type Rgb = Color;

/** Texto con espaciado entre letras (pdf-lib no lo trae). Devuelve el ancho dibujado. */
export function spaced(page: PDFPage, font: PDFFont, text: string, x: number, y: number, size: number, color: Rgb, spacing: number) {
  let cursor = x;
  const t = clean(font, text);
  for (const ch of t) {
    page.drawText(ch, { x: cursor, y, size, font, color });
    cursor += font.widthOfTextAtSize(ch, size) + spacing;
  }
  return cursor - x - spacing;
}

export type Align = "left" | "center" | "right";

/** Una línea alineada respecto a `x` (izquierda: inicio; centro: punto medio; derecha: final). */
export function line(page: PDFPage, font: PDFFont, text: string, x: number, y: number, size: number, color: Rgb, align: Align = "left", spacing = 0) {
  const t = clean(font, text);
  const w = widthOf(font, t, size, spacing);
  const left = align === "left" ? x : align === "center" ? x - w / 2 : x - w;
  if (spacing) spaced(page, font, t, left, y, size, color, spacing);
  else page.drawText(t, { x: left, y, size, font, color });
  return { x: left, w };
}

/** Varias líneas ya cortadas; devuelve la `y` siguiente. */
export function lines(page: PDFPage, font: PDFFont, rows: string[], x: number, y: number, size: number, lead: number, color: Rgb, align: Align = "left") {
  for (const row of rows) {
    line(page, font, row, x, y, size, color, align);
    y -= lead;
  }
  return y;
}

export type Run = { text: string; font: PDFFont; color: Rgb };

/** Tramos con distinta fuente/color en una misma línea (p. ej. “Catálogo de *joyas*”); respeta los espacios entre tramos. */
export function runs(page: PDFPage, parts: Run[], x: number, y: number, size: number, align: Align = "left") {
  const pieces = parts.map((p) => {
    const t = clean(p.font, p.text);
    const pad = (re: RegExp) => (re.test(p.text) ? p.font.widthOfTextAtSize(" ", size) : 0);
    return { ...p, t, before: pad(/^\s/), after: pad(/\s$/), w: p.font.widthOfTextAtSize(t, size) };
  });
  const total = pieces.reduce((sum, p) => sum + p.before + p.w + p.after, 0);
  let cursor = align === "left" ? x : align === "center" ? x - total / 2 : x - total;
  for (const p of pieces) {
    cursor += p.before;
    page.drawText(p.t, { x: cursor, y, size, font: p.font, color: p.color });
    cursor += p.w + p.after;
  }
  return total;
}

/** Reduce el cuerpo hasta que el texto quepa en el ancho (mínimo `min`). */
export function shrinkToFit(font: PDFFont, text: string, size: number, maxWidth: number, min = 12) {
  let s = size;
  while (s > min && widthOf(font, text, s) > maxWidth) s -= 0.5;
  return s;
}

/* ——— Ornamentos ——— */

const STAR = "M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z";
/** Estrella de 4 puntas de la marca, centrada en (cx, cy). */
export function star(page: PDFPage, cx: number, cy: number, size: number, color: Rgb = C.gold, opacity = 1) {
  page.drawSvgPath(STAR, { x: cx - size / 2, y: cy + size / 2, scale: size / 24, color, borderWidth: 0, opacity });
}

/** Filete con estrella al centro. */
export function starRule(page: PDFPage, cx: number, y: number, half: number, color: Rgb = C.gold, starSize = 8) {
  page.drawLine({ start: { x: cx - half, y }, end: { x: cx - starSize * 1.2, y }, thickness: 0.5, color });
  page.drawLine({ start: { x: cx + starSize * 1.2, y }, end: { x: cx + half, y }, thickness: 0.5, color });
  star(page, cx, y, starSize, color);
}

/** Wordmark “Caro Sáez · JOYAS”: Playfair + estrella + versalitas espaciadas. Devuelve el ancho. */
export function wordmark(page: PDFPage, f: Fonts, x: number, y: number, size: number, color: Rgb = C.bronze, align: Align = "left", withJoyas = true) {
  const nameW = widthOf(f.serif, "Caro Sáez", size);
  const joyasSize = size * 0.34;
  const joyasW = widthOf(f.sansMed, "JOYAS", joyasSize, joyasSize * 0.42);
  const gap = size * 0.5;
  const total = nameW + (withJoyas ? gap * 2 + size * 0.2 + joyasW : 0);
  const left = align === "left" ? x : align === "center" ? x - total / 2 : x - total;
  page.drawText(clean(f.serif, "Caro Sáez"), { x: left, y, size, font: f.serif, color });
  if (withJoyas) {
    star(page, left + nameW + gap, y + size * 0.3, size * 0.2, color === C.bronze ? C.gold : color);
    spaced(page, f.sansMed, "JOYAS", left + nameW + gap * 2 + size * 0.2 - gap * 0.4, y + size * 0.06, joyasSize, color, joyasSize * 0.42);
  }
  return total;
}

/** Monograma C|S dentro de un círculo fino. */
export function monogram(page: PDFPage, f: Fonts, cx: number, cy: number, r: number, color: Rgb = C.bronze) {
  page.drawCircle({ x: cx, y: cy, size: r, borderColor: color, borderWidth: 0.7 });
  page.drawCircle({ x: cx, y: cy, size: r - 2.2, borderColor: color, borderWidth: 0.25 });
  const size = r * 0.95;
  const c = widthOf(f.serif, "C", size);
  const s = widthOf(f.serif, "S", size);
  const gap = r * 0.34;
  const base = cy - size * 0.33;
  page.drawText("C", { x: cx - gap - c, y: base, size, font: f.serif, color });
  page.drawText("S", { x: cx + gap, y: base, size, font: f.serif, color });
  page.drawLine({ start: { x: cx, y: cy - r * 0.5 }, end: { x: cx, y: cy + r * 0.5 }, thickness: 0.6, color });
  void s;
}

/* ——— Íconos vectoriales (viewBox 24×24, trazo fino) ——— */

const ICONS = {
  gem: ["M6 3h12l4 6-10 12L2 9z", "M2 9h20", "M9 3 7 9l5 12 5-12-2-6"],
  shield: ["M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z", "M8.5 12l2.5 2.5 4.5-5"],
  gift: ["M3 11h18v10H3z", "M2 7h20v4H2z", "M12 7v14", "M12 7C10 3 6 3.5 7 6c.4 1 3 1.2 5 1", "M12 7c2-4 6-3.5 5-1-.4 1-3 1.2-5 1"],
  truck: ["M1 5h13v11H1z", "M14 9h5l4 4v3h-9z"],
  pin: ["M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"],
  swap: ["M4 8h15", "M15 4l4 4-4 4", "M20 16H5", "M9 12l-4 4 4 4"],
  card: ["M2 5h20v14H2z", "M2 10h20", "M5 15h5"],
  search: ["M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16z", "M17 17l5 5"],
} as const;
export type IconName = keyof typeof ICONS;

export function icon(page: PDFPage, name: IconName, cx: number, cy: number, size: number, color: Rgb = C.goldDeep, width = 0.9) {
  const scale = size / 24;
  for (const d of ICONS[name]) {
    page.drawSvgPath(d, { x: cx - size / 2, y: cy + size / 2, scale, borderColor: color, borderWidth: width / scale * scale, borderLineCap: 1 });
  }
}

/** Círculo fino con un ícono dentro. */
export function iconBadge(page: PDFPage, name: IconName, cx: number, cy: number, r = 21, color: Rgb = C.goldDeep) {
  page.drawCircle({ x: cx, y: cy, size: r, color: C.ivory, borderColor: C.gold, borderWidth: 0.7 });
  icon(page, name, cx, cy, r * 0.95, color, 0.9);
}

/* ——— Enlaces ——— */

export function link(pdf: PDFDocument, page: PDFPage, url: string, x: number, y: number, w: number, h: number) {
  const annot = pdf.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: [x, y, x + w, y + h],
    Border: [0, 0, 0],
    A: { Type: "Action", S: "URI", URI: PDFString.of(url) },
  });
  page.node.addAnnot(pdf.context.register(annot));
}

/* ——— QR vectorial (nítido a cualquier tamaño y casi sin peso) ——— */

/** Dibuja el QR de `url` dentro de un recuadro blanco de `size` pt con (x, y) en la esquina inferior izquierda. */
export function qr(page: PDFPage, url: string, x: number, y: number, size: number, opts: { border?: boolean; color?: Rgb } = {}) {
  const code = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = code.modules.size;
  const pad = size * 0.07;
  page.drawRectangle({ x, y, width: size, height: size, color: C.white, borderColor: opts.border === false ? undefined : C.line, borderWidth: opts.border === false ? 0 : 0.6 });
  const cell = (size - pad * 2) / n;
  const color = opts.color ?? C.ink;
  for (let row = 0; row < n; row++) {
    let col = 0;
    while (col < n) {
      if (!code.modules.get(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < n && code.modules.get(row, col)) col++;
      page.drawRectangle({
        x: x + pad + start * cell,
        y: y + size - pad - (row + 1) * cell,
        width: (col - start) * cell + 0.15,
        height: cell + 0.15,
        color,
        borderWidth: 0,
      });
    }
  }
}

/* ——— Velos y fondo ——— */

/** Degradado vertical de un color (opacidad `from` en el borde superior → `to` en el inferior) hecho con franjas. */
export function veil(page: PDFPage, x: number, y: number, w: number, h: number, color: Rgb, from: number, to: number, steps = 64) {
  const stripe = h / steps;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const opacity = from + (to - from) * t;
    if (opacity <= 0.004) continue;
    page.drawRectangle({ x, y: y + h - (i + 1) * stripe, width: w, height: stripe + 0.6, color, opacity, borderWidth: 0 });
  }
}

export function background(page: PDFPage, color: Rgb = C.cream) {
  page.drawRectangle({ x: 0, y: 0, width: page.getWidth(), height: page.getHeight(), color });
}

/** Marco fino dorado a 18 pt del borde (como las etiquetas de la caja). */
export function frame(page: PDFPage, inset = 18, color: Rgb = C.line) {
  page.drawRectangle({ x: inset, y: inset, width: page.getWidth() - inset * 2, height: page.getHeight() - inset * 2, borderColor: color, borderWidth: 0.6 });
}
