/**
 * Verificación de SEO fase 1 contra el servidor local (no importa código del proyecto).
 *   node scripts/verify-seo.mts [http://localhost:3000]
 * Carga robots.txt, sitemap.xml, favicon.ico, el feed de Merchant Center y cada URL del sitemap, y comprueba:
 *  - robots: bloquea admin/api/cuenta/vendedoras/r y filtros; permite /media/ y /_next/static/; apunta al sitemap.
 *  - sitemap: sin duplicados, solo URLs indexables, fichas con imágenes.
 *  - páginas: canonical correcto, hreflang, título único (≤ 60 en fichas/colecciones/categorías), descripción única (≤ 155).
 *  - fichas: exactamente un Product, gtin13 solo si es válido y no empieza por 2, sin aggregateRating vacío,
 *    offers con priceValidUntil, shippingDetails y hasMerchantReturnPolicy.
 *  - feed: XML bien formado (xmllint si existe), g:id únicos, precios CLP, sin gtin interno, URLs de imagen absolutas.
 * Sale con código 1 si algún chequeo falla.
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const SITE = "https://carosaez.cl"; // site.url por defecto; si NEXT_PUBLIC_SITE_URL cambia, se detecta del sitemap.

let failures = 0;
let checks = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  checks++;
  if (!ok) {
    failures++;
    console.log(`  FALLA  ${name}${detail !== undefined ? ` -> ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`);
  }
}
const section = (title: string) => console.log(`\n== ${title}`);

async function get(path: string) {
  const res = await fetch(path.startsWith("http") ? path : `${BASE}${path}`, { redirect: "manual" });
  return { status: res.status, type: res.headers.get("content-type") ?? "", text: await res.text(), buf: res };
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'");

function metaContent(html: string, attr: "name" | "property", key: string) {
  const re = new RegExp(`<meta[^>]*${attr}="${key}"[^>]*content="([^"]*)"`, "i");
  const re2 = new RegExp(`<meta[^>]*content="([^"]*)"[^>]*${attr}="${key}"`, "i");
  const m = re.exec(html) ?? re2.exec(html);
  return m ? decode(m[1]) : undefined;
}

function jsonLdBlocks(html: string): unknown[] {
  const out: unknown[] = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      out.push(JSON.parse(m[1]));
    } catch {
      check("JSON-LD con JSON válido", false, m[1].slice(0, 80));
    }
  }
  return out;
}

function flatten(node: unknown): Record<string, unknown>[] {
  if (Array.isArray(node)) return node.flatMap(flatten);
  if (node && typeof node === "object") {
    const obj = node as Record<string, unknown>;
    return obj["@graph"] ? flatten(obj["@graph"]) : [obj];
  }
  return [];
}

const isType = (n: Record<string, unknown>, type: string) => [n["@type"]].flat().includes(type);
const valid13 = (code: string) =>
  /^\d{13}$/.test(code) &&
  (10 - ([...code.slice(0, 12)].reduce((a, d, i) => a + Number(d) * (i % 2 ? 3 : 1), 0) % 10)) % 10 === Number(code[12]);

// ——— robots.txt ———
section("robots.txt");
const robots = await get("/robots.txt");
check("robots.txt 200", robots.status === 200, robots.status);
for (const rule of ["/admin", "/api/", "/cuenta", "/vendedoras", "/r/", "/checkout", "/carrito", "/favoritos", "/*?q=", "/*?categoria="]) {
  check(`robots bloquea ${rule}`, robots.text.includes(`Disallow: ${rule}`));
}
for (const rule of ["/media/", "/_next/static/", "/feeds/google-merchant.xml"]) {
  check(`robots permite ${rule}`, robots.text.includes(`Allow: ${rule}`));
}
check("robots declara Sitemap", /Sitemap: https?:\/\/[^\s]+\/sitemap\.xml/.test(robots.text));

// ——— favicon e íconos ———
section("favicon e íconos");
const fav = await fetch(`${BASE}/favicon.ico`);
const favBytes = Buffer.from(await fav.arrayBuffer());
check("/favicon.ico 200", fav.status === 200, fav.status);
check("favicon.ico es un ICO (tipo 1)", favBytes.readUInt16LE(2) === 1);
const sizes = Array.from({ length: favBytes.readUInt16LE(4) }, (_, i) => favBytes[6 + i * 16] || 256);
check("favicon.ico incluye 16, 32 y 48", [16, 32, 48].every((s) => sizes.includes(s)), sizes);
for (const id of ["48", "192", "512"]) {
  const r = await fetch(`${BASE}/icon/${id}`);
  check(`/icon/${id} 200 PNG`, r.status === 200 && (r.headers.get("content-type") ?? "").includes("png"), r.status);
}
const manifest = (await (await fetch(`${BASE}/manifest.webmanifest`)).json()) as { icons: { sizes: string; purpose?: string }[] };
check("manifest con ícono maskable", manifest.icons.some((i) => i.purpose === "maskable"));
check("manifest con 192 y 512", ["192x192", "512x512"].every((s) => manifest.icons.some((i) => i.sizes === s)));

// ——— sitemap ———
section("sitemap.xml");
const sm = await get("/sitemap.xml");
check("sitemap 200", sm.status === 200, sm.status);
const entries = [...sm.text.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
const locs = entries.map((e) => /<loc>([^<]+)<\/loc>/.exec(e)![1]);
check("sitemap sin duplicados", new Set(locs).size === locs.length);
const origin = new URL(locs[0]).origin;
check("sitemap usa URLs absolutas https", locs.every((l) => /^https:\/\//.test(l)), origin);
check("sitemap no lista rutas privadas", !locs.some((l) => /\/(admin|api|cuenta|vendedoras|r|checkout|carrito|favoritos|baja)(\/|$)/.test(l)));
check("sitemap no lista filtros", !locs.some((l) => l.includes("?")));
const productEntries = entries.filter((e) => /<loc>[^<]*\/joyas\/(?!categoria\/)[^/<]+<\/loc>/.test(e));
check("sitemap incluye fichas", productEntries.length > 0, productEntries.length);
check("fichas con <image:loc> y lastmod", productEntries.every((e) => e.includes("<image:loc>") && e.includes("<lastmod>")));
console.log(`  ${locs.length} URLs (${productEntries.length} fichas)`);

// ——— páginas ———
section("páginas del sitemap");
const titles = new Map<string, string>();
const descriptions = new Map<string, string>();
for (const loc of locs) {
  const path = new URL(loc).pathname;
  const res = await get(path);
  check(`${path} 200`, res.status === 200, res.status);
  if (res.status !== 200) continue;
  const html = res.text;
  const title = decode(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "");
  const description = metaContent(html, "name", "description") ?? "";
  const canonical = /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1];
  const robotsMeta = metaContent(html, "name", "robots") ?? "";
  const expected = `${origin}${path === "/" ? "" : path}`;
  check(`${path} canonical`, canonical?.replace(/\/$/, "") === expected, canonical);
  check(`${path} hreflang es-CL`, /hrefLang="es-CL"/i.test(html));
  check(`${path} <html lang="es-CL">`, /<html[^>]*lang="es-CL"/.test(html));
  check(`${path} indexable`, !/noindex/.test(robotsMeta), robotsMeta);
  check(`${path} título presente`, title.length > 0);
  check(`${path} descripción presente`, description.length > 0);
  check(`${path} título único`, !titles.has(title), `${title} (también en ${titles.get(title)})`);
  check(`${path} descripción única`, !descriptions.has(description), descriptions.get(description));
  titles.set(title, path);
  descriptions.set(description, path);
  const strict = /^\/(joyas|colecciones)\/.+/.test(path);
  if (strict) {
    check(`${path} título ≤ 60 (${title.length})`, title.length <= 60, title);
    check(`${path} descripción ≤ 155 (${description.length})`, description.length <= 155, description);
  }
  check(`${path} og:title y og:image`, Boolean(metaContent(html, "property", "og:title")) && Boolean(metaContent(html, "property", "og:image")));
  check(`${path} twitter:card`, Boolean(metaContent(html, "name", "twitter:card")));

  const nodes = jsonLdBlocks(html).flatMap(flatten);
  const products = nodes.filter((n) => isType(n, "Product"));
  if (/^\/joyas\/(?!categoria\/)[^/]+$/.test(path)) {
    check(`${path} un solo Product`, products.length === 1, products.length);
    const p = products[0] ?? {};
    const offers = (p.offers ?? {}) as Record<string, unknown>;
    check(`${path} sku y mpn`, Boolean(p.sku) && p.mpn === p.sku);
    check(`${path} brand Caro Sáez`, (p.brand as { name?: string } | undefined)?.name === "Caro Sáez");
    check(`${path} image[]`, Array.isArray(p.image) && p.image.length > 0);
    check(`${path} gtin13 válido y no interno`, p.gtin13 === undefined || (valid13(String(p.gtin13)) && !String(p.gtin13).startsWith("2")), p.gtin13);
    const rating = p.aggregateRating as { reviewCount?: number } | undefined;
    check(`${path} sin aggregateRating vacío`, rating === undefined || (rating.reviewCount ?? 0) >= 1, rating);
    check(`${path} priceValidUntil fija`, /^\d{4}-\d{2}-\d{2}$/.test(String(offers.priceValidUntil)), offers.priceValidUntil);
    check(`${path} availability e itemCondition`, Boolean(offers.availability) && Boolean(offers.itemCondition));
    const shipping = offers.shippingDetails as { shippingDestination?: { addressCountry?: string }; deliveryTime?: Record<string, unknown> } | undefined;
    check(`${path} shippingDetails CL con handling/transit`, shipping?.shippingDestination?.addressCountry === "CL" && Boolean(shipping?.deliveryTime?.handlingTime) && Boolean(shipping?.deliveryTime?.transitTime));
    const ret = offers.hasMerchantReturnPolicy as { merchantReturnDays?: number; returnMethod?: string } | undefined;
    check(`${path} MerchantReturnPolicy 30 días por correo`, ret?.merchantReturnDays === 30 && String(ret?.returnMethod).endsWith("ReturnByMail"), ret);
    check(`${path} BreadcrumbList`, nodes.some((n) => isType(n, "BreadcrumbList")));
  } else {
    check(`${path} sin Product suelto`, products.length === 0, products.length);
  }
  if (/^\/(joyas|colecciones\/[^/]+|joyas\/categoria\/[^/]+)$/.test(path)) {
    check(`${path} ItemList`, nodes.some((n) => isType(n, "CollectionPage") && isType((n.mainEntity ?? {}) as Record<string, unknown>, "ItemList")));
  }
  if (path === "/preguntas-frecuentes") check(`${path} FAQPage`, nodes.some((n) => isType(n, "FAQPage")));
  if (path === "/") {
    const org = nodes.find((n) => isType(n, "OnlineStore") || isType(n, "Organization"));
    check("home Organization con sameAs, logo y contactPoint", Boolean(org && Array.isArray(org.sameAs) && org.sameAs.length >= 2 && org.logo && org.contactPoint));
  }
}

// ——— páginas privadas ———
section("noindex en páginas privadas");
for (const path of ["/carrito", "/favoritos", "/cuenta/ingresar", "/checkout"]) {
  const res = await get(path);
  const robotsMeta = metaContent(res.text, "name", "robots") ?? "";
  const header = res.buf.headers.get("x-robots-tag") ?? "";
  check(`${path} noindex`, /noindex/.test(robotsMeta) || /noindex/.test(header) || res.status >= 300, `${res.status} ${robotsMeta}`);
}
const notFound = await get("/pagina-que-no-existe-xyz");
check("404 real con noindex", notFound.status === 404 && /noindex/.test(metaContent(notFound.text, "name", "robots") ?? ""), notFound.status);

// ——— feed ———
section("feed Google Merchant");
const feed = await get("/feeds/google-merchant.xml");
check("feed 200 XML", feed.status === 200 && feed.type.includes("xml"), `${feed.status} ${feed.type}`);
check("feed Cache-Control s-maxage=3600", /s-maxage=3600/.test(feed.buf.headers.get("cache-control") ?? ""));
const tmp = join(tmpdir(), "carosaez-feed.xml");
writeFileSync(tmp, feed.text);
const lint = spawnSync("xmllint", ["--noout", tmp], { encoding: "utf8" });
if (lint.error) console.log("  (xmllint no disponible: se omite la validación estricta)");
else check("feed XML bien formado", lint.status === 0, lint.stderr.slice(0, 200));
const items = [...feed.text.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
const field = (item: string, name: string) => [...item.matchAll(new RegExp(`<g:${name}>([^<]*)</g:${name}>`, "g"))].map((m) => decode(m[1]));
const ids = items.map((i) => field(i, "id")[0]);
check("feed tiene productos", items.length > 0, items.length);
check("feed g:id únicos", new Set(ids).size === ids.length);
for (const item of items) {
  const id = field(item, "id")[0];
  const gtin = field(item, "gtin")[0];
  check(`${id} g:price CLP`, /^\d+ CLP$/.test(field(item, "price")[0] ?? ""));
  check(`${id} gtin interno ausente`, !gtin || (valid13(gtin) && !gtin.startsWith("2")));
  check(`${id} identifier_exists=no sin gtin`, gtin !== undefined || field(item, "identifier_exists")[0] === "no");
  check(`${id} brand/condition`, field(item, "brand")[0] === "Caro Sáez" && field(item, "condition")[0] === "new");
  check(`${id} categoría Google numérica`, /^\d+$/.test(field(item, "google_product_category")[0] ?? ""));
  const images = [...field(item, "image_link"), ...field(item, "additional_image_link")];
  check(`${id} imágenes absolutas (≤ 11)`, images.length >= 1 && images.length <= 11 && images.every((u) => /^https:\/\//.test(u)));
  check(`${id} imágenes sin AVIF`, images.every((u) => !/\.avif(\?|$)/i.test(u)));
  check(`${id} título ≤ 150 y link`, (field(item, "title")[0] ?? "").length <= 150 && /^https:\/\//.test(field(item, "link")[0] ?? ""));
}
// Una imagen de muestra del feed (la ruta se resuelve contra el servidor local).
const sample = field(items[0] ?? "", "image_link")[0];
if (sample) {
  const img = await fetch(`${BASE}${new URL(sample).pathname}`);
  const bytes = Buffer.from(await img.arrayBuffer());
  check("imagen del feed es JPEG", img.status === 200 && bytes[0] === 0xff && bytes[1] === 0xd8, img.status);
  check("imagen del feed lleva DigitalSourceType (IA)", bytes.includes(Buffer.from("trainedAlgorithmicMedia")));
}
console.log(`  ${items.length} ítems en el feed`);

console.log(`\n${checks - failures}/${checks} chequeos correctos${failures ? `, ${failures} con falla` : ""}`);
process.exit(failures ? 1 : 0);
