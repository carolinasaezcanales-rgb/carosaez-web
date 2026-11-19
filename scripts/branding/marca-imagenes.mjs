/**
 * Biblioteca de imágenes de marca en JPG y PNG + PDF índice con miniaturas.
 *   node scripts/branding/marca-imagenes.mjs
 * Salida: ~/Desktop/CaroSaez-Entrega/marca/imagenes/{jpg,png}/<seccion>/… y Indice-de-imagenes-CaroSaez.pdf
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const sharp = require("sharp");
const ROOT = join(import.meta.dirname, "../..");
const ENT = join(homedir(), "Desktop/CaroSaez-Entrega");
const OUT = join(ENT, "marca");
const IMG = join(OUT, "imagenes");
const FONTS = join(ROOT, "src/assets/fonts");
const PHOTOS = join(ROOT, "src/assets/photos");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const KIND = { "principal-travertino": "principal", "macro-detalle": "detalle", puesto: "puesto-modelo", "bandeja-ceramica": "bandeja", regalo: "regalo", "detalle-cierre": "cierre", "banner-amplio": "banner", "caja-nueva": "caja-regalo" };
const kindOf = (file) => { const b = basename(file).replace(/\.\w+$/, "").replace(/-v\d+$/, ""); return KIND[b] ?? b; };

/** { section, group, name, src } */
const items = [];
const add = (section, group, name, src) => { if (existsSync(src)) items.push({ section, group, name, src }); else console.warn("falta", src); };

// Productos: cada galería publicada + la caja nueva
for (const dir of readdirSync(join(ENT, "nuevos-productos")).filter((d) => /^p\d/.test(d)).sort()) {
  const spec = JSON.parse(readFileSync(join(ENT, "nuevos-productos", dir, "spec.json"), "utf8"));
  const gal = JSON.parse(readFileSync(join(ENT, "nuevos-productos", dir, "gallery.json"), "utf8"));
  gal.forEach((g, i) => add("productos", spec.name, `${spec.slug}/${spec.slug}-${String(i + 1).padStart(2, "0")}-${kindOf(g.file)}`, join(ENT, "nuevos-productos", dir, g.file)));
  add("productos", spec.name, `${spec.slug}/${spec.slug}-${String(gal.length + 1).padStart(2, "0")}-caja-regalo`, join(ENT, "nuevos-productos", dir, "originales/caja-nueva-v1.png"));
}
const LL = join(ENT, "arte-ia/collar-latido-libre/originales");
["01-hero-travertino", "02-macro-corazon-pluma", "03-puesto-cuello", "04-bandeja-ceramica", "05-regalo", "06-banner-amplio", "07-cierre-extensor"].forEach((f, i) =>
  add("productos", "Collar Latido Libre", `collar-latido-libre/collar-latido-libre-${String(i + 1).padStart(2, "0")}-${kindOf(f.replace(/^\d+-/, ""))}`, join(LL, `${f}-v1.png`)));
add("productos", "Collar Latido Libre", "collar-latido-libre/collar-latido-libre-08-caja-regalo", join(LL, "caja-nueva-v1.png"));

// Campaña con modelos (sesión Instagram, sin texto ni logo)
const NAMES = ["collar-corazon-de-miel", "collar-latido-libre", "aros-hilo-de-estrellas", "aros-pradera", "aros-doble-corazon", "aros-estrella-polar", "aros-flor-de-rocio", "collar-luz-solitaria", "collar-querencias", "aros-vuelo-de-escarcha"];
NAMES.forEach((s, i) => {
  const id = `f${String(i + 1).padStart(2, "0")}`;
  add("campana-modelos", "Sesión Instagram · formato feed 4:5", `feed-4x5/${String(i + 1).padStart(2, "0")}-${s}`, join(ENT, "instagram/originales", `${id}-feed-v1.png`));
  add("campana-modelos", "Sesión Instagram · formato historia 9:16", `historia-9x16/${String(i + 1).padStart(2, "0")}-${s}`, join(ENT, "instagram/originales", `${id}-story-v2.png`));
});
for (const f of readdirSync(PHOTOS).filter((x) => /^(hero|collection|category|editorial|social|lifestyle)-.*\.jpg$/.test(x)).sort())
  add("campana-modelos", "Fotos del sitio web", `sitio-web/${f.replace(/\.jpg$/, "")}`, join(PHOTOS, f));

