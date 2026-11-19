/**
 * Composición gráfica de @carosaez.cl: sobre las fotos aprobadas pone logo, titular y marco con la línea de la marca,
 * y arma las 3 piezas fijas y el avatar. Chrome headless → PNG exacto → JPG.
 *   node scripts/branding/instagram-compose.mjs [--only feed|story|fijas|avatar] [--ids f01,f02]
 * Lee   ~/Desktop/CaroSaez-Entrega/instagram/seleccion.json            { f01: "f01-feed-v1", ... }   (fotos de feed)
 *       ~/Desktop/CaroSaez-Entrega/instagram/seleccion-historias.json  { f01: "f01-story-v1", ... }  (fotos de historia)
 * Escribe feed/ (1080×1350), historias/ (1080×1920), fijas/ (1080×1350) y perfil/avatar.jpg (1080×1080).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ROOT = process.cwd();
const ENTREGA = join(homedir(), "Desktop/CaroSaez-Entrega");
const OUT = join(ENTREGA, "instagram");
const TMP = join(OUT, ".tmp");
const FONTS = join(ROOT, "src/assets/fonts");
const PHOTOS = join(ROOT, "src/assets/photos");
const args = process.argv.slice(2);
const opt = (n, d = "") => { const i = args.indexOf(`--${n}`); return i >= 0 ? (args[i + 1] ?? d) : d; };
const only = opt("only");
const ids = opt("ids").split(",").map((s) => s.trim()).filter(Boolean);

const C = { cream: "#faf7f2", ivory: "#fffdf9", sand: "#f3ebe1", beige: "#e8d9c9", blush: "#f2e4dc", gold: "#c9a964", goldLight: "#e4d2a6", goldDeep: "#a8873f", taupe: "#7a6e60", bronze: "#87674a", ink: "#3b322a" };

const COPY = {
  f01: ["Collar Corazón de Miel", "Luz de *miel*"],
  f02: ["Collar Latido Libre", "Latido *libre*"],
  f03: ["Aros Hilo de Estrellas", "Estrellas a *tu manera*"],
  f04: ["Aros Pradera", "Un verde que *enamora*"],
  f05: ["Aros Doble Corazón", "Un corazón que *abraza* a otro"],
  f06: ["Aros Estrella Polar", "Para guiar tu *brillo*"],
  f07: ["Aros Flor de Rocío", "Florece *cada día*"],
  f08: ["Collar Luz Solitaria", "Toda la luz en *una piedra*"],
  f09: ["Collar Querencias", "Tus *querencias*, contigo"],
  f10: ["Aros Vuelo de Escarcha", "Un *vuelo* de escarcha"],
};

const STAR = (cls = "", color = "currentColor") =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="${color}"><path d="M12 0C12.8 7 17 11.2 24 12C17 12.8 12.8 17 12 24C11.2 17 7 12.8 0 12C7 11.2 11.2 7 12 0Z"/></svg>`;
const em = (t) => t.replace(/\*([^*]+)\*/g, "<em>$1</em>");
const wordmark = (size, color, accent = C.gold) => `
  <div class="wm" style="font-size:${size}px;color:${color}">
    <span class="wm-name">Caro Sáez</span>
    <span class="wm-rule" style="color:${accent}"><i></i>${STAR("", accent)}<i></i></span>
    <span class="wm-joyas">JOYAS</span>
  </div>`;

const BASE = `
@font-face{font-family:"Playfair";font-weight:400;src:url("file://${FONTS}/PlayfairDisplay-Regular.ttf")}
@font-face{font-family:"Playfair";font-weight:400;font-style:italic;src:url("file://${FONTS}/PlayfairDisplay-Italic.ttf")}
@font-face{font-family:"Mont";font-weight:400;src:url("file://${FONTS}/Montserrat-Regular.ttf")}
@font-face{font-family:"Mont";font-weight:500;src:url("file://${FONTS}/Montserrat-Medium.ttf")}
@font-face{font-family:"Mont";font-weight:600;src:url("file://${FONTS}/Montserrat-SemiBold.ttf")}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden}
body{font-family:"Mont",sans-serif;background:${C.cream};color:${C.ink};-webkit-font-smoothing:antialiased}
.abs{position:absolute}
.serif{font-family:"Playfair",serif}
em{font-style:italic}
.eyebrow{font-family:"Mont";font-weight:500;letter-spacing:.34em;text-transform:uppercase}
.wm{display:inline-flex;flex-direction:column;align-items:center;line-height:1}
.wm-name{font-family:"Playfair";letter-spacing:-.03em;white-space:nowrap}
.wm-rule{display:flex;align-items:center;gap:.22em;width:78%;margin-top:.16em}
.wm-rule i{flex:1;height:1px;background:currentColor;opacity:.7}
.wm-rule svg{width:.22em;height:.22em}
.wm-joyas{font-family:"Mont";font-weight:500;font-size:.2em;letter-spacing:.62em;padding-left:.62em;margin-top:.18em}
svg{display:block}
`;

