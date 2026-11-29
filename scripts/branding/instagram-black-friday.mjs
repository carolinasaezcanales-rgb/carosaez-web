/**
 * Black Friday de @carosaez.cl: arma el set de Instagram (feed 1080×1350 e historias 1080×1920) y los textos para publicar
 * a partir de la tabla de la campaña (campaign.json). Misma técnica que instagram-compose.mjs: HTML con las fuentes y el
 * logo de la marca → Chrome headless → PNG exacto → JPG. Ningún precio está escrito a mano: si cambia un porcentaje,
 * se vuelve a correr este comando y se rehace todo.
 *
 *   node scripts/branding/instagram-black-friday.mjs [--only feed|story|textos] [--ids 01,03] [--campaign <ruta a campaign.json>] [--out <carpeta de prueba>]
 *
 * Lee     ../carosaez-local/black-friday/campaign.json  (nombre, claim, término y productos: precio lista, %, precio oferta, stock, foto)
 *         ~/Desktop/CaroSaez-Entrega/nuevos-productos/<p>/originales/*.png  (foto de producto; si no está, exporta el AVIF de la BD local, solo lectura)
 *         ~/Desktop/CaroSaez-Entrega/instagram/originales + seleccion*.json   (fotos aprobadas con modelos)
 *         ~/Desktop/CaroSaez-Entrega/instagram/black-friday/seleccion.json    (opcional: escenas de regalo generadas y aprobadas)
 * Escribe ~/Desktop/CaroSaez-Entrega/instagram/black-friday/feed/*.jpg|png, historias/*.jpg|png y textos-para-publicar-black-friday.md
 * Nunca muestra un producto con stock 0: si uno de los elegidos se agota, toma el siguiente con mayor descuento.
 *
 * Escenas de regalo con Gemini (modelo de pago: NUNCA corre por defecto; 1 llamada por toma, sin reintentos ni modelos de respaldo):
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/branding/instagram-black-friday.mjs --generate [--shots regalo-feed,regalo-story] [--tag v1] [--model <modelo>] [--dry]
 * Deja originales/<toma>-<tag>.png (sin texto: todo el texto se compone después en HTML). Se aprueba anotándola en
 * seleccion.json ({ "regalo-feed": "regalo-feed-v1", "regalo-story": "regalo-story-v1" }) y se vuelve a componer.
 * Sin selección, la pieza de regalos usa la foto aprobada del kit en su caja.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PSQL = "/opt/homebrew/opt/postgresql@18/bin/psql";
const PG = ["-h", "127.0.0.1", "-p", "54340", "-U", "postgres", "-d", "carosaez"];
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const ENTREGA = join(homedir(), "Desktop/CaroSaez-Entrega");
const IG = join(ENTREGA, "instagram");
const BF = join(IG, "black-friday");
const ORIG = join(BF, "originales");
const FONTS = join(ROOT, "src/assets/fonts");
const args = process.argv.slice(2);
const opt = (n, d = "") => { const i = args.indexOf(`--${n}`); return i >= 0 ? (args[i + 1] ?? d) : d; };
const only = opt("only");
const ids = opt("ids").split(",").map((s) => s.trim()).filter(Boolean);
const CAMPAIGN = resolve(opt("campaign", join(ROOT, "../carosaez-local/black-friday/campaign.json")));
const OUT = resolve(opt("out", BF)); // --out <carpeta>: para probar otra tabla sin pisar la entrega
const TMP = join(BF, ".tmp");

const C = { cream: "#faf7f2", ivory: "#fffdf9", sand: "#f3ebe1", beige: "#e8d9c9", gold: "#c9a964", goldLight: "#e4d2a6", goldDeep: "#a8873f", taupe: "#7a6e60", bronze: "#87674a", ink: "#3b322a" };
/* Noche de la marca: el ink llevado casi a negro, cálido. */
const N = { night: "#17120f", deep: "#0f0b09", warm: "#2c231c", rgb: "15,11,9" };

