/**
 * Catálogo PDF personalizado de una vendedora (pdf-lib + sharp + qrcode). A4 vertical, estilo editorial de la marca.
 *
 * Orden: portada con modelo y QR · quiénes somos · por cada colección (apertura con modelo + una página completa
 * por joya, con interludios de modelo cada ~4 joyas) · así llega tu pedido · envíos a todo Chile · cómo comprar.
 * Cada página de joya es clicable hacia /r/<slug>?p=<producto> (enlace de la vendedora). Datos de comercio (envío
 * gratis, plazos, cambios, pago) salen de `@/lib/site` y `@/lib/faq`; nada de cuotas ni promesas no verificadas.
 * El código del fabricante y el costo no existen en `Product`, así que nunca llegan al PDF.
 * Caché en memoria 10 min por vendedora + huella del catálogo.
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, type PDFPage } from "pdf-lib";
import sharp from "sharp";
import { categories, collections, type Product } from "@/lib/catalog";
import { toProduct } from "@/lib/catalog-adapter";
import { policy } from "@/lib/faq";
import { formatPrice } from "@/lib/format";
import { productPhotoByFile } from "@/lib/images";
import { commerce } from "@/lib/site";
import { serverEnv } from "@/server/env";
import { listProductsWithSource } from "@/server/repos/products";
import { sellerLink } from "@/server/repos/sellers";
import type { Seller, StoredProduct } from "@/server/types";
import {
  C,
  background,
  embedFonts,
  frame,
  iconBadge,
  line,
  lines,
  link,
  monogram,
  qr,
  runs,
  shrinkToFit,
  spaced,
  star,
  starRule,
  trimAtSentence,
  widthOf,
  wordmark,
  wrapAll,
  wrapMax,
  type Fonts,
  type IconName,
} from "@/server/sellers/catalog-pdf-kit";

const SITE = "https://carosaez.cl";
const TTL_MS = 10 * 60_000;
const MAX_PRODUCTS = 80;
const CONCURRENCY = 6;
/** Sube al cambiar el diseño del PDF para invalidar las cachés. */
const LAYOUT_VERSION = 6;
const JPEG_QUALITY = 74;

const W = 595.28;
const H = 841.89;
const M = 36;
const CW = W - M * 2;

const photoKey = (file: string, w: number, h: number, position: Position = "centre", shades: Shade[] = []) =>
  `${file}|${w}x${h}|${position}|${shades.map((s) => `${s.edge}${s.frac}${s.max}${s.ramp ?? 1}${s.color}`).join(",")}`;

/* ——— Caché ——— */
const g = globalThis as unknown as {
  __csCatalogPdf?: Map<string, { at: number; bytes: Uint8Array }>;
  __csCatalogImg?: Map<string, { at: number; bytes: Buffer | null }>;
  __csCatalogStatic?: Map<string, Buffer | null>;
};
const pdfCache = (g.__csCatalogPdf ??= new Map());
const imgCache = (g.__csCatalogImg ??= new Map());
const staticCache = (g.__csCatalogStatic ??= new Map());

function prune<T extends { at: number }>(map: Map<string, T>, max: number) {
  const now = Date.now();
  for (const [key, value] of map) if (now - value.at > TTL_MS) map.delete(key);
  while (map.size > max) map.delete(map.keys().next().value as string);
}

/* ——— Productos ——— */

export type Item = { stored: StoredProduct; product: Product };

const inStock = (p: StoredProduct) => Object.values(p.stockByOption ?? {}).some((units) => units > 0);

async function catalogItems(): Promise<Item[]> {
  // Igual que la tienda: solo activos con stock. En local, PREVIEW_DRAFTS=1 incluye borradores (nunca en producción).
  const preview = !serverEnv.isProduction && process.env.PREVIEW_DRAFTS === "1";
  const { items } = await listProductsWithSource({ status: preview ? "all" : "active" });
  return items
    .filter((p) => (preview ? p.status !== "archived" : p.status === "active"))
    .filter(inStock)
    .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || b.releasedAt.localeCompare(a.releasedAt) || a.name.localeCompare(b.name, "es"))
    .slice(0, MAX_PRODUCTS)
    .map((stored) => ({ stored, product: toProduct(stored, serverEnv.media.baseUrl) }));
}

/* ——— Imágenes ——— */

export async function fetchBytes(url: string): Promise<Buffer | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(9000) });
    if (!response.ok) return null;
    return Buffer.from(await response.arrayBuffer());
  } catch {
    return null;
  }
}

