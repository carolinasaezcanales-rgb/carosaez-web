/**
 * Catálogo general liviano en PDF: todos los productos activos con stock, sin vendedora ni QR.
 * A4 vertical, 6 joyas por página (3 columnas × 2 filas) con UNA foto por producto; portada y página final.
 * Pesa ~1 a 2 MB aun con 100+ productos (la foto es el 90 % del archivo: el tamaño de recorte baja al crecer el catálogo).
 * Cada joya enlaza a su ficha con UTM (utm_campaign=catalogo-general) para medir el tráfico que trae el PDF.
 * Nunca incluye costos ni código de fabricante: `Product` no los tiene.
 */
import { PDFDocument, type PDFPage } from "pdf-lib";
import { categories, getMaterial, productHref } from "@/lib/catalog";
import { toProduct } from "@/lib/catalog-adapter";
import { policy } from "@/lib/faq";
import { formatPrice } from "@/lib/format";
import { commerce, site } from "@/lib/site";
import { serverEnv } from "@/server/env";
import { cropJpeg, loadSource, pool, type Item } from "@/server/sellers/catalog-pdf";
import {
  C,
  background,
  embedFonts,
  frame,
  line,
  lines,
  link,
  monogram,
  runs,
  spaced,
  star,
  starRule,
  wordmark,
  wrapMax,
  type Fonts,
} from "@/server/sellers/catalog-pdf-kit";
import type { StoredProduct } from "@/server/types";
import { GENERAL_MAX_PRODUCTS, isEligible, photoCandidates, sortForCatalog } from "./rules";

const W = 595.28;
const H = 841.89;
const M = 36;
const CW = W - M * 2;

const COLS = 3;
const GAPX = 14;
const CELLW = (CW - GAPX * (COLS - 1)) / COLS;
const IMGH = CELLW * 1.25; // fotos 4:5, como las de la tienda
const TOP = H - 96;
const BOTTOM = 56;
const ROWS = 2;
const ROWH = (TOP - BOTTOM) / ROWS;
const PER_PAGE = COLS * ROWS;

const CONCURRENCY = 3; // corre en segundo plano dentro del servidor de la tienda: no compite con las visitas
const UTM = "utm_source=catalogo&utm_medium=pdf&utm_campaign=catalogo-general";

/** Recorte de la foto de cada joya según cuántas hay: mantiene el PDF bajo ~2 MB sin perder nitidez útil (≥150 ppp). */
export const tierFor = (n: number) => (n <= 48 ? { w: 440, h: 550, q: 68 } : n <= 100 ? { w: 400, h: 500, q: 65 } : n <= 130 ? { w: 360, h: 450, q: 62 } : { w: 320, h: 400, q: 58 });

const upper = (s: string) => s.toLocaleUpperCase("es-CL");
const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? "";
const santiagoDate = () => new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Santiago" }).format(new Date());

/** Productos que entran al catálogo, ordenados. Si el origen no es DynamoDB (semilla de respaldo) no se publica nada. */
export function toCatalogItems(stored: StoredProduct[]): { items: Item[]; truncated: number } {
  const eligible = sortForCatalog(stored.filter(isEligible));
  const kept = eligible.slice(0, GENERAL_MAX_PRODUCTS);
  return { items: kept.map((s) => ({ stored: s, product: toProduct(s, serverEnv.media.baseUrl) })), truncated: eligible.length - kept.length };
}

type Ctx = { pdf: PDFDocument; f: Fonts; total: number; freeShippingThreshold: number };

function footer(ctx: Ctx, page: PDFPage, number: number) {
  const { f } = ctx;
  const y = 28;
  spaced(page, f.sansMed, "CARO SÁEZ · JOYAS", M, y, 6.6, C.bronze, 1.5);
  line(page, f.sansMed, "carosaez.cl", W / 2, y, 7.4, C.bronze, "center");
  line(page, f.sans, `${number} / ${ctx.total}`, W - M, y, 7.4, C.taupe, "right");
}