/* ---------- campaña ---------- */
const campaign = JSON.parse(readFileSync(CAMPAIGN, "utf8"));
const products = campaign.products ?? [];
const inStock = products.filter((p) => Number(p.stock) > 0);
if (!inStock.length) throw new Error("campaign.json no tiene productos con stock.");
const clp = (n) => `$${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
const off = (p) => `−${p.percent}%`;
const maxPercent = Math.max(...products.map((p) => p.percent));
const minPercent = Math.min(...products.map((p) => p.percent));
const endsLabel = campaign.endsLabel;
const endYear = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", year: "numeric" }).format(new Date(new Date(campaign.endsAt).getTime() - 1000));
const until = `Hasta el ${endsLabel}`;
const [nameFirst, ...nameRest] = String(campaign.name).split(" ");
const nameTitle = `${nameFirst}${nameRest.length ? `<em>${nameRest.join(" ")}</em>` : ""}`; // Black<em>Friday</em>
const claim = campaign.claim;
const claimParts = claim.match(/^(.*?)\s+(hasta)\s+(\d+)\s*%\s+(.*)$/i); // "Toda la tienda" · "hasta" · 30 · "de descuento"
if (claimParts && Number(claimParts[3]) !== maxPercent) console.warn(`AVISO: el claim dice ${claimParts[3]}% y el mayor descuento de la tabla es ${maxPercent}%.`);
for (const p of products) if (Math.abs(p.listPrice * (1 - p.percent / 100) - p.salePrice) > 10) console.warn(`AVISO: ${p.slug}: precio oferta ${p.salePrice} no calza con ${p.listPrice} − ${p.percent}%.`);
const LEGAL = `Válido hasta el ${endsLabel} de ${endYear} o hasta agotar stock. ${minPercent === maxPercent ? `Descuento de ${maxPercent}%` : `Descuentos de ${minPercent}% a ${maxPercent}% según la joya`}. No acumulable con códigos de descuento.`;
const FACTS = {
  auto: "El descuento se aplica solo en tu bolsa, sin códigos",
  gift: "Cada joya llega en su caja de regalo",
  ship: "Envío a todo Chile",
  xmas: "Adelanta tus regalos de Navidad",
};

/** Los preferidos que sigan con stock y, si falta alguno, los de mayor descuento (y más stock) que queden. */
function pick(preferred, n, pool = inStock) {
  const out = preferred.map((slug) => pool.find((p) => p.slug === slug)).filter(Boolean);
  for (const p of [...pool].sort((a, b) => b.percent - a.percent || b.stock - a.stock)) {
    if (out.length >= n) break;
    if (!out.includes(p)) out.push(p);
  }
  return out.slice(0, n);
}
const carousel = pick(["kit-tres-auroras", "aros-hilo-de-estrellas", "collar-latido-libre", "kit-aleteo", "collar-inicial-a-cristales"], 5);
const kits = inStock.filter((p) => p.category === "sets");
const giftSet = kits.length >= 2 ? pick(["kit-tres-auroras", "kit-aleteo", "kit-jardin-de-cristal"], 3, kits) : pick([], 3);
const giftAreKits = giftSet.every((p) => p.category === "sets");
const giftLabel = giftAreKits ? "Kits para regalar" : "Joyas para regalar";
const giftSame = giftSet.every((p) => p.percent === giftSet[0].percent);

/* Fotos aprobadas con modelos → producto que llevan puesto (para no mostrar nunca uno agotado). */
const MODEL = { f01: "collar-corazon-de-miel", f02: "collar-latido-libre", f03: "aros-hilo-de-estrellas", f04: "aros-pradera", f05: "aros-doble-corazon", f06: "aros-estrella-polar", f07: "aros-flor-de-rocio", f08: "collar-luz-solitaria", f09: "collar-querencias", f10: "aros-vuelo-de-escarcha" };
const readJson = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {});
const selFeed = readJson(join(IG, "seleccion.json"));
const selStory = readJson(join(IG, "seleccion-historias.json"));
const selBF = readJson(join(BF, "seleccion.json"));
function modelShot(preferred, sel, skip = []) {
  const ok = (id) => !skip.includes(id) && sel[id] && existsSync(join(IG, "originales", `${sel[id]}.png`)) && inStock.some((p) => p.slug === MODEL[id]);
  const rest = Object.keys(MODEL).sort((a, b) => (inStock.find((p) => p.slug === MODEL[b])?.percent ?? 0) - (inStock.find((p) => p.slug === MODEL[a])?.percent ?? 0));
  const id = [...preferred, ...rest].find(ok);
  if (!id) throw new Error("No hay foto con modelo de un producto con stock.");
  return { id, file: join(IG, "originales", `${sel[id]}.png`), product: inStock.find((p) => p.slug === MODEL[id]) };
}

/* ---------- fotos de producto ---------- */
const NUEVOS = join(ENTREGA, "nuevos-productos");
const originalsDirs = new Map(); // slug → carpeta de originales PNG
for (const d of existsSync(NUEVOS) ? readdirSync(NUEVOS) : []) {
  const spec = join(NUEVOS, d, "spec.json");
  if (existsSync(spec)) originalsDirs.set(JSON.parse(readFileSync(spec, "utf8")).slug, join(NUEVOS, d, "originales"));
}
for (const d of existsSync(join(ENTREGA, "arte-ia")) ? readdirSync(join(ENTREGA, "arte-ia")) : []) {
  if (!originalsDirs.has(d) && existsSync(join(ENTREGA, "arte-ia", d, "originales"))) originalsDirs.set(d, join(ENTREGA, "arte-ia", d, "originales"));
}
function psql(sql) {
  try {
    return execFileSync(PSQL, [...PG, "-At", "-c", sql], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    throw new Error("No se pudo leer la BD local de la tienda (psql 127.0.0.1:54340/carosaez): hace falta para exportar una foto que no está en originales.");
  }
}
/** Exporta (solo lectura) una imagen de la tienda desde la BD local y la deja en originales/tienda/. */
function fromStore(key) {
  if (!/^[\w./-]+$/.test(key)) throw new Error(`object_key inesperado: ${key}`);
  const dest = join(ORIG, "tienda", basename(key));
  if (existsSync(dest)) return dest;
  const b64 = psql(`select encode(content,'base64') from store.media_files where object_key='${key}'`).replace(/\s+/g, "");
  if (!b64) throw new Error(`La BD local no tiene ${key}.`);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, Buffer.from(b64, "base64"));
  return dest;
}
/** Foto principal del producto (la de campaign.json): el PNG original si existe, si no el AVIF de la tienda. */
function productPhoto(p) {
  const key = String(p.image ?? "").replace(/^media:/, "");
  const m = basename(key).match(new RegExp(`^${p.slug}-(\\d\\d)-(.+)-[0-9a-f]{8}\\.avif$`));
  const dir = originalsDirs.get(p.slug);
  if (m && dir) for (const f of [`${m[2]}.png`, `${m[1]}-${m[2]}.png`]) if (existsSync(join(dir, f))) return join(dir, f);
  return fromStore(key);
}
/** Foto aprobada del producto dentro de su caja de regalo (galería de la tienda). */
function giftBoxPhoto(p) {
  const dir = originalsDirs.get(p.slug);
  if (dir && existsSync(join(dir, "caja-nueva-v1.png"))) return join(dir, "caja-nueva-v1.png");
  const key = psql(`select object_key from store.media_files where object_key like 'products/%/${p.slug.replace(/[^\w-]/g, "")}-%caja-nueva%' order by 1 limit 1`).trim();
  if (!key) throw new Error(`Sin foto en caja de regalo para ${p.slug}.`);
  return fromStore(key);
}
/** Escena generada y aprobada (seleccion.json), si existe y la joya que muestra sigue con stock. */
const SCENE_PRODUCT = "kit-aleteo";
const approved = (shot) => (selBF[shot] && existsSync(join(ORIG, `${selBF[shot]}.png`)) && inStock.some((p) => p.slug === SCENE_PRODUCT) ? join(ORIG, `${selBF[shot]}.png`) : null);

/* ---------- piezas base (misma línea que instagram-compose.mjs) ---------- */
const STAR = (cls = "", color = "currentColor") =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="${color}"><path d="M12 0C12.8 7 17 11.2 24 12C17 12.8 12.8 17 12 24C11.2 17 7 12.8 0 12C7 11.2 11.2 7 12 0Z"/></svg>`;
const em = (t) => t.replace(/\*([^*]+)\*/g, "<em>$1</em>");
const url = (f) => pathToFileURL(f).href;
const slugify = (t) => t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** "Aros Hilo de Estrellas" → Aros <em>Hilo de Estrellas</em> */
const fancy = (name) => { const [first, ...rest] = name.split(" "); return rest.length ? `${first} <em>${rest.join(" ")}</em>` : name; };
const wordmark = (size, color, accent = C.gold) => `
  <div class="wm" style="font-size:${size}px;color:${color}">
    <span class="wm-name">Caro Sáez</span>
    <span class="wm-rule" style="color:${accent}"><i></i>${STAR("", accent)}<i></i></span>
    <span class="wm-joyas">JOYAS</span>
  </div>`;
/* Iconos de línea fina (lucide: shopping-bag, gift, truck). */
const ICON = {
  bag: `<path d="M16 10a4 4 0 0 1-8 0"/><path d="M3.103 6.034h17.794"/><path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z"/>`,
  gift: `<path d="M12 7v14"/><path d="M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"/><path d="M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5"/><rect x="3" y="7" width="18" height="4" rx="1"/>`,
  truck: `<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>`,
};
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;