export async function loadSource(key: string, origin: string): Promise<Buffer | null> {
  if (key.startsWith("static:")) {
    const file = key.slice(7).replace(/[^A-Za-z0-9._-]/g, "");
    try {
      return await readFile(path.join(process.cwd(), "src", "assets", "photos", file));
    } catch {
      const src = productPhotoByFile[file]?.src;
      return src ? fetchBytes(new URL(src, origin).toString()) : null;
    }
  }
  if (key.startsWith("media:")) {
    const rel = key.slice(6).replace(/^\/+/, "");
    const base = serverEnv.media.baseUrl.replace(/\/+$/, "");
    return fetchBytes(new URL(`${base || "/media"}/${rel}`, origin).toString());
  }
  if (/^https?:\/\//.test(key)) return fetchBytes(key);
  if (key.startsWith("/")) return fetchBytes(new URL(key, origin).toString());
  return null;
}

type Position = "centre" | "top" | "bottom";

/** Degradado de color incrustado en la foto (evita las franjas de los velos hechos con rectángulos). */
type Shade = { edge: "top" | "bottom"; frac: number; color: string; max: number; ramp?: number };
const CREAM = "#faf7f2";
const DARK = "#2b2118";

function shadeSvg(w: number, h: number, shades: Shade[]) {
  const defs: string[] = [];
  const rects: string[] = [];
  shades.forEach((s, i) => {
    const rh = h * s.frac;
    const ramp = s.ramp ?? 1;
    const op = (o: number) => o.toFixed(3);
    // Opacidad creciente hacia el borde de la foto: arriba (borde superior) o abajo (borde inferior)
    const stops =
      s.edge === "bottom"
        ? `<stop offset="0" stop-color="${s.color}" stop-opacity="0"/><stop offset="${ramp}" stop-color="${s.color}" stop-opacity="${op(s.max)}"/><stop offset="1" stop-color="${s.color}" stop-opacity="${op(s.max)}"/>`
        : `<stop offset="0" stop-color="${s.color}" stop-opacity="${op(s.max)}"/><stop offset="${1 - ramp}" stop-color="${s.color}" stop-opacity="${op(s.max)}"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/>`;
    defs.push(`<linearGradient id="g${i}" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient>`);
    rects.push(`<rect x="0" y="${s.edge === "bottom" ? h - rh : 0}" width="${w}" height="${rh}" fill="url(#g${i})"/>`);
  });
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs>${defs.join("")}</defs>${rects.join("")}</svg>`);
}

/** Recorte centrado (sin saliencia: no corta la joya) a w×h px, velos opcionales y JPEG mozjpeg. */
export async function cropJpeg(source: Buffer, w: number, h: number, position: Position = "centre", shades: Shade[] = [], quality = JPEG_QUALITY): Promise<Buffer> {
  let image = sharp(source).rotate().resize({ width: w, height: h, fit: "cover", position }).flatten({ background: "#fffdf9" });
  if (shades.length) image = image.composite([{ input: shadeSvg(w, h, shades), top: 0, left: 0 }]);
  return image.jpeg({ quality, mozjpeg: true }).toBuffer();
}

/** Foto de producto (galería real, S3/CloudFront) recortada a w×h px. */
async function productJpeg(key: string, origin: string, w: number, h: number): Promise<Buffer | null> {
  const cacheKey = `${LAYOUT_VERSION}|${key}|${w}x${h}`;
  const hit = imgCache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.bytes;
  let out: Buffer | null = null;
  try {
    const source = await loadSource(key, origin);
    if (source) out = await cropJpeg(source, w, h);
  } catch (error) {
    console.error("[catalogo] imagen no disponible:", key, (error as Error).message);
  }
  imgCache.set(cacheKey, { at: Date.now(), bytes: out });
  prune(imgCache, 400);
  return out;
}

/** Foto del repo (modelos y empaque, `src/assets/photos`) recortada; se conserva en memoria (no cambia entre despliegues). */
async function photoJpeg(file: string, w: number, h: number, position: Position = "centre", shades: Shade[] = []): Promise<Buffer | null> {
  const cacheKey = `${LAYOUT_VERSION}|${photoKey(file, w, h, position, shades)}`;
  if (staticCache.has(cacheKey)) return staticCache.get(cacheKey) ?? null;
  let out: Buffer | null = null;
  try {
    out = await cropJpeg(await readFile(path.join(process.cwd(), "src", "assets", "photos", file)), w, h, position, shades);
  } catch (error) {
    console.error("[catalogo] foto no disponible:", file, (error as Error).message);
  }
  staticCache.set(cacheKey, out);
  return out;
}

export async function pool<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await run(items[i]!);
      }
    }),
  );
  return out;
}

/* ——— Geometría de la página de joya ——— */

const IMG_TOP = H - M;
const IMG_H = 420;
const GAP = 10;
const THUMB = (IMG_H - GAP * 2) / 3; // lado de cada miniatura cuando hay 3
const MAIN_W3 = CW - GAP - THUMB;
const STACK_H = (IMG_H - GAP) / 2;

type Gallery = { layout: "grid" | "stack" | "wide"; keys: string[] };

/** Imagen principal + hasta 3 más de la galería, sin repetir. Sin extras suficientes: foto ancha o 2 apiladas. */
function galleryOf(stored: StoredProduct): Gallery {
  const keys = [...new Set((stored.images ?? []).filter(Boolean))];
  const extras = keys.slice(1, 4);
  if (extras.length >= 3) return { layout: "grid", keys: [keys[0]!, ...extras] };
  if (extras.length === 2) return { layout: "stack", keys: [keys[0]!, ...extras] };
  return { layout: "wide", keys: keys.slice(0, 1) };
}

const px = (pt: number, scale: number) => Math.round(pt * scale);

function galleryTasks(gallery: Gallery): { key: string; w: number; h: number }[] {
  const [main, ...rest] = gallery.keys;
  if (!main) return [];
  if (gallery.layout === "grid") {
    return [{ key: main, w: px(MAIN_W3, 2.2), h: px(IMG_H, 2.2) }, ...rest.map((key) => ({ key, w: 340, h: 340 }))];
  }
  if (gallery.layout === "stack") {
    return [{ key: main, w: px(MAIN_W3, 2.2), h: px(IMG_H, 2.2) }, ...rest.map((key) => ({ key, w: 340, h: px(340 * (STACK_H / THUMB), 1) }))];
  }
  return [{ key: main, w: 1000, h: px(1000 * (IMG_H / CW), 1) }];
}

/* ——— Texto ——— */

const upper = (s: string) => s.toLocaleUpperCase("es-CL");
const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? "";

function santiagoDate() {
  return new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Santiago" }).format(new Date());
}

/** Teléfono chileno → dígitos para wa.me (9 dígitos móvil, 8 sin el 9, o ya con 56). */
function waDigits(phone: string) {
  const d = phone.replace(/\D/g, "");
  if (d.startsWith("56") && d.length >= 11) return d;
  if (d.length === 9) return `56${d}`;
  if (d.length === 8) return `569${d}`;
  return d.length >= 10 ? d : "";
}

/** Recorta la descripción al último punto y la ajusta a las líneas disponibles. */
function fitText(font: Fonts["sans"], text: string, size: number, width: number, maxLines: number) {
  let t = trimAtSentence(text, 420);
  while (wrapAll(font, t, size, width).length > maxLines && t.length > 90) t = trimAtSentence(t, t.length - 1);
  return wrapMax(font, t, size, width, maxLines);
}

/** Ficha técnica: lee los `details` tal cual; Material, Tamaño, Cierre y Origen del diseño (más “Diseño” si falta alguno). */
function specRows(product: Product): { label: string; value: string }[] {
  const find = (label: string) => product.details.find((d) => d.label.toLocaleLowerCase("es") === label.toLocaleLowerCase("es"));
  const rows = ["Material", "Tamaño", "Cierre", "Origen del diseño"].map(find).filter((d): d is { label: string; value: string } => Boolean(d));
  for (const extra of ["Diseño", "Presentación"]) {
    const d = find(extra);
    if (d && rows.length < 4) rows.push(d);
  }
  return rows;
}

/* ——— Plan del documento ——— */

type Interlude = { file: string; text: string; layout: "half" | "full"; position?: Position };

const INTERLUDES: Interlude[] = [
  { file: "lifestyle-1.jpg", text: "Así se ve", layout: "half" },
  { file: "category-collares.jpg", text: "Para todos los días", layout: "full" },
  { file: "lifestyle-5.jpg", text: "Tu brillo, tu historia", layout: "half" },
  { file: "editorial-spotlight.jpg", text: "Hecha para ti", layout: "half", position: "top" },
  { file: "category-aros.jpg", text: "Pequeños destellos", layout: "full" },
  { file: "lifestyle-3.jpg", text: "Brilla a tu manera", layout: "half" },
];

type Group = { slug: string; name: string; eyebrow: string; tagline: string; description: string; file: string; items: Item[] };

type Step =
  | { kind: "cover" }
  | { kind: "about" }
  | { kind: "opener"; group: Group; index: number; total: number }
  | { kind: "product"; item: Item; group: Group }
  | { kind: "interlude"; interlude: Interlude }
  | { kind: "delivery" }
  | { kind: "shipping" }
  | { kind: "howto" };

const OPENER_FILES: Record<string, string> = { esencia: "collection-esencia.jpg", luz: "collection-luz.jpg", momentos: "collection-momentos.jpg" };

function groupsOf(items: Item[]): Group[] {
  const groups: Group[] = collections.map((c) => ({
    slug: c.slug,
    name: c.name,
    eyebrow: c.eyebrow,
    tagline: c.tagline,
    description: c.description,
    file: OPENER_FILES[c.slug] ?? "hero-main.jpg",
    items: items.filter((i) => i.product.collection === c.slug),
  }));
  const known = new Set(collections.map((c) => c.slug as string));
  const rest = items.filter((i) => !known.has(i.product.collection));
  if (rest.length) groups.push({ slug: "mas", name: "Más joyas", eyebrow: "Para elegir", tagline: "Más piezas de la tienda.", description: "Otras joyas disponibles hoy en carosaez.cl.", file: "hero-main.jpg", items: rest });
  return groups.filter((group) => group.items.length > 0);
}

function planOf(groups: Group[]): Step[] {
  const steps: Step[] = [{ kind: "cover" }, { kind: "about" }];
  let interlude = 0;
  groups.forEach((group, index) => {
    steps.push({ kind: "opener", group, index, total: groups.length });
    group.items.forEach((item, i) => {
      if (i > 0 && i % 4 === 0) steps.push({ kind: "interlude", interlude: INTERLUDES[interlude++ % INTERLUDES.length]! });
      steps.push({ kind: "product", item, group });
    });
  });
  steps.push({ kind: "delivery" }, { kind: "shipping" }, { kind: "howto" });
  return steps;
}

/* ——— Dibujo ——— */

type Ctx = {
  pdf: PDFDocument;
  f: Fonts;
  seller: Seller;
  personal: string;
  personalShort: string;
  total: number;
  gallery: Map<string, Buffer | null>; // `${slug}#${i}` → JPEG
  photos: Map<string, Buffer | null>; // `${file}|${w}x${h}|${pos}` → JPEG
};


async function drawPhoto(ctx: Ctx, page: PDFPage, _file: string, x: number, y: number, w: number, h: number, bytes: Buffer | null) {
  if (bytes) {
    const image = await ctx.pdf.embedJpg(bytes);
    page.drawImage(image, { x, y, width: w, height: h });
  } else {
    page.drawRectangle({ x, y, width: w, height: h, color: C.sand });
    star(page, x + w / 2, y + h / 2, Math.min(w, h) * 0.12, C.gold);
  }
}

/** Pie común: marca, enlace de la vendedora y numeración. No se solapa con los enlaces de la página. */
function footer(ctx: Ctx, page: PDFPage, number: number, color = C.taupe) {
  const { f } = ctx;
  const y = 28;
  spaced(page, f.sansMed, "CARO SÁEZ · JOYAS", M, y, 6.6, C.bronze, 1.5);
  const w = line(page, f.sansMed, ctx.personalShort, W / 2, y, 7.4, C.bronze, "center");
  link(ctx.pdf, page, ctx.personal, w.x - 4, y - 5, w.w + 8, 15);
  line(page, f.sans, `${number} / ${ctx.total}`, W - M, y, 7.4, color, "right");
}

function eyebrow(ctx: Ctx, page: PDFPage, text: string, x: number, y: number, align: "left" | "center" | "right" = "left", color = C.goldDeep) {
  line(page, ctx.f.sansMed, upper(text), x, y, 7, color, align, 2);
}

async function drawCover(ctx: Ctx, page: PDFPage, hero: Buffer | null) {
  const { f } = ctx;
  await drawPhoto(ctx, page, "hero-portrait.jpg", 0, 0, W, H, hero);
  // Los velos (arriba para el wordmark, abajo para el texto y el QR) vienen incrustados en la foto: ver COVER_SHADES.

  wordmark(page, f, W / 2, H - 78, 38, C.bronze, "center");
  starRule(page, W / 2, H - 100, 70, C.gold, 8);

  runs(page, [{ text: "Catálogo de ", font: f.serif, color: C.ink }, { text: "joyas", font: f.serifItalic, color: C.bronze }], M, 168, 40);
  star(page, M + 4, 146, 9, C.gold);
  page.drawLine({ start: { x: M + 14, y: 146 }, end: { x: M + 62, y: 146 }, thickness: 0.6, color: C.gold });
  spaced(page, f.sansMed, "PREPARADO PARA", M, 122, 7.2, C.taupe, 2.2);
  const nameSize = shrinkToFit(f.serif, ctx.seller.name, 24, 330, 14);
  line(page, f.serif, ctx.seller.name, M, 98, nameSize, C.ink);

  const boxW = 324;
  page.drawRectangle({ x: M, y: 40, width: boxW, height: 38, color: C.ivory, borderColor: C.gold, borderWidth: 0.7 });
  spaced(page, f.sansMed, "COMPRA CON MI ENLACE", M + 14, 64, 6.2, C.taupe, 1.6);
  const size = shrinkToFit(f.sansBold, ctx.personalShort, 12.5, boxW - 28, 8);
  line(page, f.sansBold, ctx.personalShort, M + 14, 48, size, C.bronze);
  link(ctx.pdf, page, ctx.personal, M, 40, boxW, 38);

  const qrSize = 112;
  qr(page, ctx.personal, W - M - qrSize, 40, qrSize);
  link(ctx.pdf, page, ctx.personal, W - M - qrSize, 40, qrSize, qrSize);
  line(page, f.sansMed, "ESCANÉAME", W - M - qrSize / 2, 156, 6.2, C.taupe, "center", 1.6);
  line(page, f.sans, `Precios vigentes al ${santiagoDate()}`, M + boxW / 2, 24, 6.8, C.taupe, "center");
}

async function drawAbout(ctx: Ctx, page: PDFPage, photo: Buffer | null, number: number) {
  const { f } = ctx;
  background(page);
  frame(page);
  eyebrow(ctx, page, "Quiénes somos", M, H - 62);
  line(page, f.serif, "Joyas para", M, H - 104, 32, C.ink);
  line(page, f.serifItalic, "todos los días", M, H - 142, 32, C.bronze);
  page.drawLine({ start: { x: M, y: H - 162 }, end: { x: M + 46, y: H - 162 }, thickness: 0.7, color: C.gold });
  lines(
    page,
    f.sans,
    wrapAll(f.sans, "Joyas en plata 925 y acero quirúrgico con baño de oro 18k: piezas delicadas, pensadas para acompañarte todos los días.", 9.4, 248),
    M,
    H - 186,
    9.4,
    15.5,
    C.taupe,
  );

  // Foto de modelo a la derecha
  const pw = 244;
  const ph = 360;
  const px0 = W - M - pw;
  const py0 = H - M - 14 - ph;
  await drawPhoto(ctx, page, "editorial-story.jpg", px0, py0, pw, ph, photo);
  page.drawRectangle({ x: px0 - 6, y: py0 - 6, width: pw + 12, height: ph + 12, borderColor: C.gold, borderWidth: 0.5 });

  // Frase de marca
  star(page, M + 6, py0 + 128, 10, C.gold);
  const phrase = wrapAll(f.serifItalic, "Más que joyas, pequeños recordatorios de lo increíble que eres.", 19, 236);
  lines(page, f.serifItalic, phrase, M, py0 + 100, 19, 27, C.bronze);

  // Pilares
  const top = py0 - 46;
  line(page, f.serif, "Por qué nos eligen", W / 2, top, 20, C.ink, "center");
  starRule(page, W / 2, top - 18, 56, C.gold, 7);
  const pillars: { icon: IconName | "18k"; title: string; text: string }[] = [
    { icon: "gem", title: "Diseños atemporales", text: "Formas delicadas que no pasan de moda, para usar todos los días." },
    { icon: "18k", title: "Baño de oro 18k de 5 micras", text: "Y baño de oro blanco 18k en las piezas plateadas." },
    { icon: "shield", title: "Acero quirúrgico y plata 925", text: "Acero quirúrgico hipoalergénico y plata 925, materiales pensados para usar todos los días." },
    { icon: "gift", title: "Caja de regalo en cada pedido", text: "Tu joya llega en su caja de regalo, lista para regalar o para regalarte." },
  ];
  const colW = (CW - 28) / 2;
  const rowH = 150;
  pillars.forEach((p, i) => {
    const cx0 = M + (i % 2) * (colW + 28);
    const cy0 = top - 56 - Math.floor(i / 2) * rowH;
    const bx = cx0 + 22;
    const by = cy0 - 14;
    if (p.icon === "18k") {
      page.drawCircle({ x: bx, y: by, size: 21, color: C.ivory, borderColor: C.gold, borderWidth: 0.7 });
      line(page, f.serif, "18k", bx, by - 4, 12.5, C.goldDeep, "center");
    } else iconBadge(page, p.icon, bx, by, 21);
    const tx = cx0 + 56;
    const tw = colW - 60;
    const titleLines = wrapAll(f.serif, p.title, 13.5, tw);
    let y = by + 8;
    y = lines(page, f.serif, titleLines, tx, y, 13.5, 16.5, C.ink);
    lines(page, f.sans, wrapAll(f.sans, p.text, 8.6, tw), tx, y - 3, 8.6, 12.8, C.taupe);
  });
  footer(ctx, page, number);
}

async function drawOpener(ctx: Ctx, page: PDFPage, step: Extract<Step, { kind: "opener" }>, photo: Buffer | null, number: number) {
  const { f } = ctx;
  const { group } = step;
  background(page);
  const photoH = 600;
  const y0 = H - photoH;
  await drawPhoto(ctx, page, group.file, 0, y0, W, photoH, photo);
  wordmark(page, f, M, H - 52, 20, C.ivory, "left");
  // Etiqueta con el número de colección sobre la foto
  const tag = `COLECCIÓN ${String(step.index + 1).padStart(2, "0")} / ${String(step.total).padStart(2, "0")}`;
  page.drawRectangle({ x: M, y: y0 - 13, width: 150, height: 26, color: C.cream });
  line(page, f.sansMed, tag, M + 75, y0 - 4, 6.6, C.goldDeep, "center", 1.6);

  eyebrow(ctx, page, group.eyebrow, M, y0 - 48);
  const nameSize = 58;
  line(page, f.serif, group.name, M - 2, y0 - 100, nameSize, C.ink);
  star(page, M + widthOf(f.serif, group.name, nameSize) + 22, y0 - 80, 14, C.gold);
  const tagLines = wrapMax(f.serifItalic, group.tagline, 14, 330, 2);
  let y = lines(page, f.serifItalic, tagLines, M, y0 - 124, 14, 19, C.bronze);
  y = lines(page, f.sans, wrapMax(f.sans, group.description, 8.8, 330, 4), M, y - 6, 8.8, 13.6, C.taupe);

  const count = group.items.length;
  const cx = W - M - 70;
  page.drawLine({ start: { x: cx - 44, y: y0 - 56 }, end: { x: cx - 44, y: y0 - 130 }, thickness: 0.5, color: C.line });
  line(page, f.serif, String(count), cx + 26, y0 - 100, 44, C.gold, "center");
  line(page, f.sansMed, count === 1 ? "JOYA" : "JOYAS", cx + 26, y0 - 118, 6.8, C.taupe, "center", 2);
  footer(ctx, page, number);
  link(ctx.pdf, page, ctx.personal, 0, y0, W, photoH);
}

async function drawInterlude(ctx: Ctx, page: PDFPage, interlude: Interlude, photo: Buffer | null, number: number) {
  const { f } = ctx;
  background(page);
  if (interlude.layout === "full") {
    await drawPhoto(ctx, page, interlude.file, 0, 0, W, H, photo);
    wordmark(page, f, W / 2, H - 56, 22, C.ivory, "center");
    starRule(page, W / 2, 196, 60, C.gold, 9);
    line(page, f.serifItalic, interlude.text, W / 2, 140, 40, C.bronze, "center");
    line(page, f.sans, "Elige la tuya con mi enlace", W / 2, 106, 8.6, C.taupe, "center");
  } else {
    const ph = 560;
    await drawPhoto(ctx, page, interlude.file, 0, H - ph, W, ph, photo);
    wordmark(page, f, M, H - 52, 20, C.ivory, "left");
    const y = H - ph;
    starRule(page, W / 2, y - 56, 60, C.gold, 9);
    line(page, f.serifItalic, interlude.text, W / 2, y - 112, 38, C.bronze, "center");
    line(page, f.sans, "Elige la tuya con mi enlace", W / 2, y - 144, 8.6, C.taupe, "center");
    monogram(page, f, W / 2, 96, 20, C.bronze);
  }
  footer(ctx, page, number);
  link(ctx.pdf, page, ctx.personal, 0, 44, W, H - 44);
}

async function drawProduct(ctx: Ctx, page: PDFPage, item: Item, group: Group, number: number) {
  const { f } = ctx;
  const { product } = item;
  const url = `${ctx.personal}?p=${encodeURIComponent(product.slug)}`;
  background(page);
  frame(page);

  /* Galería */
  const gallery = galleryOf(item.stored);
  const imgs = gallery.keys.map((_, i) => ctx.gallery.get(`${product.slug}#${i}`) ?? null);
  const bottom = IMG_TOP - IMG_H;
  const embed = async (bytes: Buffer | null, x: number, y: number, w: number, h: number) => {
    if (bytes) page.drawImage(await ctx.pdf.embedJpg(bytes), { x, y, width: w, height: h });
    else {
      page.drawRectangle({ x, y, width: w, height: h, color: C.sand });
      star(page, x + w / 2, y + h / 2, Math.min(w, h) * 0.14);
    }
  };
  if (gallery.layout === "wide") await embed(imgs[0] ?? null, M, bottom, CW, IMG_H);
  else {
    await embed(imgs[0] ?? null, M, bottom, MAIN_W3, IMG_H);
    const x = M + MAIN_W3 + GAP;
    if (gallery.layout === "grid") for (let i = 0; i < 3; i++) await embed(imgs[i + 1] ?? null, x, IMG_TOP - (i + 1) * THUMB - i * GAP, THUMB, THUMB);
    else for (let i = 0; i < 2; i++) await embed(imgs[i + 1] ?? null, x, IMG_TOP - (i + 1) * STACK_H - i * GAP, THUMB, STACK_H);
  }

  /* Cabecera de texto */
  const label = `COLECCIÓN ${group.name} · ${categoryName(product.category)}`;
  line(page, f.sansMed, upper(label), M, bottom - 24, 6.8, C.goldDeep, "left", 1.9);
  line(page, f.sansMed, "PRECIO", W - M, bottom - 24, 6.8, C.taupe, "right", 1.9);
  const priceText = formatPrice(product.price);
  line(page, f.serif, priceText, W - M, bottom - 58, 26, C.bronze, "right");
  const priceW = widthOf(f.serif, priceText, 26) + 24;
  const nameW = CW - priceW;
  let nameSize = shrinkToFit(f.serif, product.name, 28, nameW, 20);
  let nameLines = wrapAll(f.serif, product.name, nameSize, nameW);
  if (nameLines.length > 1) {
    nameSize = 22;
    nameLines = wrapMax(f.serif, product.name, nameSize, nameW, 2);
  }
  let y = bottom - 58;
  y = lines(page, f.serif, nameLines, M, y, nameSize, nameSize * 1.12, C.ink) + nameSize * 1.12 - 20;
  const tagline = wrapMax(f.serifItalic, product.tagline, 11.5, CW, 2);
  y = lines(page, f.serifItalic, tagline, M, y, 11.5, 15, C.bronze);
  page.drawLine({ start: { x: M, y: y + 6 }, end: { x: W - M, y: y + 6 }, thickness: 0.5, color: C.line });
  star(page, M + CW / 2, y + 6, 7, C.gold);

  /* Descripción (izquierda) y ficha técnica (derecha) */
  const floor = 124;
  const bodyTop = y - 14;
  const leftW = 270;
  const descLines = fitText(f.sans, product.description, 9.8, leftW, Math.max(3, Math.floor((bodyTop - floor) / 15.2)));
  lines(page, f.sans, descLines, M, bodyTop, 9.8, 15.2, C.ink);

  const rx = M + leftW + 22;
  const rw = CW - leftW - 22;
  page.drawLine({ start: { x: rx - 11, y: bodyTop + 6 }, end: { x: rx - 11, y: floor + 4 }, thickness: 0.5, color: C.line });
  spaced(page, f.sansMed, "FICHA TÉCNICA", rx, bodyTop, 6.6, C.goldDeep, 1.9);
  const rows = specRows(product);
  const avail = bodyTop - 14 - floor;
  const layoutRows = (maxLines: number) => rows.map((r) => ({ ...r, lines: wrapMax(f.sansMed, r.value, 8.6, rw, maxLines) }));
  let ficha = layoutRows(3);
  for (const n of [3, 2, 1]) {
    ficha = layoutRows(n);
    const height = ficha.reduce((sum, r) => sum + 10.4 + r.lines.length * 10.8 + 6.5, 0);
    if (height <= avail) break;
  }
  let fy = bodyTop - 16;
  for (const row of ficha) {
    spaced(page, f.sansMed, upper(row.label), rx, fy, 6, C.taupe, 1.2);
    fy = lines(page, f.sansMed, row.lines, rx, fy - 10.4, 8.6, 10.8, C.ink) - 6.5;
  }

  /* Botón + QR */
  page.drawLine({ start: { x: M, y: 118 }, end: { x: W - M, y: 118 }, thickness: 0.5, color: C.line });
  const btnW = 262;
  const btnH = 42;
  const btnY = 56;
  page.drawRectangle({ x: M, y: btnY, width: btnW, height: btnH, color: C.bronze });
  page.drawRectangle({ x: M + 3, y: btnY + 3, width: btnW - 6, height: btnH - 6, borderColor: C.gold, borderWidth: 0.4, opacity: 0.9 });
  const lw = widthOf(f.sansBold, "VER Y COMPRAR", 10, 2.2);
  spaced(page, f.sansBold, "VER Y COMPRAR", M + (btnW - lw) / 2 - 12, btnY + btnH / 2 - 3.4, 10, C.ivory, 2.2);
  const ax = M + (btnW + lw) / 2 + 4;
  const ay = btnY + btnH / 2;
  page.drawLine({ start: { x: ax - 9, y: ay }, end: { x: ax + 3, y: ay }, thickness: 0.8, color: C.ivory });
  page.drawLine({ start: { x: ax - 1, y: ay + 4 }, end: { x: ax + 3, y: ay }, thickness: 0.8, color: C.ivory });
  page.drawLine({ start: { x: ax - 1, y: ay - 4 }, end: { x: ax + 3, y: ay }, thickness: 0.8, color: C.ivory });

  const qrSize = 66;
  const qx = W - M - qrSize;
  qr(page, url, qx, 46, qrSize);
  line(page, f.sansMed, "ESCANEA O TOCA", qx - 12, 78, 6.4, C.goldDeep, "right", 1.5);
  line(page, f.sans, "para ver y comprar esta joya", qx - 12, 67, 7.4, C.taupe, "right");
  line(page, f.sans, "con mi enlace personal", qx - 12, 57, 7.4, C.taupe, "right");

  footer(ctx, page, number);
  // Toda la página (menos el pie, que enlaza al inicio de la vendedora) lleva a esta joya
  link(ctx.pdf, page, url, 0, 44, W, H - 44);
}

/** Tramo del pie para las páginas informativas (título + línea ornamental). */
function pageTitle(ctx: Ctx, page: PDFPage, eyebrowText: string, plain: string, italic: string) {
  const { f } = ctx;
  background(page);
  frame(page);
  eyebrow(ctx, page, eyebrowText, M, H - 62);
  runs(page, [{ text: `${plain} `, font: f.serif, color: C.ink }, { text: italic, font: f.serifItalic, color: C.bronze }], M, H - 100, 32);
}

async function drawDelivery(ctx: Ctx, page: PDFPage, wide: Buffer | null, steps: (Buffer | null)[], number: number) {
  const { f } = ctx;
  pageTitle(ctx, page, "Tu pedido", "Así llega tu", "pedido");
  line(page, f.sans, "Cada joya sale de nuestras manos lista para regalar.", M, H - 124, 9.4, C.taupe);

  const wh = 316;
  const wy = H - 148 - wh;
  await drawPhoto(ctx, page, "catalogo-envio-5.jpg", M, wy, CW, wh, wide);
  page.drawRectangle({ x: M - 5, y: wy - 5, width: CW + 10, height: wh + 10, borderColor: C.gold, borderWidth: 0.5 });

  const texts = [
    "Preparamos tu joya a mano.",
    "La guardamos en su caja de regalo, con tu mensaje si es para regalar.",
    "La despachamos con Chilexpress con número de seguimiento.",
    "La recibes en la puerta de tu casa.",
  ];
  const gap = 14;
  const cw = (CW - gap * 3) / 4;
  const ch = 168;
  const top = wy - 36;
  for (let i = 0; i < 4; i++) {
    const x = M + i * (cw + gap);
    await drawPhoto(ctx, page, `catalogo-envio-${i + 1}.jpg`, x, top - ch, cw, ch, steps[i] ?? null);
    page.drawCircle({ x: x + 16, y: top - ch, size: 13, color: C.cream, borderColor: C.gold, borderWidth: 0.8 });
    line(page, f.serif, String(i + 1), x + 16, top - ch - 4.6, 13, C.bronze, "center");
    lines(page, f.sansMed, wrapAll(f.sansMed, texts[i]!, 8.6, cw), x, top - ch - 32, 8.6, 12.4, C.ink);
  }
  starRule(page, W / 2, 96, 60, C.gold, 8);
  line(page, f.serifItalic, "Fotos de ejemplo de nuestra presentación.", W / 2, 72, 9.5, C.taupe, "center");
  footer(ctx, page, number);
}

const CITIES = ["Arica", "Iquique", "Antofagasta", "La Serena", "Valparaíso", "Santiago", "Concepción", "Temuco", "Puerto Montt", "Punta Arenas"];

async function drawShipping(ctx: Ctx, page: PDFPage, number: number) {
  const { f } = ctx;
  pageTitle(ctx, page, "Envíos a todo Chile", "De Arica a", "Punta Arenas");
  line(page, f.sans, "Despachamos a todas las regiones de Chile con Chilexpress.", M, H - 124, 9.4, C.taupe);

  const standard = commerce.shippingMethods.find((m) => m.id === "estandar");
  const express = commerce.shippingMethods.find((m) => m.id === "express");
  const stdDays = standard?.description.split(" · ")[0] ?? "3 a 5 días hábiles";
  const expDays = express?.description.split(" · ")[0] ?? "24 a 48 horas";
  const freeFrom = formatPrice(commerce.freeShippingThreshold);

  /* Cinta estilizada (no es un mapa geográfico) */
  const lx = 84;
  const y0 = H - 196;
  const y1 = 150;
  page.drawRectangle({ x: lx - 6, y: y1 - 22, width: 12, height: y0 - y1 + 44, color: C.sand, borderColor: C.line, borderWidth: 0.5 });
  page.drawLine({ start: { x: lx, y: y0 + 14 }, end: { x: lx, y: y1 - 14 }, thickness: 1, color: C.gold });
  line(page, f.sansMed, "NORTE", lx, y0 + 34, 6.2, C.taupe, "center", 1.8);
  line(page, f.sansMed, "SUR", lx, y1 - 38, 6.2, C.taupe, "center", 1.8);
  const step = (y0 - y1) / (CITIES.length - 1);
  CITIES.forEach((city, i) => {
    const y = y0 - i * step;
    const capital = city === "Santiago";
    if (capital) {
      page.drawCircle({ x: lx, y, size: 13, color: C.ivory, borderColor: C.gold, borderWidth: 0.9 });
      star(page, lx, y, 15, C.gold);
    } else {
      page.drawCircle({ x: lx, y, size: 5.5, color: C.ivory, borderColor: C.goldDeep, borderWidth: 1.1 });
      page.drawCircle({ x: lx, y, size: 1.8, color: C.gold });
    }
    line(page, capital ? f.serif : f.serif, city, lx + 26, y - 4.6, capital ? 16 : 14, capital ? C.bronze : C.ink);
    if (capital) {
      line(page, f.serifItalic, `Express ${expDays} · precio según destino`, lx + 26, y - 18, 7.6, C.taupe);
    }
  });

  /* Datos reales del sitio */
  const rx = 292;
  const rw = W - M - rx;
  const tiles = [
    { big: stdDays.replace(/ días hábiles.*/, ""), small: `días hábiles en la mayor parte de Chile (zonas extremas, hasta ${policy.extremeZonesMaxDays})` },
    { big: "Gratis", small: `sobre ${freeFrom} de compra, a todo Chile (envío estándar ${formatPrice(standard?.price ?? 0)} bajo ese monto)` },
    { big: `${commerce.returnDays} días`, small: "para cambiarla por otra joya desde que la recibes; aros, solo por falla" },
    { big: "Webpay", small: "pagas con tus tarjetas de débito o crédito, de forma segura" },
  ];
  const tw = (rw - 12) / 2;
  const th = 106;
  let ty = H - 154;
  tiles.forEach((t, i) => {
    const x = rx + (i % 2) * (tw + 12);
    const y = ty - Math.floor(i / 2) * (th + 12);
    page.drawRectangle({ x, y: y - th, width: tw, height: th, color: C.ivory, borderColor: C.line, borderWidth: 0.6 });
    star(page, x + tw - 12, y - 12, 7, C.gold);
    const size = shrinkToFit(f.serif, t.big, 25, tw - 24, 16);
    line(page, f.serif, t.big, x + 12, y - 40, size, C.bronze);
    lines(page, f.sans, wrapMax(f.sans, t.small, 8, tw - 24, 4), x + 12, y - 58, 8, 11, C.taupe);
  });
  ty -= (th + 12) * 2 + 8;

  const notes: { icon: IconName; title: string; text: string }[] = [
    { icon: "gift", title: "Preparación", text: `Preparamos y empacamos cada pedido a mano en ${policy.preparation}, antes del despacho.` },
    { icon: "search", title: "Seguimiento", text: "Te enviamos un correo con el número de envío y el enlace del courier para que sepas dónde está tu pedido." },
    { icon: "truck", title: "Express en Santiago", text: `${expDays} en la Región Metropolitana. Su precio depende del destino y lo ves al pagar.` },
    {
      icon: "swap",
      title: "Cambios y devoluciones",
      text: `Cambios en ${commerce.returnDays} días; los aros, por higiene, solo por falla. Derecho a retracto de ${policy.withdrawalDays} días desde la entrega (${commerce.returnShippingPaidBy === "tienda" ? "el envío de vuelta corre por nuestra cuenta" : "el envío de vuelta lo pagas tú"}). Garantía de ${policy.warrantyMonths} meses.`,
    },
  ];
  notes.forEach((n) => {
    iconBadge(page, n.icon, rx + 15, ty - 14, 15);
    line(page, f.sansBold, n.title, rx + 42, ty - 8, 9, C.ink);
    const used = lines(page, f.sans, wrapAll(f.sans, n.text, 8.8, rw - 42), rx + 42, ty - 22, 8.8, 12.4, C.taupe);
    ty = Math.min(ty - 60, used - 10);
  });
  lines(
    page,
    f.serifItalic,
    wrapAll(f.serifItalic, "Los plazos son de referencia y pueden extenderse en fechas especiales, como Navidad o el Día de la Madre.", 8.4, rw),
    rx,
    ty - 6,
    8.4,
    11.6,
    C.taupe,
  );
  footer(ctx, page, number);
}

async function drawHowTo(ctx: Ctx, page: PDFPage, band: Buffer | null, number: number) {
  const { f, seller } = ctx;
  background(page);
  const bh = 236;
  await drawPhoto(ctx, page, "editorial-spotlight.jpg", 0, H - bh, W, bh, band);
  wordmark(page, f, M, H - 50, 20, C.ivory, "left");
  page.drawRectangle({ x: 0, y: H - bh - 1, width: W, height: 1, color: C.gold });

  let y = H - bh - 44;
  eyebrow(ctx, page, "Tu compra, paso a paso", M, y);
  runs(page, [{ text: "Cómo ", font: f.serif, color: C.ink }, { text: "comprar", font: f.serifItalic, color: C.bronze }], M, y - 40, 34);

  // Tres pasos
  const stepsTop = y - 76;
  const steps = [
    "Toca la joya que te guste: cada página te lleva directo a ella, con mi enlace.",
    "Agrégala a tu bolsa y completa tus datos de envío.",
    "Paga con Webpay y te enviamos el número de seguimiento.",
  ];
  const gap = 18;
  const sw = (CW - gap * 2) / 3;
  steps.forEach((text, i) => {
    const x = M + i * (sw + gap);
    page.drawCircle({ x: x + 13, y: stepsTop, size: 12, color: C.ivory, borderColor: C.gold, borderWidth: 0.8 });
    line(page, f.serif, String(i + 1), x + 13, stepsTop - 4.4, 12.5, C.bronze, "center");
    lines(page, f.sans, wrapAll(f.sans, text, 8.6, sw), x, stepsTop - 32, 8.6, 12.6, C.ink);
  });

  // Enlace personal + QR
  const cardY = 224;
  const cardH = 150;
  page.drawRectangle({ x: M, y: cardY, width: CW, height: cardH, color: C.ivory, borderColor: C.gold, borderWidth: 0.8 });
  page.drawRectangle({ x: M + 4, y: cardY + 4, width: CW - 8, height: cardH - 8, borderColor: C.line, borderWidth: 0.4 });
  const textW = CW - 150;
  spaced(page, f.sansMed, "MI ENLACE PERSONAL", M + 24, cardY + cardH - 34, 6.8, C.taupe, 2);
  const size = shrinkToFit(f.sansBold, ctx.personalShort, 20, textW - 24, 10);
  line(page, f.sansBold, ctx.personalShort, M + 24, cardY + cardH - 66, size, C.bronze);
  link(ctx.pdf, page, ctx.personal, M + 24, cardY + cardH - 72, textW - 24, 40);
  lines(page, f.sans, wrapAll(f.sans, "Toca el enlace o escanea el código para entrar a la tienda.", 8.6, textW - 30), M + 24, cardY + cardH - 90, 8.6, 12.4, C.taupe);
  // Botón de WhatsApp (si la vendedora tiene teléfono)
  const digits = waDigits(seller.phone ?? "");
  if (digits) {
    const wa = `https://wa.me/${digits}?text=${encodeURIComponent("Hola, vi tu catálogo de Caro Sáez Joyas y quiero consultarte por una joya.")}`;
    const bw = textW - 24;
    page.drawRectangle({ x: M + 24, y: cardY + 20, width: bw, height: 32, color: C.bronze });
    const label = "ESCRÍBEME POR WHATSAPP";
    const lw = widthOf(f.sansBold, label, 8.4, 1.8);
    spaced(page, f.sansBold, label, M + 24 + (bw - lw) / 2, cardY + 20 + 12, 8.4, C.ivory, 1.8);
    link(ctx.pdf, page, wa, M + 24, cardY + 20, bw, 32);
  }
  const qrSize = 108;
  qr(page, ctx.personal, W - M - 24 - qrSize, cardY + (cardH - qrSize) / 2, qrSize);
  link(ctx.pdf, page, ctx.personal, W - M - 24 - qrSize, cardY + (cardH - qrSize) / 2, qrSize, qrSize);

  if (digits && seller.phone) line(page, f.sans, `WhatsApp ${seller.phone}`, M + 24 + (textW - 24) / 2, cardY + 8, 7.2, C.taupe, "center");

  // Nota
  y = cardY - 40;
  starRule(page, W / 2, y, 60, C.gold, 8);
  const note = wrapAll(f.serifItalic, "Tus compras se asocian a mi enlace; cuando recibas tu pedido, ¡gracias por elegirme!", 15, 400);
  lines(page, f.serifItalic, note, W / 2, y - 32, 15, 21, C.bronze, "center");
  monogram(page, f, W / 2, 98, 20, C.bronze);
  footer(ctx, page, number);
}

/* ——— Documento ——— */

async function build(seller: Seller, items: Item[], origin: string): Promise<Uint8Array> {
  const groups = groupsOf(items);
  const plan = planOf(groups);
  const personal = sellerLink(seller.slug, SITE);

  /* Precarga en paralelo (límite 6): galerías de producto + fotos de modelos/empaque */
  const gallery = new Map<string, Buffer | null>();
  const tasks: { id: string; key: string; w: number; h: number }[] = [];
  for (const item of items) {
    galleryTasks(galleryOf(item.stored)).forEach((t, i) => tasks.push({ id: `${item.product.slug}#${i}`, ...t }));
  }
  const photos = new Map<string, Buffer | null>();
  type PhotoJob = { file: string; w: number; h: number; position: Position; shades: Shade[] };
  const jobs: PhotoJob[] = [];
  const want = (file: string, w: number, h: number, position: Position = "centre", shades: Shade[] = []) => {
    jobs.push({ file, w, h, position, shades });
    return photoKey(file, w, h, position, shades);
  };
  const TOP_DARK: Shade = { edge: "top", frac: 0.16, color: DARK, max: 0.38 };
  const COVER_SHADES: Shade[] = [
    { edge: "top", frac: 0.26, color: CREAM, max: 0.6 },
    { edge: "bottom", frac: 0.44, color: CREAM, max: 0.95, ramp: 0.34 },
  ];
  const keyOf = {
    cover: want("hero-portrait.jpg", 1100, Math.round(1100 * (H / W)), "centre", COVER_SHADES),
    about: want("editorial-story.jpg", 700, Math.round(700 * (360 / 244))),
    wide: want("catalogo-envio-5.jpg", 1100, Math.round(1100 * (316 / CW))),
    steps: [1, 2, 3, 4].map((n) => want(`catalogo-envio-${n}.jpg`, 420, Math.round(420 * (168 / ((CW - 42) / 4))))),
    band: want("editorial-spotlight.jpg", 1100, Math.round(1100 * (236 / W)), "top", [TOP_DARK]),
  };
  const openerKeys = new Map<string, string>();
  for (const group of groups) openerKeys.set(group.slug, want(group.file, 1100, Math.round(1100 * (600 / W)), "centre", [TOP_DARK]));
  const interludeKeys = new Map<Interlude, string>();
  for (const step of plan) {
    if (step.kind !== "interlude") continue;
    const { interlude } = step;
    const h = interlude.layout === "full" ? H : 560;
    const shades = interlude.layout === "full" ? [TOP_DARK, { edge: "bottom", frac: 0.4, color: CREAM, max: 0.95, ramp: 0.45 } as Shade] : [TOP_DARK];
    interludeKeys.set(interlude, want(interlude.file, 1100, Math.round(1100 * (h / W)), interlude.position ?? "centre", shades));
  }
  await Promise.all([
    pool(tasks, CONCURRENCY, async (t) => gallery.set(t.id, await productJpeg(t.key, origin, t.w, t.h))),
    pool(jobs, CONCURRENCY, async (j) => photos.set(photoKey(j.file, j.w, j.h, j.position, j.shades), await photoJpeg(j.file, j.w, j.h, j.position, j.shades))),
  ]);

  const pdf = await PDFDocument.create();
  const title = `Catálogo Caro Sáez · ${seller.name}`;
  pdf.setTitle(title);
  pdf.setAuthor("Caro Sáez Joyas");
  pdf.setSubject("Catálogo de joyas Caro Sáez Joyas");
  pdf.setKeywords(["joyas", "plata 925", "baño de oro 18k", "acero quirúrgico", "Chile"]);
  pdf.setCreator("carosaez.cl");
  pdf.setProducer("carosaez.cl");
  pdf.setLanguage("es-CL");
  const f = await embedFonts(pdf);
  const ctx: Ctx = { pdf, f, seller, personal, personalShort: personal.replace(/^https?:\/\//, ""), total: plan.length, gallery, photos };
  const get = (key: string) => photos.get(key) ?? null;

  for (let i = 0; i < plan.length; i++) {
    const step = plan[i]!;
    const page = pdf.addPage([W, H]);
    const number = i + 1;
    switch (step.kind) {
      case "cover":
        await drawCover(ctx, page, get(keyOf.cover));
        break;
      case "about":
        await drawAbout(ctx, page, get(keyOf.about), number);
        break;
      case "opener":
        await drawOpener(ctx, page, step, get(openerKeys.get(step.group.slug)!), number);
        break;
      case "product":
        await drawProduct(ctx, page, step.item, step.group, number);
        break;
      case "interlude":
        await drawInterlude(ctx, page, step.interlude, get(interludeKeys.get(step.interlude)!), number);
        break;
      case "delivery":
        await drawDelivery(ctx, page, get(keyOf.wide), keyOf.steps.map(get), number);
        break;
      case "shipping":
        await drawShipping(ctx, page, number);
        break;
      case "howto":
        await drawHowTo(ctx, page, get(keyOf.band), number);
        break;
    }
  }
  return pdf.save({ useObjectStreams: true });
}

/** PDF listo para descargar (con caché de 10 min por vendedora + huella del catálogo). */
export async function sellerCatalogPdf(seller: Seller, origin: string): Promise<Uint8Array> {
  const items = await catalogItems();
  const fingerprint = createHash("sha1")
    .update(
      JSON.stringify([
        LAYOUT_VERSION,
        seller.slug,
        seller.name,
        seller.phone,
        items.map(({ stored: p }) => [p.slug, p.name, p.tagline, p.description, p.price, p.images, p.material, p.collection, p.details, p.updatedAt]),
      ]),
    )
    .digest("hex");
  const key = `${seller.slug}:${fingerprint}`;
  const hit = pdfCache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.bytes;
  const bytes = await build(seller, items, origin);
  pdfCache.set(key, { at: Date.now(), bytes });
  prune(pdfCache, 40);
  return bytes;
}