// Packaging
for (const f of ["caja-cerrada-banda-v2", "caja-abierta-banda-v2", "caja-abierta-martina", "tarjeta-abierta-martina", "tarjeta-cerrada-banda-v2", "todo-junto-martina", "envio-kraft-v1", "home-regalo-banda-v2"])
  add("packaging", "Caja, tarjeta y envío", f.replace(/-v\d$/, "").replace(/-banda$/, ""), join(ENT, "empaque", `${f}.png`));

const sizeMB = (b) => (b / 1048576).toFixed(1);
rmSync(IMG, { recursive: true, force: true });
let totalJpg = 0, totalPng = 0;
const thumbs = new Map();
let idx = 0;
async function work(it) {
  const jpg = join(IMG, "jpg", it.section, `${it.name}.jpg`);
  const png = join(IMG, "png", it.section, `${it.name}.png`);
  mkdirSync(join(jpg, ".."), { recursive: true });
  mkdirSync(join(png, ".."), { recursive: true });
  const buf = readFileSync(it.src);
  const meta = await sharp(buf).metadata();
  const longEdge = Math.max(meta.width, meta.height);
  const base = () => (longEdge > 2400 ? sharp(buf).resize({ width: meta.width >= meta.height ? 2400 : undefined, height: meta.height > meta.width ? 2400 : undefined }) : sharp(buf));
  const j = await base().flatten({ background: "#ffffff" }).jpeg({ quality: 92, mozjpeg: true, chromaSubsampling: "4:4:4" }).toBuffer();
  const pcap = longEdge > 2000 ? (meta.width >= meta.height ? { width: 2000 } : { height: 2000 }) : null;
  const p = await (pcap ? sharp(buf).resize(pcap) : sharp(buf)).png({ compressionLevel: 9, effort: 6 }).toBuffer();
  writeFileSync(jpg, j); writeFileSync(png, p);
  totalJpg += j.length; totalPng += p.length;
  it.jpgMB = sizeMB(j.length); it.pngMB = sizeMB(p.length);
  const outMeta = await sharp(j).metadata();
  it.dim = `${outMeta.width}×${outMeta.height}`;
  thumbs.set(it, "data:image/jpeg;base64," + (await sharp(j).resize(300, 300, { fit: "inside" }).jpeg({ quality: 72 }).toBuffer()).toString("base64"));
  if (++idx % 20 === 0) console.log(idx, "/", items.length);
}
const queue = [...items];
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await work(queue.shift()); }));
console.log(`${items.length} imágenes · JPG ${sizeMB(totalJpg)} MB · PNG ${sizeMB(totalPng)} MB`);