const BASE = `
@font-face{font-family:"Playfair";font-weight:400;src:url("${url(join(FONTS, "PlayfairDisplay-Regular.ttf"))}")}
@font-face{font-family:"Playfair";font-weight:400;font-style:italic;src:url("${url(join(FONTS, "PlayfairDisplay-Italic.ttf"))}")}
@font-face{font-family:"Mont";font-weight:400;src:url("${url(join(FONTS, "Montserrat-Regular.ttf"))}")}
@font-face{font-family:"Mont";font-weight:500;src:url("${url(join(FONTS, "Montserrat-Medium.ttf"))}")}
@font-face{font-family:"Mont";font-weight:600;src:url("${url(join(FONTS, "Montserrat-SemiBold.ttf"))}")}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden}
body{font-family:"Mont",sans-serif;background:${N.night};color:${C.ivory};-webkit-font-smoothing:antialiased;font-variant-numeric:lining-nums}
.abs{position:absolute}
.serif{font-family:"Playfair",serif}
em{font-style:italic}
s{text-decoration:line-through;text-decoration-thickness:1px}
.eyebrow{font-family:"Mont";font-weight:500;letter-spacing:.34em;text-transform:uppercase}
.wm{display:inline-flex;flex-direction:column;align-items:center;line-height:1}
.wm-name{font-family:"Playfair";letter-spacing:-.03em;white-space:nowrap}
.wm-rule{display:flex;align-items:center;gap:.22em;width:78%;margin-top:.16em}
.wm-rule i{flex:1;height:1px;background:currentColor;opacity:.7}
.wm-rule svg{width:.22em;height:.22em}
.wm-joyas{font-family:"Mont";font-weight:500;font-size:.2em;letter-spacing:.62em;padding-left:.62em;margin-top:.18em}
svg{display:block}
.night{inset:0;background:radial-gradient(130% 75% at 50% 24%,${N.warm} 0%,${N.night} 56%,${N.deep} 100%)}
.rule{display:flex;align-items:center;gap:20px;color:${C.gold}}
.rule i{flex:1;height:1px;background:${C.gold};opacity:.65}
.rule svg{width:16px;height:16px}
.halo{left:50%;transform:translateX(-50%);width:640px;height:300px;background:radial-gradient(closest-side,rgba(${N.rgb},.4),rgba(${N.rgb},0))}
.pct{display:inline-flex;align-items:center;justify-content:center;font-family:"Playfair";color:${C.goldLight};border:1px solid ${C.gold};border-radius:2px;background:rgba(${N.rgb},.86);line-height:1;white-space:nowrap}
.date{display:inline-block;border:1px solid rgba(228,210,166,.6);color:${C.ivory};border-radius:2px;white-space:nowrap}
`;
function page(w, h, css, body) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE}body{width:${w}px;height:${h}px;position:relative}${css}</style></head><body>${body}</body></html>`;
}
/** El claim en grande: "Toda la tienda" · hasta 30% de descuento (si el texto cambia de forma, va en una línea). */
function claimBlock() {
  if (!claimParts) return `<div class="claim plain">${claim}</div>`;
  const [, lead, upTo, num, tail] = claimParts;
  return `<div class="eyebrow lead">${lead}</div><div class="claim"><span class="s">${upTo}</span><span class="n">${num}%</span><span class="s">${tail}</span></div>`;
}

/* ---------- FEED 1080×1350 ---------- */
function feedAnuncio() {
  return page(1080, 1350, `
    .f1{inset:34px;border:1px solid ${C.gold};opacity:.7}.f2{inset:48px;border:1px solid ${C.gold};opacity:.25}
    .top{top:112px;left:0;right:0;display:flex;justify-content:center}
    .mid{left:0;right:0;top:268px;display:flex;flex-direction:column;align-items:center;text-align:center}
    h1{font-family:"Playfair";font-weight:400;font-size:216px;line-height:.9;letter-spacing:-.035em;color:${C.ivory}}
    h1 em{display:block;color:${C.goldLight};letter-spacing:-.02em}
    .rule{width:400px;margin-top:56px}
    .lead{margin-top:48px;font-size:22px;color:${C.goldLight};padding-left:.34em}
    .claim{display:flex;align-items:baseline;justify-content:center;gap:24px;margin-top:2px;font-family:"Playfair";color:${C.ivory}}
    .claim .s{font-style:italic;font-size:52px}
    .claim .n{font-size:172px;line-height:1.08;letter-spacing:-.03em;color:${C.goldLight}}
    .claim.plain{font-size:60px;margin-top:40px;max-width:820px}
    .date{margin-top:28px;font-size:19px;padding:18px 30px 18px 36px}
    .legal{left:112px;right:112px;bottom:86px;text-align:center;font-size:16px;line-height:1.6;letter-spacing:.02em;color:rgba(250,247,242,.66);text-wrap:balance}
    .s1{left:150px;top:306px;width:26px;height:26px;color:${C.gold}}.s2{right:150px;top:596px;width:18px;height:18px;color:${C.gold}}.s3{left:128px;top:742px;width:14px;height:14px;color:${C.gold};opacity:.8}
  `, `<div class="abs night"></div><div class="abs f1"></div><div class="abs f2"></div>
    <div class="abs top">${wordmark(58, C.ivory, C.goldLight)}</div>
    <div class="abs s1">${STAR()}</div><div class="abs s2">${STAR()}</div><div class="abs s3">${STAR()}</div>
    <div class="abs mid"><h1>${nameTitle}</h1><div class="rule"><i></i>${STAR()}<i></i></div>${claimBlock()}<div class="eyebrow date">${until}</div></div>
    <div class="abs legal">${LEGAL}</div>`);
}

const xmasTitle = em(FACTS.xmas.replace(/(regalos de Navidad)/, "*$1*")); // Adelanta tus <em>regalos de Navidad</em>
function giftKits() {
  return giftSet.map((p) => `<div class="kit"><div class="kn">${p.name}</div><div class="kp"><b>${clp(p.salePrice)}</b><s>${clp(p.listPrice)}</s></div>${giftSame ? "" : `<div class="kt">${off(p)}</div>`}</div>`).join("");
}
function feedRegalos(img, focus = "50% 50%") {
  return page(1080, 1350, `
    .ph{inset:0;background:url("${url(img)}") ${focus}/cover}
    .shade{inset:0;background:linear-gradient(180deg,rgba(${N.rgb},.5) 0%,rgba(${N.rgb},0) 16%,rgba(${N.rgb},0) 60%,rgba(${N.rgb},.86) 71%,rgba(${N.rgb},.96) 82%,rgba(${N.rgb},.98) 100%)}
    .frame{inset:34px;border:1px solid rgba(228,210,166,.5)}
    .top{top:76px;left:0;right:0;display:flex;justify-content:center}
    .pct{right:76px;top:76px;font-size:54px;padding:15px 20px 19px}
    .txt{left:80px;right:80px;top:944px}
    .eb{color:${C.goldLight};font-size:18px;display:flex;align-items:center;gap:16px}
    .eb svg{width:14px;height:14px}
    h1{font-family:"Playfair";font-weight:400;font-size:63px;line-height:1.1;letter-spacing:-.02em;color:${C.ivory};margin-top:12px;white-space:nowrap}
    h1 em{color:${C.goldLight}}
    .kits{left:80px;right:80px;top:1084px;display:flex;border-top:1px solid rgba(228,210,166,.38);padding-top:22px}
    .kit{flex:1;padding-left:26px;border-left:1px solid rgba(228,210,166,.26)}
    .kit:first-child{padding-left:0;border-left:0}
    .kn{font-family:"Playfair";font-style:italic;font-size:27px;color:${C.goldLight};white-space:nowrap}
    .kp{display:flex;align-items:baseline;gap:12px;margin-top:4px}
    .kp b{font-family:"Playfair";font-weight:400;font-size:42px;letter-spacing:-.01em;color:${C.ivory}}
    .kp s{font-size:20px;color:rgba(250,247,242,.62)}
    .kt{margin-top:4px;font-size:15px;font-weight:600;letter-spacing:.08em;color:${C.goldLight}}
    .foot{left:0;right:0;bottom:70px;text-align:center;font-size:15px;color:rgba(250,247,242,.74)}
    .foot span{color:${C.gold};margin:0 14px;letter-spacing:0}
  `, `<div class="abs ph"></div><div class="abs shade"></div><div class="abs halo" style="top:-22px"></div><div class="abs frame"></div>
    <div class="abs top">${wordmark(58, C.ivory, C.goldLight)}</div>
    ${giftSame ? `<div class="abs pct">${off(giftSet[0])}</div>` : ""}
    <div class="abs txt"><div class="eyebrow eb">${STAR("", C.gold)}${campaign.name} · ${giftLabel}</div><h1>${xmasTitle}</h1></div>
    <div class="abs kits">${giftKits()}</div>
    <div class="abs eyebrow foot">${until}<span>✦</span>carosaez.cl</div>`);
}

const FOCUS = { "aros-hilo-de-estrellas": "50% 42%" }; // encuadre de la foto dentro de la ventana (dirección de arte, no precios)
function feedProducto(p, img, i, total) {
  const size = p.name.length <= 18 ? 64 : p.name.length <= 24 ? 58 : 52;
  return page(1080, 1350, `
    .win{left:70px;top:70px;width:940px;height:880px;background:url("${url(img)}") ${FOCUS[p.slug] ?? "50% 50%"}/cover;border-radius:2px}
    .edge{left:70px;top:70px;width:940px;height:880px;border:1px solid rgba(228,210,166,.35);border-radius:2px}
    .pct{right:98px;top:98px;font-size:58px;padding:16px 22px 20px}
    .cap{left:70px;right:70px;top:990px}
    .cat{color:${C.goldLight};font-size:18px;display:flex;align-items:center;gap:14px}
    .cat svg{width:14px;height:14px}
    .cat b{margin-left:auto;font-weight:500;color:rgba(250,247,242,.55);letter-spacing:.3em}
    h1{font-family:"Playfair";font-weight:400;font-size:${size}px;line-height:1.1;letter-spacing:-.02em;color:${C.ivory};margin-top:16px;white-space:nowrap}
    h1 em{color:${C.goldLight};padding-left:.05em}
    .line{left:70px;right:70px;top:1128px;height:1px;background:rgba(228,210,166,.3)}
    .price{left:70px;top:1150px;display:flex;align-items:baseline;gap:22px}
    .price b{font-family:"Playfair";font-weight:400;font-size:84px;line-height:1;letter-spacing:-.02em;color:${C.goldLight}}
    .price s{font-size:30px;color:rgba(250,247,242,.6)}
    .until{left:70px;top:1262px;font-size:15px;color:rgba(250,247,242,.66);letter-spacing:.3em}
    .wmx{right:70px;top:1156px}
    .url{right:70px;top:1262px;font-size:15px;color:rgba(250,247,242,.66);letter-spacing:.38em}
  `, `<div class="abs night"></div><div class="abs win"></div><div class="abs edge"></div>
    <div class="abs pct">${off(p)}</div>
    <div class="abs cap"><div class="eyebrow cat">${STAR("", C.gold)}${campaign.name}<b>${i} / ${total}</b></div><h1>${fancy(p.name)}</h1></div>
    <div class="abs line"></div>
    <div class="abs price"><b>${clp(p.salePrice)}</b><s>${clp(p.listPrice)}</s></div>
    <div class="abs eyebrow until">${until}</div>
    <div class="abs wmx">${wordmark(44, C.ivory, C.goldLight)}</div>
    <div class="abs eyebrow url">carosaez.cl</div>`);
}

const STEPS = [
  ["bag", "El descuento se aplica *solo*", "Ya está en tu bolsa, sin códigos."],
  ["gift", "Cada joya llega en su *caja de regalo*", "Lista para regalar."],
  ["truck", "Envío a *todo Chile*", "Compra en carosaez.cl"],
];
function feedComoFunciona() {
  return page(1080, 1350, `
    .f1{inset:34px;border:1px solid ${C.gold};opacity:.7}.f2{inset:48px;border:1px solid ${C.gold};opacity:.25}
    .top{top:112px;left:0;right:0;display:flex;justify-content:center}
    .head{left:0;right:0;top:258px;text-align:center}
    .eb{color:${C.goldLight};font-size:19px;display:flex;align-items:center;justify-content:center;gap:16px}
    .eb svg{width:15px;height:15px}
    h1{font-family:"Playfair";font-weight:400;font-size:96px;line-height:1.05;letter-spacing:-.02em;color:${C.ivory};margin-top:20px}
    h1 em{color:${C.goldLight}}
    .steps{left:128px;right:128px;top:498px}
    .step{display:flex;align-items:center;gap:40px;padding:46px 0;border-top:1px solid rgba(228,210,166,.3)}
    .step:last-child{border-bottom:1px solid rgba(228,210,166,.3)}
    .ic{flex:none;width:104px;height:104px;border:1px solid rgba(201,169,100,.6);border-radius:50%;display:flex;align-items:center;justify-content:center;color:${C.goldLight}}
    .ic svg{width:46px;height:46px}
    .st{font-family:"Playfair";font-size:42px;line-height:1.12;letter-spacing:-.01em;color:${C.ivory}}
    .st em{color:${C.goldLight}}
    .sd{margin-top:10px;font-size:21px;letter-spacing:.03em;color:rgba(250,247,242,.7)}
    .foot{left:0;right:0;bottom:98px;text-align:center}
    .date{font-size:18px;padding:17px 28px 17px 34px}
  `, `<div class="abs night"></div><div class="abs f1"></div><div class="abs f2"></div>
    <div class="abs top">${wordmark(58, C.ivory, C.goldLight)}</div>
    <div class="abs head"><div class="eyebrow eb">${STAR("", C.gold)}${campaign.name} · Cómo funciona${STAR("", C.gold)}</div><h1>Así de <em>simple</em></h1></div>
    <div class="abs steps">${STEPS.map(([ic, t, d]) => `<div class="step"><div class="ic">${icon(ic)}</div><div><div class="st">${em(t)}</div><div class="sd">${d}</div></div></div>`).join("")}</div>
    <div class="abs foot"><span class="eyebrow date">${until}</span></div>`);
}

function feedUltimosDias(img, focus = "50% 30%") {
  return page(1080, 1350, `
    .ph{inset:0;background:url("${url(img)}") ${focus}/cover}
    .shade{inset:0;background:linear-gradient(180deg,rgba(${N.rgb},.5) 0%,rgba(${N.rgb},.08) 22%,rgba(${N.rgb},.08) 52%,rgba(${N.rgb},.76) 68%,rgba(${N.rgb},.95) 100%)}
    .frame{inset:34px;border:1px solid rgba(228,210,166,.5)}
    .top{top:76px;left:0;right:0;display:flex;justify-content:center}
    .txt{left:92px;right:150px;bottom:104px}
    .eb{color:${C.goldLight};font-size:20px;display:flex;align-items:center;gap:16px}
    .eb svg{width:15px;height:15px}
    h1{font-family:"Playfair";font-weight:400;font-size:148px;line-height:1;letter-spacing:-.025em;color:${C.ivory};margin-top:14px}
    h1 em{color:${C.goldLight}}
    .cl{font-family:"Playfair";font-style:italic;font-size:38px;color:${C.ivory};margin-top:20px}
    .date{margin-top:30px;font-size:18px;padding:17px 28px 17px 34px}
    .url{right:70px;bottom:104px;color:rgba(255,253,249,.82);font-size:18px;writing-mode:vertical-rl;letter-spacing:.4em}
  `, `<div class="abs ph"></div><div class="abs shade"></div><div class="abs halo" style="top:-22px"></div><div class="abs frame"></div>
    <div class="abs top">${wordmark(58, C.ivory, C.goldLight)}</div>
    <div class="abs txt"><div class="eyebrow eb">${STAR("", C.gold)}${campaign.name}</div><h1>Últimos <em>días</em></h1><div class="cl">${claim}</div><div class="eyebrow date">${until}</div></div>
    <div class="abs eyebrow url">carosaez.cl</div>`);
}

/* ---------- HISTORIAS 1080×1920 (texto entre y=250 y y=1580: arriba va la interfaz, abajo el sticker de enlace) ---------- */
function storyAnuncio() {
  return page(1080, 1920, `
    .top{top:268px;left:0;right:0;display:flex;justify-content:center}
    .mid{left:0;right:0;top:468px;display:flex;flex-direction:column;align-items:center;text-align:center}
    h1{font-family:"Playfair";font-weight:400;font-size:250px;line-height:.9;letter-spacing:-.035em;color:${C.ivory}}
    h1 em{display:block;color:${C.goldLight};letter-spacing:-.02em}
    .rule{width:440px;margin-top:60px}
    .lead{margin-top:50px;font-size:25px;color:${C.goldLight};padding-left:.34em}
    .claim{display:flex;align-items:baseline;justify-content:center;gap:26px;margin-top:4px;font-family:"Playfair";color:${C.ivory}}
    .claim .s{font-style:italic;font-size:58px}
    .claim .n{font-size:200px;line-height:1.08;letter-spacing:-.03em;color:${C.goldLight}}
    .claim.plain{font-size:66px;margin-top:44px;max-width:860px}
    .date{margin-top:22px;font-size:21px;padding:20px 32px 20px 39px}
    .legal{left:120px;right:120px;top:1490px;text-align:center;font-size:17.5px;line-height:1.55;letter-spacing:.02em;color:rgba(250,247,242,.66);text-wrap:balance}
    .s1{left:132px;top:520px;width:30px;height:30px;color:${C.gold}}.s2{right:128px;top:880px;width:20px;height:20px;color:${C.gold}}.s3{left:118px;top:1050px;width:16px;height:16px;color:${C.gold};opacity:.8}
  `, `<div class="abs night"></div>
    <div class="abs top">${wordmark(64, C.ivory, C.goldLight)}</div>
    <div class="abs s1">${STAR()}</div><div class="abs s2">${STAR()}</div><div class="abs s3">${STAR()}</div>
    <div class="abs mid"><h1>${nameTitle}</h1><div class="rule"><i></i>${STAR()}<i></i></div>${claimBlock()}<div class="eyebrow date">${until}</div></div>
    <div class="abs legal">${LEGAL}</div>`);
}

function storyRegalos(img, photo = "top:-60px;height:1920px;background-position:50% 50%") {
  return page(1080, 1920, `
    .ph{left:0;right:0;${photo};background-image:url("${url(img)}");background-size:cover;background-repeat:no-repeat}
    .shade{inset:0;background:linear-gradient(180deg,rgba(${N.rgb},.62) 0%,rgba(${N.rgb},.14) 17%,rgba(${N.rgb},0) 24%,rgba(${N.rgb},0) 60.5%,rgba(${N.rgb},.86) 66.5%,rgba(${N.rgb},.97) 74%,rgba(${N.rgb},.98) 100%)}
    .top{top:252px;left:0;right:0;display:flex;justify-content:center}
    .pct{right:70px;top:252px;font-size:54px;padding:15px 20px 19px}
    .blk{left:70px;right:70px;top:1244px}
    .eb{color:${C.goldLight};font-size:21px;display:flex;align-items:center;gap:16px}
    .eb svg{width:15px;height:15px}
    h1{font-family:"Playfair";font-weight:400;font-size:65px;line-height:1.1;letter-spacing:-.02em;color:${C.ivory};margin-top:12px;white-space:nowrap}
    h1 em{color:${C.goldLight}}
    .kits{display:flex;margin-top:22px;border-top:1px solid rgba(228,210,166,.38);padding-top:18px}
    .kit{flex:1;padding-left:26px;border-left:1px solid rgba(228,210,166,.26)}
    .kit:first-child{padding-left:0;border-left:0}
    .kn{font-family:"Playfair";font-style:italic;font-size:28px;color:${C.goldLight};white-space:nowrap}
    .kp{display:flex;align-items:baseline;gap:12px;margin-top:4px}
    .kp b{font-family:"Playfair";font-weight:400;font-size:44px;letter-spacing:-.01em;color:${C.ivory}}
    .kp s{font-size:21px;color:rgba(250,247,242,.62)}
    .kt{margin-top:2px;font-size:16px;font-weight:600;letter-spacing:.08em;color:${C.goldLight}}
    .foot{left:0;right:0;top:1542px;text-align:center;font-size:17px;color:rgba(250,247,242,.78)}
    .foot span{color:${C.gold};margin:0 14px;letter-spacing:0}
  `, `<div class="abs night"></div><div class="abs ph"></div><div class="abs shade"></div><div class="abs halo" style="top:154px"></div>
    <div class="abs top">${wordmark(64, C.ivory, C.goldLight)}</div>
    ${giftSame ? `<div class="abs pct">${off(giftSet[0])}</div>` : ""}
    <div class="abs blk"><div class="eyebrow eb">${STAR("", C.gold)}${campaign.name} · ${giftLabel}</div><h1>${xmasTitle}</h1>
      <div class="kits">${giftKits()}</div></div>
    <div class="abs eyebrow foot">${until}<span>✦</span>carosaez.cl</div>`);
}

function storyProducto(p, img) {
  const size = p.name.length <= 18 ? 100 : p.name.length <= 24 ? 84 : 66;
  return page(1080, 1920, `
    .ph{inset:0;background:url("${url(img)}") 50% 100%/112% auto no-repeat}
    .shade{inset:0;background:linear-gradient(180deg,rgba(${N.rgb},.5) 0%,rgba(${N.rgb},.06) 20%,rgba(${N.rgb},.06) 58.5%,rgba(${N.rgb},.66) 66%,rgba(${N.rgb},.94) 75%,rgba(${N.rgb},.98) 100%)}
    .top{top:268px;left:0;right:0;display:flex;justify-content:center}
    .blk{left:60px;right:60px;top:1222px;text-align:center;display:flex;flex-direction:column;align-items:center}
    .eb{color:${C.goldLight};font-size:23px;display:flex;align-items:center;gap:18px}
    .eb svg{width:16px;height:16px}
    h1{font-family:"Playfair";font-weight:400;font-size:${size}px;line-height:1.1;letter-spacing:-.02em;color:${C.ivory};margin-top:20px;white-space:nowrap}
    h1 em{color:${C.goldLight};padding-left:.05em}
    .price{display:flex;align-items:center;gap:28px;margin-top:22px}
    .price s{font-size:32px;color:rgba(250,247,242,.62)}
    .price b{font-family:"Playfair";font-weight:400;font-size:100px;line-height:1;letter-spacing:-.02em;color:${C.ivory}}
    .pct{font-size:46px;padding:12px 18px 16px}
    .foot{margin-top:34px;font-size:18px;color:rgba(250,247,242,.78)}
    .foot span{color:${C.gold};margin:0 14px;letter-spacing:0}
  `, `<div class="abs ph"></div><div class="abs shade"></div><div class="abs halo" style="top:170px"></div>
    <div class="abs top">${wordmark(64, C.ivory, C.goldLight)}</div>
    <div class="abs blk"><div class="eyebrow eb">${STAR("", C.gold)}${campaign.name}${STAR("", C.gold)}</div><h1>${fancy(p.name)}</h1>
      <div class="price"><s>${clp(p.listPrice)}</s><b>${clp(p.salePrice)}</b><span class="pct">${off(p)}</span></div>
      <div class="eyebrow foot">${until}<span>✦</span>carosaez.cl</div></div>`);
}

function storyUltimosDias(img) {
  return page(1080, 1920, `
    .ph{inset:0;background:url("${url(img)}") 50% 80%/112% auto no-repeat}
    .shade{inset:0;background:linear-gradient(180deg,rgba(${N.rgb},.6) 0%,rgba(${N.rgb},.46) 13%,rgba(${N.rgb},.4) 20%,rgba(${N.rgb},.06) 30%,rgba(${N.rgb},.06) 46%,rgba(${N.rgb},.62) 60%,rgba(${N.rgb},.93) 72%,rgba(${N.rgb},.98) 100%)}
    .top{top:268px;left:0;right:0;display:flex;justify-content:center}
    .blk{left:60px;right:60px;top:1188px;text-align:center;display:flex;flex-direction:column;align-items:center}
    .eb{color:${C.goldLight};font-size:23px;display:flex;align-items:center;gap:18px}
    .eb svg{width:16px;height:16px}
    h1{font-family:"Playfair";font-weight:400;font-size:160px;line-height:1;letter-spacing:-.025em;color:${C.ivory};margin-top:16px;white-space:nowrap}
    h1 em{color:${C.goldLight}}
    .cl{font-family:"Playfair";font-style:italic;font-size:44px;color:${C.ivory};margin-top:18px}
    .date{margin-top:30px;font-size:21px;padding:19px 32px 19px 39px}
  `, `<div class="abs ph"></div><div class="abs shade"></div><div class="abs halo" style="top:170px"></div>
    <div class="abs top">${wordmark(64, C.ivory, C.goldLight)}</div>
    <div class="abs blk"><div class="eyebrow eb">${STAR("", C.gold)}${campaign.name}${STAR("", C.gold)}</div><h1>Últimos <em>días</em></h1><div class="cl">${claim}</div><div class="eyebrow date">${until}</div></div>`);
}

/* ---------- textos para publicar ---------- */
function textos(files) {
  const line = (p) => `· ${p.name}: ${clp(p.salePrice)} (antes ${clp(p.listPrice)}, ${off(p)})`;
  const base = `${FACTS.auto}. ${FACTS.gift} y enviamos a todo Chile.`;
  return `# @carosaez.cl — ${campaign.name}: textos para publicar