function page(w, h, css, body) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE}body{width:${w}px;height:${h}px;position:relative}${css}</style></head><body>${body}</body></html>`;
}

/* ---------- FEED ---------- */
function feedA(img, [name, headline]) {
  return page(1080, 1350, `
    .ph{inset:0;background:url("file://${img}") center/cover}
    .shade{inset:0;background:linear-gradient(180deg,rgba(40,30,22,.30) 0%,rgba(40,30,22,0) 22%,rgba(40,30,22,0) 46%,rgba(40,30,22,.78) 100%)}
    .frame{inset:34px;border:1px solid rgba(255,253,249,.55)}
    .top{top:76px;left:0;right:0;display:flex;justify-content:center}
    .txt{left:92px;right:92px;bottom:100px}
    .name{color:${C.goldLight};font-size:21px;display:flex;align-items:center;gap:16px}
    .name svg{width:16px;height:16px}
    h1{font-family:"Playfair";font-weight:400;font-size:84px;line-height:1.04;letter-spacing:-.02em;color:${C.ivory};margin-top:22px;max-width:820px}
    h1 em{color:${C.goldLight}}
    .url{right:92px;bottom:100px;color:rgba(255,253,249,.82);font-size:18px}
  `, `<div class="abs ph"></div><div class="abs shade"></div><div class="abs frame"></div>
    <div class="abs top">${wordmark(58, C.ivory, C.goldLight)}</div>
    <div class="abs txt"><div class="eyebrow name">${STAR("", C.gold)}${name}</div><h1>${em(headline)}</h1></div>
    <div class="abs eyebrow url" style="writing-mode:vertical-rl;right:70px;bottom:100px;top:auto;letter-spacing:.4em">carosaez.cl</div>`);
}

function feedB(img, [name, headline]) {
  return page(1080, 1350, `
    body{background:${C.cream}}
    .win{left:70px;top:70px;width:940px;height:1010px;background:url("file://${img}") center/cover;border-radius:2px}
    .line{left:70px;right:70px;top:1080px;height:1px;background:${C.beige}}
    .cap{left:70px;top:1120px;width:640px}
    .name{color:${C.bronze};font-size:18px;display:flex;align-items:center;gap:14px}
    .name svg{width:14px;height:14px;color:${C.gold}}
    h1{font-family:"Playfair";font-weight:400;font-size:56px;line-height:1.08;letter-spacing:-.02em;color:${C.ink};margin-top:16px}
    h1 em{color:${C.bronze}}
    .wmx{right:70px;top:1130px}
    .url{right:70px;top:1262px;font-size:15px;color:${C.taupe};letter-spacing:.38em}
    .tag{left:100px;top:100px;color:${C.ivory};font-size:15px;background:rgba(59,50,42,.42);padding:10px 16px;backdrop-filter:blur(6px)}
  `, `<div class="abs win"></div><div class="abs line"></div>
    <div class="abs cap"><div class="eyebrow name">${STAR("", C.gold)}${name}</div><h1>${em(headline)}</h1></div>
    <div class="abs wmx">${wordmark(44, C.bronze)}</div>
    <div class="abs eyebrow url">carosaez.cl</div>`);
}

/* ---------- HISTORIA ---------- */
function story(img, [name, headline]) {
  return page(1080, 1920, `
    .ph{inset:0;background:url("file://${img}") 50% 80%/112% auto no-repeat}
    .shade{inset:0;background:linear-gradient(180deg,rgba(40,30,22,.30) 0%,rgba(40,30,22,0) 18%,rgba(40,30,22,0) 54%,rgba(40,30,22,.5) 70%,rgba(40,30,22,.88) 83%,rgba(40,30,22,.97) 100%)}
    .top{top:250px;left:0;right:0;display:flex;justify-content:center}
    .blk{left:80px;right:80px;top:1340px;text-align:center;display:flex;flex-direction:column;align-items:center}
    .name{color:${C.goldLight};font-size:23px;display:flex;align-items:center;gap:18px}
    .name svg{width:16px;height:16px}
    h1{font-family:"Playfair";font-weight:400;font-size:100px;line-height:1.04;letter-spacing:-.02em;color:${C.ivory};margin-top:26px}
    h1 em{color:${C.goldLight}}
    .cta{margin-top:44px;border:1px solid rgba(255,253,249,.7);color:${C.ivory};font-size:19px;padding:20px 34px 20px 40px}
  `, `<div class="abs ph"></div><div class="abs shade"></div>
    <div class="abs top">${wordmark(64, C.ivory, C.goldLight)}</div>
    <div class="abs blk"><div class="eyebrow name">${STAR("", C.gold)}${name}${STAR("", C.gold)}</div><h1>${em(headline)}</h1><div class="eyebrow cta">carosaez.cl</div></div>`);
}

/* ---------- FIJAS ---------- */
function fija1() {
  const img = join(PHOTOS, "hero-portrait.jpg");
  return page(1080, 1350, `
    body{background:${C.cream}}
    .arch{left:190px;top:92px;width:700px;height:760px;border-radius:350px 350px 2px 2px;background:url("file://${img}") 50% 18%/cover}
    .ring{left:166px;top:68px;width:748px;height:808px;border-radius:374px 374px 2px 2px;border:1px solid ${C.gold};opacity:.7}
    .eb{left:0;right:0;top:38px;text-align:center;font-size:15px;color:${C.taupe}}
    .wmc{left:0;right:0;top:905px;display:flex;justify-content:center}
    .tagl{left:0;right:0;top:1180px;text-align:center;font-family:"Playfair";font-style:italic;font-size:38px;color:${C.ink}}
    .vals{left:0;right:0;top:1262px;text-align:center;font-size:14px;color:${C.taupe}}
    .vals span{margin:0 16px;color:${C.gold}}
    .s1{left:120px;top:210px;width:34px;height:34px;color:${C.gold}}.s2{right:118px;top:560px;width:22px;height:22px;color:${C.gold}}.s3{left:130px;top:690px;width:18px;height:18px;color:${C.gold}}
  `, `<div class="abs ring"></div><div class="abs arch"></div>
    <div class="abs eyebrow eb">Joyería fina · Chile</div>
    <div class="abs s1">${STAR()}</div><div class="abs s2">${STAR()}</div><div class="abs s3">${STAR()}</div>
    <div class="abs wmc">${wordmark(150, C.bronze)}</div>
    <div class="abs tagl">Joyas que te acompañan en todas tus historias.</div>
    <div class="abs eyebrow vals">Acero quirúrgico<span>✦</span>Plata 925<span>✦</span>Baño de oro 18k</div>`);
}

function fija2() {
  return page(1080, 1350, `
    body{background:${C.blush}}
    .f1{inset:44px;border:1px solid ${C.gold};opacity:.8}.f2{inset:60px;border:1px solid ${C.gold};opacity:.35}
    .eb{left:0;right:0;top:148px;text-align:center;font-size:17px;color:${C.bronze}}
    .q{left:120px;right:120px;top:300px;text-align:center;font-family:"Playfair";font-size:92px;line-height:1.12;letter-spacing:-.02em;color:${C.ink}}
    .q em{color:${C.bronze}}
    .st{left:0;right:0;top:1000px;display:flex;justify-content:center;gap:34px;align-items:center;color:${C.gold}}
    .st svg:nth-child(2){width:34px;height:34px}.st svg{width:16px;height:16px}
    .wmc{left:0;right:0;bottom:130px;display:flex;justify-content:center}
    .sp1{left:150px;top:230px;width:30px;height:30px;color:${C.gold}}.sp2{right:150px;top:880px;width:24px;height:24px;color:${C.gold}}.sp3{left:170px;top:880px;width:16px;height:16px;color:${C.gold}}
  `, `<div class="abs f1"></div><div class="abs f2"></div>
    <div class="abs eyebrow eb">Nuestra promesa</div>
    <div class="abs q">Más que joyas, <em>pequeños recordatorios</em> de lo increíble que eres.</div>
    <div class="abs sp1">${STAR()}</div><div class="abs sp2">${STAR()}</div><div class="abs sp3">${STAR()}</div>
    <div class="abs st">${STAR()}${STAR()}${STAR()}</div>
    <div class="abs wmc">${wordmark(74, C.bronze)}</div>`);
}

function fija3() {
  const img = join(ENTREGA, "empaque/caja-abierta-banda-v2.png");
  return page(1080, 1350, `
    body{background:${C.cream}}
    .win{left:70px;top:70px;width:940px;height:900px;background:url("file://${img}") 50% 46%/cover;border-radius:2px}
    .line{left:70px;right:70px;top:1000px;height:1px;background:${C.beige}}
    .cap{left:70px;top:1040px;width:700px}
    .eb{color:${C.bronze};font-size:18px;display:flex;align-items:center;gap:14px}.eb svg{width:14px;height:14px;color:${C.gold}}
    h1{font-family:"Playfair";font-weight:400;font-size:84px;line-height:1.02;letter-spacing:-.02em;color:${C.ink};margin-top:14px}
    h1 em{color:${C.bronze}}
    p{margin-top:18px;color:${C.taupe};font-size:19px;letter-spacing:.03em;line-height:1.5;max-width:640px}
    .wmx{right:70px;top:1060px}
    .url{right:70px;top:1262px;font-size:15px;color:${C.taupe};letter-spacing:.38em}
  `, `<div class="abs win"></div><div class="abs line"></div>
    <div class="abs cap"><div class="eyebrow eb">${STAR("", C.gold)}Así llega tu joya</div><h1>Hecha para <em>regalar</em></h1><p>Caja firma, banda con nuestro logo y una tarjeta dedicatoria escrita a mano.</p></div>
    <div class="abs wmx">${wordmark(44, C.bronze)}</div>
    <div class="abs eyebrow url">carosaez.cl</div>`);
}

function avatar() {
  return page(1080, 1080, `
    body{background:${C.cream}}
    .ring{left:60px;top:60px;width:960px;height:960px;border-radius:50%;border:2px solid ${C.gold};opacity:.75}
    .ring2{left:90px;top:90px;width:900px;height:900px;border-radius:50%;border:1px solid ${C.gold};opacity:.35}
    .mono{left:0;right:0;top:0;bottom:0;display:flex;align-items:center;justify-content:center}
    .m{font-family:"Playfair";font-size:360px;color:${C.bronze};display:flex;align-items:center;line-height:1;position:relative;letter-spacing:-.02em}
    .bar{width:3px;height:380px;background:${C.bronze};opacity:.7;margin:0 40px;position:relative}
    .bar svg{position:absolute;left:50%;bottom:-70px;transform:translateX(-50%);width:84px;height:84px;color:${C.gold}}
  `, `<div class="abs ring"></div><div class="abs ring2"></div>
    <div class="abs mono"><div class="m"><span>C</span><span class="bar">${STAR()}</span><span>S</span></div></div>`);
}

/* ---------- render ---------- */
mkdirSync(TMP, { recursive: true });
async function render(html, w, h, dest, quality = 94) {
  const htmlPath = join(TMP, `${dest.split("/").pop()}.html`);
  const png = join(TMP, `${dest.split("/").pop()}.png`);
  writeFileSync(htmlPath, html);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", `--window-size=${w},${h}`, "--virtual-time-budget=8000", `--screenshot=${png}`, `file://${htmlPath}`], { stdio: "ignore" });
  mkdirSync(join(dest, ".."), { recursive: true });
  await sharp(png).resize(w, h, { fit: "cover" }).jpeg({ quality, mozjpeg: true }).toFile(dest);
  console.log("ok", dest.replace(homedir(), "~"));
}
const read = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {});
const origin = (name) => join(OUT, "originales", `${name}.png`);