// ---- PDF índice ----
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const sections = [["productos", "Productos", "Cada joya con su galería: principal, detalle, puesta en modelo, bandeja, regalo y caja."], ["campana-modelos", "Campaña con modelos", "Sesión de Instagram sin texto (feed 4:5 e historia 9:16) y fotos que usa el sitio web."], ["packaging", "Packaging", "Caja firma con banda, tarjeta dedicatoria y envío."]];
let body = "";
for (const [key, title, desc] of sections) {
  const sec = items.filter((i) => i.section === key);
  const groups = [...new Set(sec.map((i) => i.group))];
  body += `<section class="sec"><p class="eb">Sección</p><h2>${title} <small>${sec.length} imágenes</small></h2><p class="d">${desc}</p>`;
  for (const g of groups) {
    body += `<h3>${esc(g)}</h3><div class="grid">`;
    for (const it of sec.filter((i) => i.group === g)) {
      body += `<figure><img src="${thumbs.get(it)}"><figcaption><b>${esc(basename(it.name))}</b><span>${it.dim} px · JPG ${it.jpgMB} MB · PNG ${it.pngMB} MB</span></figcaption></figure>`;
    }
    body += `</div>`;
  }
  body += `</section>`;
}
const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
@font-face{font-family:P;src:url("file://${FONTS}/PlayfairDisplay-Regular.ttf")}
@font-face{font-family:P;font-style:italic;src:url("file://${FONTS}/PlayfairDisplay-Italic.ttf")}
@font-face{font-family:M;font-weight:400;src:url("file://${FONTS}/Montserrat-Regular.ttf")}
@font-face{font-family:M;font-weight:500;src:url("file://${FONTS}/Montserrat-Medium.ttf")}
@page{size:A4;margin:14mm 12mm}
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact}
body{font-family:M;color:#3b322a;font-size:9pt;background:#fff}
.eb{font-weight:500;letter-spacing:.3em;text-transform:uppercase;font-size:7.5pt;color:#a8873f}
h1{font-family:P;font-weight:400;font-size:30pt;color:#87674a;margin:3mm 0 3mm}h1 em{color:#c9a964}
h2{font-family:P;font-weight:400;font-size:20pt;color:#87674a;margin:2mm 0 1mm}h2 small{font-family:M;font-size:8pt;color:#7a6e60;letter-spacing:.1em}
h3{font-family:P;font-weight:400;font-size:12pt;margin:6mm 0 2.5mm;padding-bottom:1mm;border-bottom:.2mm solid #e5d9cb;break-after:avoid}
.d,.lead{color:#7a6e60;margin-bottom:3mm}.lead{max-width:150mm;font-size:10pt;line-height:1.6}
.cover{padding-bottom:6mm;margin-bottom:6mm;border-bottom:.3mm solid #c9a964}
table{border-collapse:collapse;margin-top:4mm;font-size:8.5pt}td{padding:1.4mm 4mm 1.4mm 0;vertical-align:top}td:first-child{font-weight:500;white-space:nowrap}
.sec{break-before:page}
.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:4mm 3mm}
figure{break-inside:avoid}figure img{width:100%;height:32mm;object-fit:contain;background:#faf7f2;border-radius:1mm}
figcaption{margin-top:1mm;font-size:6.2pt;line-height:1.35;color:#7a6e60}figcaption b{display:block;font-weight:500;color:#3b322a;font-size:6.6pt;word-break:break-all}
</style></head><body>
<div class="cover"><p class="eb">Caro Sáez Joyas · Biblioteca de imágenes</p><h1>Índice de <em>imágenes</em></h1>
<p class="lead">${items.length} imágenes de marca, cada una en JPG y en PNG, ordenadas por sección. Las carpetas son <b>imagenes/jpg/…</b> e <b>imagenes/png/…</b> con la misma estructura y los mismos nombres de archivo.</p>
<table><tr><td>JPG</td><td>Calidad 92 %, máx. 2400 px por el lado largo. Ideal para web, redes, correo e impresión pequeña.</td></tr>
<tr><td>PNG</td><td>Sin pérdida de calidad, máx. 2000 px por el lado largo. Ideal para editar o superponer; pesa más.</td></tr>
<tr><td>Fotos del sitio web</td><td>Su fuente ya era JPG comprimido; el PNG es una copia convertida, sin ganancia de calidad.</td></tr></table></div>
${body}</body></html>`;
const hp = join(OUT, ".indice.html");
writeFileSync(hp, html);
execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${join(OUT, "Indice-de-imagenes-CaroSaez.pdf")}`, "--virtual-time-budget=25000", `file://${hp}`], { stdio: "ignore" });
rmSync(hp);
console.log("índice listo");