Campaña: **${campaign.name} · ${claim}**, ${until.toLowerCase()}. Todos los textos son sugerencias editables. Enlace en la bio: https://carosaez.cl
Este archivo y las imágenes se generan desde la tabla de la campaña con \`node scripts/branding/instagram-black-friday.mjs\`: si cambia un precio o un porcentaje, se vuelve a correr y se actualiza todo (si editas un texto a mano, guarda tu versión con otro nombre).

## Feed (5 publicaciones, en este orden)

**01 · Anuncio** — \`feed/${files.f01}\`
${campaign.name} en Caro Sáez Joyas ✦
${claim}, ${until.toLowerCase()}.
${base}
${FACTS.xmas} en carosaez.cl (link en la bio).
${LEGAL}
#blackfridaychile #joyasenchile #carosaezjoyas

**02 · Regalos de Navidad** — \`feed/${files.f02}\`
${FACTS.xmas} ✦
${giftAreKits ? "Nuestros kits de aros" : "Estas joyas"} están ${giftSame ? `con ${giftSet[0].percent}% de descuento` : "con descuento"} este ${campaign.name}:
${giftSet.map(line).join("\n")}
${FACTS.gift}, así que solo te queda elegir para quién es.
${until}, en carosaez.cl (link en la bio).
#regalosdenavidad #ideasderegalo #carosaezjoyas

**03 a 07 · Carrusel de joyas** — \`feed/${files.carousel[0]}\` … \`${files.carousel.at(-1)}\` (una sola publicación con las ${carousel.length} imágenes, en ese orden)
${carousel.length} joyas para partir tu ${campaign.name} ✦ Desliza para verlas.
${carousel.map(line).join("\n")}
${FACTS.auto}.
${until} o hasta agotar stock, en carosaez.cl (link en la bio).
#blackfridaychile #joyasdelicadas #carosaezjoyas

**08 · Cómo funciona** — \`feed/${files.f08}\`
Así de simple es nuestro ${campaign.name} ✦
1. ${FACTS.auto}.
2. ${FACTS.gift}.
3. ${FACTS.ship}.
${claim}, ${until.toLowerCase()}. Te esperamos en carosaez.cl (link en la bio).
#blackfridaychile #regalosparamujer #carosaezjoyas

**09 · Últimos días** — \`feed/${files.f09}\`
Últimos días de ${campaign.name} ✦
${claim}, ${until.toLowerCase()}.
${base}
Si ya elegiste tus regalos de Navidad, este es el momento: carosaez.cl (link en la bio).
${LEGAL}
#blackfridaychile #regalosdenavidad #carosaezjoyas

## Historias (4)

- \`historias/${files.s01}\` — anuncio. Sticker de enlace a carosaez.cl
- \`historias/${files.s02}\` — regalos de Navidad (${giftSet.map((p) => p.name).join(", ")}). Sticker de enlace a carosaez.cl
- \`historias/${files.s03}\` — joya destacada: ${files.highlight.name}, ${clp(files.highlight.salePrice)} (antes ${clp(files.highlight.listPrice)}). Sticker de enlace a carosaez.cl/joyas/${files.highlight.slug}
- \`historias/${files.s09}\` — últimos días. Sticker de enlace a carosaez.cl

En todas, el texto deja libre la parte de abajo: ahí va el **sticker de enlace** de Instagram.

## Calendario sugerido (lunes 30 de noviembre a domingo 6 de diciembre de ${endYear})

| Día | Feed | Historias |
| --- | --- | --- |
| Lunes 30 nov | 01 · Anuncio | Historia del anuncio |
| Martes 1 dic | 02 · Regalos de Navidad | Historia de regalos |
| Miércoles 2 dic | 03 a 07 · Carrusel de joyas | Historia de la joya destacada |
| Jueves 3 dic | — | Comparte el carrusel en tu historia |
| Viernes 4 dic | 08 · Cómo funciona | Historia de regalos (otra vez) |
| Sábado 5 dic | 09 · Últimos días | Historia de últimos días |
| Domingo 6 dic | — | Historia de últimos días (otra vez) y comparte el anuncio |

Horario sugerido: tarde-noche (entre 19:00 y 21:30). Deja el 01 fijado arriba del perfil durante la semana y quítalo cuando termine la campaña.
`;
}