async function drawCover(ctx: Ctx, page: PDFPage, hero: Buffer | null, count: number) {
  const { f, pdf } = ctx;
  if (hero) page.drawImage(await pdf.embedJpg(hero), { x: 0, y: 0, width: W, height: H });
  else background(page, C.cream);
  wordmark(page, f, W / 2, H - 78, 38, C.bronze, "center");
  starRule(page, W / 2, H - 100, 70, C.gold, 8);

  runs(page, [{ text: "Catálogo de ", font: f.serif, color: C.ink }, { text: "joyas", font: f.serifItalic, color: C.bronze }], M, 150, 40);
  star(page, M + 4, 128, 9, C.gold);
  page.drawLine({ start: { x: M + 14, y: 128 }, end: { x: M + 62, y: 128 }, thickness: 0.6, color: C.gold });
  spaced(page, f.sansMed, "CATÁLOGO GENERAL", M, 104, 7.2, C.taupe, 2.2);
  line(page, f.sans, `${count} joyas · precios vigentes al ${santiagoDate()}`, M, 84, 9, C.ink);
  line(page, f.sansBold, "carosaez.cl", M, 56, 12.5, C.bronze);
  link(pdf, page, `${site.url}?${UTM}`, M, 50, 120, 22);
}

async function drawCard(ctx: Ctx, page: PDFPage, item: Item, photo: Buffer | null, x: number, topY: number) {
  const { f, pdf } = ctx;
  const { product } = item;
  const imgY = topY - IMGH;
  if (photo) page.drawImage(await pdf.embedJpg(photo), { x, y: imgY, width: CELLW, height: IMGH });
  else {
    page.drawRectangle({ x, y: imgY, width: CELLW, height: IMGH, color: C.sand });
    star(page, x + CELLW / 2, imgY + IMGH / 2, IMGH * 0.12, C.gold);
  }

  const meta = [categoryName(product.category), getMaterial(product.material)?.short].filter(Boolean).join(" · ");
  line(page, f.sansMed, upper(meta), x, imgY - 14, 5.6, C.goldDeep);

  const name = wrapMax(f.serif, product.name, 11, CELLW, 2);
  let y = lines(page, f.serif, name, x, imgY - 28, 11, 13, C.ink, "left");
  const tagline = product.tagline ? wrapMax(f.serifItalic, product.tagline, 8, CELLW, 2) : [];
  if (tagline.length) y = lines(page, f.serifItalic, tagline, x, y - 1, 8, 10.5, C.taupe, "left");
  line(page, f.serif, formatPrice(product.price), x, y - 6, 12, C.bronze);

  link(pdf, page, `${site.url}${productHref(product)}?${UTM}`, x, y - 12, CELLW, topY - (y - 12));
}

async function drawClosing(ctx: Ctx, page: PDFPage, band: Buffer | null, number: number) {
  const { f, pdf } = ctx;
  background(page, C.cream);
  frame(page);
  wordmark(page, f, W / 2, H - 96, 28, C.bronze, "center");
  starRule(page, W / 2, H - 118, 60, C.gold, 8);

  const bandH = 260;
  const bandY = H - 150 - bandH;
  if (band) page.drawImage(await pdf.embedJpg(band), { x: M, y: bandY, width: CW, height: bandH });
  else page.drawRectangle({ x: M, y: bandY, width: CW, height: bandH, color: C.sand });

  let y = bandY - 56;
  runs(page, [{ text: "Compra en ", font: f.serif, color: C.ink }, { text: "carosaez.cl", font: f.serifItalic, color: C.bronze }], W / 2, y, 28, "center");
  link(pdf, page, `${site.url}?${UTM}`, W / 2 - 150, y - 8, 300, 40);
  y -= 40;
  const facts = [
    `Envío gratis desde ${formatPrice(ctx.freeShippingThreshold)} en compras · envíos a todo Chile`,
    `Cambios en ${commerce.returnDays} días (aros, solo por falla) · derecho a retracto de ${policy.withdrawalDays} días`,
  ];
  lines(page, f.sans, facts, W / 2, y, 10.5, 17, C.taupe, "center");
  monogram(page, f, W / 2, 130, 20, C.bronze);
  footer(ctx, page, number);
}