if (!only || only === "feed") {
  const sel = read(join(OUT, "seleccion.json"));
  let n = 0;
  for (const [id, copy] of Object.entries(COPY)) {
    if (!sel[id] || (ids.length && !ids.includes(id))) continue;
    n++;
    const num = id.slice(1);
    await render((Number(num) % 2 ? feedA : feedB)(origin(sel[id]), copy), 1080, 1350, join(OUT, "feed", `${num}-${copy[0].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-")}.jpg`));
  }
  if (!n) console.log("feed: sin seleccion.json");
}
if (!only || only === "story") {
  const sel = read(join(OUT, "seleccion-historias.json"));
  for (const [id, copy] of Object.entries(COPY)) {
    if (!sel[id] || (ids.length && !ids.includes(id))) continue;
    await render(story(origin(sel[id]), copy), 1080, 1920, join(OUT, "historias", `${id.slice(1)}-historia-${copy[0].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-")}.jpg`));
  }
}
if (!only || only === "fijas") {
  await render(fija1(), 1080, 1350, join(OUT, "fijas", "fija-1-presentacion.jpg"));
  await render(fija2(), 1080, 1350, join(OUT, "fijas", "fija-2-promesa.jpg"));
  await render(fija3(), 1080, 1350, join(OUT, "fijas", "fija-3-regalo.jpg"));
}
if (!only || only === "avatar") await render(avatar(), 1080, 1080, join(OUT, "perfil", "avatar.jpg"));
rmSync(TMP, { recursive: true, force: true });