/* ---------- escenas de regalo con Gemini (solo con --generate) ---------- */
async function generate() {
  const tag = opt("tag", "v1");
  const model = opt("model");
  const shots = (opt("shots") || "regalo-feed,regalo-story").split(",").map((s) => s.trim()).filter(Boolean);
  const kit = inStock.find((p) => p.slug === SCENE_PRODUCT);
  if (!kit) throw new Error(`${SCENE_PRODUCT} no tiene stock: la escena de regalo muestra esa joya, no se genera.`);
  const dir = originalsDirs.get(kit.slug);
  const gallery = dir ? readJson(join(dir, "..", "gallery.json")) : [];
  const refFiles = (Array.isArray(gallery) ? gallery : []).map((g) => join(dir, "..", g.file)).filter((f) => /macro-detalle|principal|regalo/.test(f) && existsSync(f)).slice(0, 3);
  if (!refFiles.length) refFiles.push(productPhoto(kit));
  const spec = dir ? readJson(join(dir, "..", "spec.json")) : {};
  const toRef = async (file, edge = 1400) => ({ mimeType: "image/jpeg", data: await sharp(readFileSync(file)).rotate().resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer() });
  const ART = `
ART DIRECTION — "Caro Sáez Joyas", Chilean fine jewelry. Black Friday and Christmas gifting campaign: quiet luxury, dark, warm, intimate, elegant.
LOOK: a real photograph, not an illustration or CGI. Full-frame camera, 90mm macro lens, f/4, low-key lighting: one soft warm light from the upper left, like a window at dusk, deep soft shadows that keep detail, very subtle film grain.
PALETTE: deep espresso-brown, almost black, warm background and surface (dark walnut wood and dark brown linen); accents only in cream, ivory, champagne and soft gold. The jewelry and the cream box are the only bright elements.
CHRISTMAS, VERY SUBTLE: a loose champagne satin ribbon, one small natural fir sprig, and a few tiny warm golden fairy lights far out of focus in the dark background. Nothing else.
FORBIDDEN: any text, letters, numbers, logos, monograms, watermarks, labels, tags or printed patterns anywhere (the box, the ribbon and the paper are completely plain); cards or notes; hands or people; red, bright green, blue or neon colours; snow, Santa, baubles with patterns; extra jewelry; a cluttered scene.`.trim();
  const PIECE = `PIECE (reproduce exactly like the reference photographs, they are the source of truth; ignore their light travertine background): ${spec.description ? `"${spec.name}" — ` : ""}exactly SIX small stud earrings, that is THREE PAIRS of faceted crystal BUTTERFLIES, each butterfly a single faceted crystal held in a thin polished silver-tone setting: one pair champagne amber, one pair lilac, one pair clear ice-blue with iridescent reflections. Each butterfly is small (about 8 mm). The pairs lie side by side in three neat rows, all six clearly visible, razor sharp, correctly scaled. No other jewelry.`;
  const SCENE = `SCENE: an open, small, square, rigid jewelry gift box in plain cream with its lid resting behind it, lined with a little crumpled ivory tissue paper; the six butterfly studs rest on the tissue inside the box. The box sits on the dark surface; the champagne ribbon lies loosely untied next to it and the fir sprig rests at one side.`;
  const JOBS = {
    "regalo-feed": { aspect: "4:5", extra: [], text: `COMPOSITION: vertical 4:5 photograph seen from a three-quarter high angle. The open box is centred horizontally in the UPPER HALF of the frame and fills about 55% of the frame width, so the earrings are clearly readable. The LOWER 42% of the frame is only the dark, calm, softly out-of-focus surface with nothing on it (clean space for a title), and the top 12% is dark and calm too.` },
    "regalo-story": { aspect: "9:16", extra: [approved("regalo-feed")].filter(Boolean), text: `COMPOSITION: ${approved("regalo-feed") ? "recompose the approved photograph (the LAST reference image: keep the SAME box, the SAME earrings, the SAME ribbon, light and setting) as" : "compose"} a TALL VERTICAL 9:16 photograph that fills the entire frame edge to edge, seen from a three-quarter high angle. The camera is a little further back: the open box with its lid, the ribbon and the fir sprig are ALL entirely inside the band between 21% and 48% of the frame height, the box centred horizontally and about 55% of the frame width wide, earrings razor sharp. The top 18% is dark and calm (only the tiny out-of-focus lights), and EVERYTHING below the vertical middle of the frame is only the dark, calm, softly out-of-focus wooden surface with nothing on it. A pure photograph: no borders, no bars, no interface, no text of any kind.` },
  };
  const { generateImage } = args.includes("--dry") ? { generateImage: null } : await import("@/server/imagegen/gemini").catch(() => { throw new Error("Para --generate corre con: node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/branding/instagram-black-friday.mjs --generate"); });
  mkdirSync(ORIG, { recursive: true });
  let calls = 0;
  for (const shot of shots) {
    const job = JOBS[shot];
    if (!job) { console.error(`toma desconocida: ${shot} (hay: ${Object.keys(JOBS).join(", ")})`); continue; }
    const files = [...refFiles, ...job.extra];
    const prompt = ["Create ONE photorealistic professional still-life photograph.", `REFERENCE IMAGES: the first ${refFiles.length} are approved photographs of the real jewelry (source of truth for its design, colours and scale).${job.extra.length ? " The LAST image is the approved photograph of this exact scene." : ""}`, PIECE, SCENE, ART, job.text, "Output only the final image."].join("\n\n");
    if (args.includes("--dry")) { console.log(`\n=== ${shot} (${job.aspect}) refs: ${files.map((f) => basename(f)).join(", ")} ===\n${prompt}\n`); continue; }
    const name = `${shot}-${tag}`;
    calls++;
    console.log(`generando ${name} (llamada ${calls}) …`);
    try {
      const img = await generateImage({ prompt, aspectRatio: job.aspect, imageSize: "2K", references: await Promise.all(files.map((f) => toRef(f))), fallbackModels: [], ...(model ? { model } : {}) });
      writeFileSync(join(ORIG, `${name}.png`), img.data);
      await sharp(img.data).resize({ width: 900, withoutEnlargement: true }).jpeg({ quality: 80 }).toFile(join(ORIG, `${name}.jpg`));
      console.log(`  ok ${name} (${img.model}) → revisa originales/${name}.jpg y apruébala en seleccion.json`);
    } catch (e) {
      console.error(`  FALLÓ ${name}: ${e instanceof Error ? e.message : e}`);
    }
  }
  console.log(`llamadas a Gemini en esta corrida: ${calls}`);
}