/** Genera el PDF. Las fotos que no se puedan bajar quedan con un marcador y se informan en `missingImages`. */
/** `freeShippingThreshold` es el de Ajustes (el que aplica el checkout), no el de la constante del sitio. */
export async function buildGeneralCatalogPdf(items: Item[], origin: string, freeShippingThreshold: number): Promise<{ bytes: Uint8Array; pages: number; missingImages: string[] }> {
  const tier = tierFor(items.length);
  const photos = new Map<string, Buffer | null>();
  const missingImages: string[] = [];

  const [hero, band] = await Promise.all([
    loadSource("static:hero-portrait.jpg", origin).then((b) => (b ? cropJpeg(b, 900, Math.round(900 * (H / W)), "centre", [{ edge: "top", frac: 0.26, color: "#faf7f2", max: 0.6 }, { edge: "bottom", frac: 0.44, color: "#faf7f2", max: 0.95, ramp: 0.34 }], 68) : null)).catch(() => null),
    loadSource("static:editorial-spotlight.jpg", origin).then((b) => (b ? cropJpeg(b, 900, Math.round(900 * (260 / CW)), "top", [], 68) : null)).catch(() => null),
  ]);

  await pool(items, CONCURRENCY, async ({ stored }) => {
    let out: Buffer | null = null;
    for (const key of photoCandidates(stored)) {
      // Un reintento por foto: un corte breve de red o CDN no debe dejar un marcador gris en el catálogo.
      for (let attempt = 0; attempt < 2 && !out; attempt++) {
        if (attempt) await new Promise((resolve) => setTimeout(resolve, 800));
        try {
          const source = await loadSource(key, origin);
          if (source) out = await cropJpeg(source, tier.w, tier.h, "centre", [], tier.q);
        } catch (error) {
          console.error("[catalogo-general] imagen no disponible:", key, (error as Error).message);
        }
      }
      if (out) break;
    }
    if (!out) missingImages.push(stored.slug);
    photos.set(stored.slug, out);
  });

  const gridPages = Math.max(1, Math.ceil(items.length / PER_PAGE));
  const total = gridPages + 2;
  const pdf = await PDFDocument.create();
  pdf.setTitle("Catálogo general Caro Sáez Joyas");
  pdf.setAuthor("Caro Sáez Joyas");
  pdf.setSubject("Catálogo general de joyas Caro Sáez Joyas");
  pdf.setKeywords(["joyas", "plata 925", "baño de oro 18k", "acero quirúrgico", "Chile"]);
  pdf.setCreator("carosaez.cl");
  pdf.setProducer("carosaez.cl");
  pdf.setLanguage("es-CL");
  const f = await embedFonts(pdf);
  const ctx: Ctx = { pdf, f, total, freeShippingThreshold };

  await drawCover(ctx, pdf.addPage([W, H]), hero, items.length);

  for (let p = 0; p < gridPages; p++) {
    // El dibujo es síncrono: se cede el turno entre páginas para no frenar la tienda mientras se arma el PDF.
    await new Promise<void>((resolve) => setImmediate(resolve));
    const page = pdf.addPage([W, H]);
    background(page, C.cream);
    wordmark(page, f, M, H - 58, 16, C.bronze, "left");
    line(page, f.sansMed, "CATÁLOGO GENERAL", W - M, H - 56, 7, C.goldDeep, "right", 2);
    page.drawLine({ start: { x: M, y: H - 68 }, end: { x: W - M, y: H - 68 }, thickness: 0.5, color: C.line });
    const slice = items.slice(p * PER_PAGE, (p + 1) * PER_PAGE);
    for (let i = 0; i < slice.length; i++) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      await drawCard(ctx, page, slice[i], photos.get(slice[i].stored.slug) ?? null, M + col * (CELLW + GAPX), TOP - row * ROWH);
    }
    footer(ctx, page, p + 2);
  }

  await drawClosing(ctx, pdf.addPage([W, H]), band, total);
  await new Promise<void>((resolve) => setImmediate(resolve));
  return { bytes: await pdf.save({ useObjectStreams: true }), pages: total, missingImages };
}