/* ---------- render ---------- */
async function render(html, w, h, dest) {
  const name = basename(dest, ".jpg");
  const htmlPath = join(TMP, `${name}.html`);
  const shot = join(TMP, `${name}.png`);
  writeFileSync(htmlPath, html);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", `--window-size=${w},${h}`, "--virtual-time-budget=8000", `--screenshot=${shot}`, url(htmlPath)], { stdio: "ignore" });
  mkdirSync(dirname(dest), { recursive: true });
  const png = await sharp(shot).resize(w, h, { fit: "cover" }).png().toBuffer();
  writeFileSync(dest.replace(/\.jpg$/, ".png"), png);
  await sharp(png).jpeg({ quality: 94, mozjpeg: true }).toFile(dest);
  console.log("ok", dest.replace(homedir(), "~"));
}

if (args.includes("--generate")) {
  await generate();
} else {
  mkdirSync(TMP, { recursive: true });
  const want = (id) => !ids.length || ids.includes(id);
  const shown = []; // [pieza, producto] para verificar precios contra campaign.json
  const giftHero = pick([SCENE_PRODUCT], 1, giftSet)[0];
  const last = modelShot(["f02", "f03", "f07", "f10", "f06", "f05"], selFeed);
  const highlight = modelShot(["f03", "f07", "f10", "f06", "f05"], selStory);
  const lastStory = modelShot(["f07", "f10", "f06", "f05", "f03"], selStory, [highlight.id]);
  const files = {
    f01: "01-black-friday-anuncio.jpg", f02: "02-regalos-de-navidad.jpg",
    carousel: carousel.map((p, i) => `${String(i + 3).padStart(2, "0")}-carrusel-${i + 1}-${slugify(p.name)}.jpg`),
    f08: "08-como-funciona.jpg", f09: "09-ultimos-dias.jpg",
    s01: "01-historia-black-friday-anuncio.jpg", s02: "02-historia-regalos-de-navidad.jpg",
    s03: `03-historia-destacada-${slugify(highlight.product.name)}.jpg`, s09: "09-historia-ultimos-dias.jpg",
    highlight: highlight.product,
  };
  const stale = (dir, pattern, keep) => {
    for (const f of existsSync(dir) ? readdirSync(dir) : []) if (pattern.test(f) && !keep.includes(f.replace(/\.png$/, ".jpg"))) { rmSync(join(dir, f)); console.log("quitada (ya no va)", f); }
  };
  if (!only || only === "feed") {
    const F = join(OUT, "feed");
    if (!ids.length) stale(F, /^\d\d-carrusel-\d+-.+\.(jpg|png)$/, files.carousel);
    if (want("01")) await render(feedAnuncio(), 1080, 1350, join(F, files.f01));
    if (want("02")) { await render(feedRegalos(approved("regalo-feed") ?? giftBoxPhoto(giftHero)), 1080, 1350, join(F, files.f02)); giftSet.forEach((p) => shown.push([files.f02, p])); }
    for (const [i, p] of carousel.entries()) {
      if (!want(String(i + 3).padStart(2, "0"))) continue;
      await render(feedProducto(p, productPhoto(p), i + 1, carousel.length), 1080, 1350, join(F, files.carousel[i]));
      shown.push([files.carousel[i], p]);
    }
    if (want("08")) await render(feedComoFunciona(), 1080, 1350, join(F, files.f08));
    if (want("09")) await render(feedUltimosDias(last.file), 1080, 1350, join(F, files.f09));
  }
  if (!only || only === "story") {
    const S = join(OUT, "historias");
    if (!ids.length) stale(S, /^03-historia-destacada-.+\.(jpg|png)$/, [files.s03]);
    if (want("01")) await render(storyAnuncio(), 1080, 1920, join(S, files.s01));
    if (want("02")) {
      const scene = approved("regalo-story");
      await render(scene ? storyRegalos(scene) : storyRegalos(giftBoxPhoto(giftHero), "top:330px;height:1090px;background-position:50% 60%;-webkit-mask-image:linear-gradient(180deg,transparent 0%,#000 14%,#000 82%,transparent 100%)"), 1080, 1920, join(S, files.s02));
      giftSet.forEach((p) => shown.push([files.s02, p]));
    }
    if (want("03")) { await render(storyProducto(highlight.product, highlight.file), 1080, 1920, join(S, files.s03)); shown.push([files.s03, highlight.product]); }
    if (want("09")) await render(storyUltimosDias(lastStory.file), 1080, 1920, join(S, files.s09));
  }
  if (!only || only === "textos") {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, "textos-para-publicar-black-friday.md"), textos(files));
    console.log("ok", join(OUT, "textos-para-publicar-black-friday.md").replace(homedir(), "~"));
  }
  rmSync(TMP, { recursive: true, force: true });
  if (shown.length) {
    console.log("\nPrecios mostrados (de campaign.json):");
    for (const [file, p] of shown) console.log(`  ${file.padEnd(52)} ${p.name.padEnd(30)} ${clp(p.listPrice)} → ${clp(p.salePrice)}  ${off(p)}  stock ${p.stock}`);
    console.log(`  fotos con modelo: últimos días = ${last.id} (${last.product.name}); historia destacada = ${highlight.id}; historia últimos días = ${lastStory.id}`);
  }
}
