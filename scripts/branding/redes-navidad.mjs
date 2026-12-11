/**
 * Navidad 2026 de @carosaez.cl: arma el set para redes (feed 1080×1350 e historias 1080×1920) y los textos para publicar.
 * Técnica de instagram-compose.mjs: HTML con las fuentes y el logo de la marca → Chrome headless → PNG exacto → JPG.
 *
 * Ningún precio está escrito a mano: se leen EN VIVO del feed de la tienda (https://carosaez.cl/feeds/google-merchant.xml),
 * así lo publicado coincide con lo que cobra el sitio. Si cambia un precio o un porcentaje, se vuelve a correr y se rehace todo.
 *
 *   node scripts/branding/redes-navidad.mjs
 *
 * Lee    ~/Desktop/CaroSaez-Entrega/redes-navidad/.arte/*.png   (arte navideño de redes-navidad-arte.mts, sin texto)
 *        src/assets/photos/navidad-caja.jpg                     (portada de la campaña)
 * Deja   ~/Desktop/CaroSaez-Entrega/redes-navidad/feed/*.jpg, historias/*.jpg y textos-para-publicar.md
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const FONTS = join(ROOT, "src/assets/fonts");
const BASE_DIR = join(homedir(), "Desktop/CaroSaez-Entrega/redes-navidad");
const ART = join(BASE_DIR, ".arte");
const TMP = join(BASE_DIR, ".tmp");
const FEED_DIR = join(BASE_DIR, "feed");
const STORY_DIR = join(BASE_DIR, "historias");
for (const d of [TMP, FEED_DIR, STORY_DIR]) mkdirSync(d, { recursive: true });

/* ---------- campaña (misma que src/lib/campaign.ts) ---------- */
const CAMPAIGN = { endsLabel: "jueves 24 de diciembre", period: "del 10 al 24 de diciembre de 2026", url: "carosaez.cl/navidad" };

/* ---------- precios en vivo ---------- */
const xml = execFileSync("curl", ["-s", "--fail", "https://carosaez.cl/feeds/google-merchant.xml"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const tag = (item, name) => (item.match(new RegExp(`<g:${name}>([\\s\\S]*?)</g:${name}>`)) ?? [])[1]?.trim() ?? "";
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/<!\[CDATA\[|\]\]>/g, "");
const bySlug = new Map();
for (const item of xml.split("<item>").slice(1)) {
  const slug = (tag(item, "image_link").match(/\/feeds\/imagen\/([a-z0-9-]+)\//) ?? [])[1];
  const title = decode((item.match(/<(?:g:)?title>([\s\S]*?)<\/(?:g:)?title>/) ?? [])[1] ?? "");
  if (!slug || bySlug.has(slug)) continue;
  const price = Number.parseInt(tag(item, "price"), 10);
  const sale = Number.parseInt(tag(item, "sale_price"), 10) || price;
  const [rawName, rawDesc = ""] = title.replace(/\s*-\s*Caro Sáez\s*$/, "").split(/:\s*/);
  const name = slug === "collar-inicial" ? "Collar Inicial" : rawName.trim();
  bySlug.set(slug, {
    slug, name, price, sale,
    percent: Math.round(((price - sale) / price) * 100),
    detail: rawDesc.charAt(0).toUpperCase() + rawDesc.slice(1),
    inStock: tag(item, "availability") === "in_stock",
  });
}
const P = (slug) => {
  const p = bySlug.get(slug);
  if (!p) throw new Error(`El feed no trae ${slug}`);
  // Nunca se publica una joya agotada: hay que cambiarla en las listas de abajo.
  if (!p.inStock) throw new Error(`${slug} está agotado en la tienda: cámbialo por otra joya.`);
  return p;
};
const all = [...bySlug.values()].filter((p) => p.inStock);
const maxPercent = Math.max(...all.map((p) => p.percent));
const minPercent = Math.min(...all.filter((p) => p.percent > 0).map((p) => p.percent));
const clp = (n) => `$${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
const LEGAL = `Válido ${CAMPAIGN.period}, hasta las 23:59 del último día o hasta agotar stock. Descuentos de ${minPercent}% a ${maxPercent}% según la joya. No acumulable con códigos.`;

/* ---------- marca ---------- */
const C = { cream: "#faf7f2", gold: "#c9a964", goldLight: "#e4d2a6", ink: "#3b322a", green: "#0f261d", deep: "#0a1a14", burgundy: "#7a1c28" };
const STAR = (color = "currentColor") =>
  `<svg viewBox="0 0 24 24" fill="${color}"><path d="M12 0C12.8 7 17 11.2 24 12C17 12.8 12.8 17 12 24C11.2 17 7 12.8 0 12C7 11.2 11.2 7 12 0Z"/></svg>`;
const wordmark = (size, color = C.cream) => `
  <div class="wm" style="font-size:${size}px;color:${color}">
    <span class="wm-name">Caro Sáez</span>
    <span class="wm-rule" style="color:${C.gold}"><i></i>${STAR(C.gold)}<i></i></span>
    <span class="wm-joyas">JOYAS</span>
  </div>`;
/* Destellos fijos (nada aleatorio: cada corrida da lo mismo). */
const SPARKS = [[6, 8, 18], [91, 5, 14], [84, 22, 10], [10, 30, 10], [95, 47, 12], [4, 63, 14], [88, 78, 10], [14, 90, 12], [70, 3, 9], [30, 6, 8]];
const sparkles = (opacity = 0.55) =>
  SPARKS.map(([x, y, s]) => `<div class="abs" style="left:${x}%;top:${y}%;width:${s}px;height:${s}px;opacity:${opacity}">${STAR(C.goldLight)}</div>`).join("");
const sticker = (percent, size) => `
  <div class="sticker" style="width:${size}px;height:${size}px">
    <span class="st-name">${STAR(C.gold)}Navidad${STAR(C.gold)}</span>
    <span class="st-pct">−${percent}%</span>
  </div>`;
const file = (p) => `file://${p}`;
const art = (id) => {
  const f = join(ART, `${id}-v1.png`);
  if (!existsSync(f)) throw new Error(`Falta el arte ${id}-v1.png (corre redes-navidad-arte.mts)`);
  return file(f);
};
const HERO = file(join(ROOT, "src/assets/photos/navidad-caja.jpg"));

const CSS = `
@font-face{font-family:"Playfair";font-weight:400;src:url("${file(join(FONTS, "PlayfairDisplay-Regular.ttf"))}")}
@font-face{font-family:"Playfair";font-weight:400;font-style:italic;src:url("${file(join(FONTS, "PlayfairDisplay-Italic.ttf"))}")}
@font-face{font-family:"Mont";font-weight:400;src:url("${file(join(FONTS, "Montserrat-Regular.ttf"))}")}
@font-face{font-family:"Mont";font-weight:500;src:url("${file(join(FONTS, "Montserrat-Medium.ttf"))}")}
@font-face{font-family:"Mont";font-weight:600;src:url("${file(join(FONTS, "Montserrat-SemiBold.ttf"))}")}
*{box-sizing:border-box;margin:0;padding:0}
html,body{overflow:hidden}
body{position:relative;font-family:"Mont",sans-serif;color:${C.cream};-webkit-font-smoothing:antialiased;
  background:radial-gradient(70% 60% at 20% 0%,rgba(201,169,100,.16),transparent 62%),radial-gradient(60% 55% at 0% 100%,rgba(122,28,40,.42),transparent 68%),linear-gradient(180deg,#14302a 0%,${C.deep} 100%)}
.abs{position:absolute}
svg{display:block;width:100%;height:100%}
.serif{font-family:"Playfair",serif;font-weight:400;font-variant-numeric:lining-nums}
em{font-style:italic}
.eyebrow{font-family:"Mont";font-weight:500;letter-spacing:.34em;text-transform:uppercase}
.gold{color:${C.gold}}.goldl{color:${C.goldLight}}
.wm{display:inline-flex;flex-direction:column;align-items:center;line-height:1}
.wm-name{font-family:"Playfair";letter-spacing:-.03em;white-space:nowrap}
.wm-rule{display:flex;align-items:center;gap:.22em;width:78%;margin-top:.16em}
.wm-rule i{flex:1;height:1px;background:currentColor;opacity:.7}
.wm-rule svg{width:.22em;height:.22em}
.wm-joyas{font-family:"Mont";font-weight:500;font-size:.2em;letter-spacing:.62em;padding-left:.62em;margin-top:.18em}
.photo{position:absolute;overflow:hidden;border-radius:3px;box-shadow:0 30px 60px -30px rgba(0,0,0,.8)}
.photo img{width:100%;height:100%;object-fit:cover;display:block}
.photo::after{content:"";position:absolute;inset:14px;border:1px solid rgba(228,210,166,.55);pointer-events:none}
.sticker{position:absolute;display:grid;place-items:center;border-radius:50%;transform:rotate(-9deg);background:${C.burgundy};
  box-shadow:0 14px 30px -12px rgba(0,0,0,.8),inset 0 0 0 5px ${C.burgundy},inset 0 0 0 6px rgba(228,210,166,.9);text-align:center}
.sticker .st-name{display:flex;align-items:center;justify-content:center;gap:.45em;font-weight:600;letter-spacing:.16em;padding-left:.16em;text-transform:uppercase;color:${C.cream};font-size:.082em;margin-top:1.3em}
.sticker .st-name svg{width:.75em;height:.75em}
.sticker .st-pct{font-family:"Playfair";font-variant-numeric:lining-nums;color:${C.goldLight};font-size:.33em;line-height:.9;letter-spacing:-.02em;margin-bottom:.9em}
.prices{display:flex;align-items:baseline;gap:22px}
.prices .now{font-family:"Playfair";font-variant-numeric:lining-nums;color:${C.goldLight}}
.prices .was{color:rgba(250,247,242,.55);text-decoration:line-through;text-decoration-thickness:1.5px}
.rule{height:1px;background:rgba(228,210,166,.35)}
.legal{font-size:15px;line-height:1.5;color:rgba(250,247,242,.6)}
`;

function page(w, h, body, css = "") {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}body{width:${w}px;height:${h}px}${css}</style></head><body>${body}</body></html>`;
}

async function render(name, dir, w, h, html) {
  const htmlFile = join(TMP, `${name}.html`);
  const png = join(TMP, `${name}.png`);
  writeFileSync(htmlFile, html);
  execFileSync(CHROME, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "--force-device-scale-factor=1",
    `--window-size=${w},${h}`, "--virtual-time-budget=4000", `--screenshot=${png}`, file(htmlFile),
  ], { stdio: "ignore" });
  const out = join(dir, `${name}.jpg`);
  await sharp(png).extract({ left: 0, top: 0, width: w, height: h }).jpeg({ quality: 92, mozjpeg: true }).toFile(out);
  console.log(`  ${out.replace(homedir(), "~")}`);
}

/* ---------- piezas de feed (1080×1350) ---------- */
const FW = 1080, FH = 1350;

const feedLaunch = () => page(FW, FH, `
  ${sparkles()}
  <div class="abs" style="left:0;right:0;top:56px;text-align:center">${wordmark(46)}</div>
  <div class="abs" style="left:60px;right:60px;top:200px;display:flex;align-items:flex-end;justify-content:space-between">
    <div class="serif" style="font-size:150px;line-height:.86;letter-spacing:-.03em">Navidad</div>
    <div style="text-align:right;padding-bottom:6px">
      <div class="eyebrow goldl" style="font-size:15px">Toda la tienda</div>
      <div class="serif" style="font-size:30px;margin-top:4px"><em>hasta</em> <span class="gold" style="font-size:84px;line-height:.9">${maxPercent}%</span></div>
    </div>
  </div>
  <div class="photo" style="left:60px;right:60px;top:380px;height:800px"><img src="${HERO}" style="object-position:50% 40%"></div>
  <div class="abs" style="left:60px;right:60px;top:1212px;display:flex;justify-content:space-between;align-items:center">
    <div class="eyebrow goldl" style="font-size:16px">Hasta el ${CAMPAIGN.endsLabel}</div>
    <div class="eyebrow" style="font-size:16px">${CAMPAIGN.url}</div>
  </div>
  <div class="abs legal" style="left:60px;right:60px;top:1262px;font-size:13px">${LEGAL}</div>`);

const feedCover = (picks) => page(FW, FH, `
  <img class="abs" src="${art("fondo-feed")}" style="inset:0;width:100%;height:100%;object-fit:cover">
  <div class="abs" style="inset:0;background:radial-gradient(60% 50% at 50% 50%,rgba(10,26,20,.82),rgba(10,26,20,.35) 75%,transparent)"></div>
  <div class="abs" style="left:0;right:0;top:300px;text-align:center">
    <div class="eyebrow goldl" style="font-size:17px;display:flex;justify-content:center;align-items:center;gap:16px"><span style="width:14px;height:14px">${STAR(C.gold)}</span>Guía de regalos<span style="width:14px;height:14px">${STAR(C.gold)}</span></div>
    <div class="serif" style="font-size:118px;line-height:1;margin-top:34px">${picks.length} regalos</div>
    <div class="serif" style="font-size:118px;line-height:1"><em class="gold">que brillan</em></div>
    <div style="font-size:26px;margin-top:40px;color:rgba(250,247,242,.85)">Todos con ${picks.every((p) => p.percent === picks[0].percent) ? `${picks[0].percent}%` : "descuento"} esta Navidad</div>
    <div class="eyebrow" style="font-size:16px;margin-top:70px;color:rgba(250,247,242,.75)">Desliza  →</div>
  </div>
  <div class="abs" style="left:0;right:0;bottom:70px;text-align:center">${wordmark(40)}</div>`);

const feedProduct = (p, index, total) => page(FW, FH, `
  ${sparkles(0.35)}
  <div class="photo" style="left:60px;right:60px;top:60px;height:900px"><img src="${art(p.slug)}" style="object-position:50% 55%"></div>
  ${sticker(p.percent, 190).replace('class="sticker"', 'class="sticker" style="right:24px;top:24px;font-size:190px"')}
  <div class="abs eyebrow goldl" style="left:60px;top:1000px;font-size:15px">Regalo ${index} de ${total}</div>
  <div class="abs serif" style="left:60px;right:60px;top:1034px;font-size:64px;line-height:1.05">${p.name}</div>
  <div class="abs" style="left:60px;right:60px;top:1118px;font-size:19px;line-height:1.45;color:rgba(250,247,242,.72)">${p.detail}</div>
  <div class="abs prices" style="left:60px;top:1210px"><span class="now" style="font-size:58px">${clp(p.sale)}</span><span class="was" style="font-size:24px">${clp(p.price)}</span></div>
  <div class="abs eyebrow" style="right:60px;top:1236px;font-size:14px;color:rgba(250,247,242,.7)">${CAMPAIGN.url}</div>`,
  ".sticker{font-size:190px}");

const kitsPiece = (kits, w, h, story = false) => {
  const top = story ? 300 : 70;
  const photoW = (w - 120 - 2 * 24) / 3;
  const photoH = photoW * (story ? 1.75 : 1.55);
  const photosTop = story ? 700 : 420;
  return page(w, h, `
  ${sparkles()}
  <div class="abs" style="left:0;right:0;top:${top}px;text-align:center">
    <div class="eyebrow goldl" style="font-size:16px">Navidad · Sets de regalo</div>
    <div class="serif" style="font-size:${story ? 112 : 96}px;line-height:1;margin-top:28px">Kits para <em class="gold">regalar</em></div>
    <div style="font-size:24px;line-height:1.5;margin:28px auto 0;max-width:820px;color:rgba(250,247,242,.82)">Tres pares de aros de plata 925 en su caja Caro Sáez. Uno para cada día, o para repartir entre las que quieres.</div>
  </div>
  ${kits.map((k, i) => `
    <div class="photo" style="left:${60 + i * (photoW + 24)}px;top:${photosTop}px;width:${photoW}px;height:${photoH}px"><img src="${art(k.slug)}"></div>
    ${sticker(k.percent, 118).replace('class="sticker"', `class="sticker" style="left:${60 + i * (photoW + 24) + photoW - 104}px;top:${photosTop - 22}px;font-size:118px;width:118px;height:118px"`)}
    <div class="abs" style="left:${60 + i * (photoW + 24)}px;width:${photoW}px;top:${photosTop + photoH + 26}px;text-align:center">
      <div class="serif" style="font-size:31px">${k.name}</div>
      <div class="prices" style="justify-content:center;margin-top:12px;gap:14px"><span class="now" style="font-size:34px">${clp(k.sale)}</span><span class="was" style="font-size:18px">${clp(k.price)}</span></div>
    </div>`).join("")}
  <div class="abs" style="left:0;right:0;top:${story ? 1500 : 1240}px;text-align:center">
    <div class="eyebrow" style="font-size:16px;color:rgba(250,247,242,.75)">Hasta el ${CAMPAIGN.endsLabel} · ${CAMPAIGN.url}</div>
  </div>`);
};

const underPiece = (items, limit, w, h, story = false) => page(w, h, `
  <img class="abs" src="${art(story ? "fondo-story" : "fondo-feed")}" style="inset:0;width:100%;height:100%;object-fit:cover">
  <div class="abs" style="left:${story ? 70 : 90}px;right:${story ? 70 : 90}px;top:${story ? 330 : 150}px;bottom:${story ? 330 : 120}px;background:rgba(10,26,20,.9);border:1px solid rgba(228,210,166,.45);border-radius:3px"></div>
  <div class="abs" style="left:${story ? 130 : 150}px;right:${story ? 130 : 150}px;top:${story ? 400 : 210}px">
    <div class="eyebrow goldl" style="font-size:15px;text-align:center">Navidad · Guía de regalos</div>
    <div class="serif" style="font-size:${story ? 86 : 76}px;line-height:1.02;text-align:center;margin-top:22px">Regalos bajo <em class="gold">${clp(limit)}</em></div>
    <div class="rule" style="margin:${story ? 48 : 38}px 0 ${story ? 18 : 10}px"></div>
    ${items.map((p) => `
      <div style="display:flex;align-items:baseline;gap:16px;padding:${story ? 22 : 15}px 0;border-bottom:1px solid rgba(228,210,166,.16)">
        <span class="serif" style="font-size:${story ? 34 : 30}px;white-space:nowrap">${p.name}</span>
        <span style="flex:1;border-bottom:1px dotted rgba(228,210,166,.4);transform:translateY(-6px)"></span>
        <span class="was" style="font-size:17px;color:rgba(250,247,242,.5);text-decoration:line-through">${clp(p.price)}</span>
        <span class="serif goldl" style="font-size:${story ? 36 : 32}px">${clp(p.sale)}</span>
      </div>`).join("")}
    <div style="text-align:center;margin-top:${story ? 46 : 32}px;font-size:${story ? 20 : 18}px;color:rgba(250,247,242,.75)">Cada joya llega en su caja de regalo · ${CAMPAIGN.url}</div>
  </div>`);

const lastDays = (w, h, story = false) => page(w, h, `
  <img class="abs" src="${art(story ? "fondo-story" : "fondo-feed")}" style="inset:0;width:100%;height:100%;object-fit:cover">
  <div class="abs" style="inset:0;background:radial-gradient(62% 48% at 50% 50%,rgba(10,26,20,.88),rgba(10,26,20,.4) 78%,transparent)"></div>
  <div class="abs" style="left:0;right:0;top:${story ? 560 : 300}px;text-align:center">
    <div class="eyebrow goldl" style="font-size:17px">Navidad en Caro Sáez</div>
    <div class="serif" style="font-size:${story ? 150 : 132}px;line-height:.95;margin-top:30px">Últimos</div>
    <div class="serif" style="font-size:${story ? 150 : 132}px;line-height:.95"><em class="gold">días</em></div>
    <div style="font-size:28px;line-height:1.5;margin-top:44px">Toda la tienda hasta <span class="goldl">${maxPercent}%</span>.<br>Termina el ${CAMPAIGN.endsLabel} a las 23:59.</div>
    <div class="eyebrow" style="font-size:16px;margin-top:50px;display:inline-block;padding:20px 36px;background:${C.gold};color:${C.green};font-weight:600">${story ? "Toca para ver las ofertas" : CAMPAIGN.url}</div>
  </div>
  <div class="abs" style="left:0;right:0;bottom:${story ? 360 : 70}px;text-align:center">${wordmark(38)}</div>`);

/* ---------- historias (1080×1920; sin texto clave en los 250 px de arriba ni los 340 de abajo) ---------- */
const SW = 1080, SH = 1920;

const storyLaunch = () => page(SW, SH, `
  ${sparkles()}
  <div class="abs" style="left:0;right:0;top:250px;text-align:center">${wordmark(42)}</div>
  <div class="abs" style="left:0;right:0;top:400px;text-align:center">
    <div class="serif" style="font-size:170px;line-height:.9;letter-spacing:-.03em">Navidad</div>
    <div class="serif" style="font-size:40px;margin-top:20px">Toda la tienda <em>hasta</em> <span class="gold" style="font-size:92px">${maxPercent}%</span></div>
    <div class="eyebrow goldl" style="font-size:17px;margin-top:18px">Hasta el ${CAMPAIGN.endsLabel}</div>
  </div>
  <div class="photo" style="left:70px;right:70px;top:790px;height:790px"><img src="${HERO}" style="object-position:50% 45%"></div>`);

const storyProduct = (p) => page(SW, SH, `
  ${sparkles(0.4)}
  <div class="abs eyebrow goldl" style="left:0;right:0;top:250px;text-align:center;font-size:17px">El regalo de la semana</div>
  <div class="photo" style="left:90px;right:90px;top:310px;height:1000px"><img src="${art(p.slug)}" style="object-position:50% 55%"></div>
  ${sticker(p.percent, 200).replace('class="sticker"', 'class="sticker" style="right:50px;top:270px;font-size:200px"')}
  <div class="abs" style="left:90px;right:90px;top:1350px;text-align:center">
    <div class="serif" style="font-size:66px;line-height:1.05">${p.name}</div>
    <div class="prices" style="justify-content:center;margin-top:22px"><span class="now" style="font-size:64px">${clp(p.sale)}</span><span class="was" style="font-size:26px">${clp(p.price)}</span></div>
  </div>`, ".sticker{font-size:200px}");

/* ---------- armado ---------- */
const carousel = ["kit-tres-auroras", "aros-hilo-de-estrellas", "collar-inicial-a-cristales", "collar-querencias", "kit-aleteo"].map(P);
/* Joya destacada de las historias (la de la semana). */
const featured = P("collar-inicial-a-cristales");
const kits = ["kit-aleteo", "kit-jardin-de-cristal", "kit-tres-auroras"].map(P);
const LIMIT = 15000;
const under = all.filter((p) => p.sale <= LIMIT).sort((a, b) => b.sale - a.sale || b.percent - a.percent);
const underFeed = under.slice(0, 8);
const underStory = under.slice(0, 9);

rmSync(FEED_DIR, { recursive: true, force: true });
rmSync(STORY_DIR, { recursive: true, force: true });
mkdirSync(FEED_DIR, { recursive: true });
mkdirSync(STORY_DIR, { recursive: true });

console.log("feed:");
await render("01-lanzamiento", FEED_DIR, FW, FH, feedLaunch());
await render("02-carrusel-1-portada", FEED_DIR, FW, FH, feedCover(carousel));
for (const [i, p] of carousel.entries()) await render(`02-carrusel-${i + 2}-${p.slug}`, FEED_DIR, FW, FH, feedProduct(p, i + 1, carousel.length));
await render("03-kits-para-regalar", FEED_DIR, FW, FH, kitsPiece(kits, FW, FH));
await render("04-regalos-bajo-15000", FEED_DIR, FW, FH, underPiece(underFeed, LIMIT, FW, FH));
await render("05-ultimos-dias", FEED_DIR, FW, FH, lastDays(FW, FH));

console.log("historias:");
await render("01-lanzamiento", STORY_DIR, SW, SH, storyLaunch());
await render(`02-${featured.slug}`, STORY_DIR, SW, SH, storyProduct(featured));
await render("03-kits-para-regalar", STORY_DIR, SW, SH, kitsPiece(kits, SW, SH, true));
await render("04-regalos-bajo-15000", STORY_DIR, SW, SH, underPiece(underStory, LIMIT, SW, SH, true));
await render("05-ultimos-dias", STORY_DIR, SW, SH, lastDays(SW, SH, true));

rmSync(TMP, { recursive: true, force: true });

/* ---------- textos ---------- */
const line = (p) => `${p.name}: ${clp(p.sale)} (antes ${clp(p.price)}, −${p.percent}%)`;
const HASHTAGS = "#Navidad #RegalosDeNavidad #JoyasChile #CaroSaezJoyas #RegalosParaElla #Plata925 #AceroQuirurgico #HechoParaRegalar";
writeFileSync(join(BASE_DIR, "textos-para-publicar.md"), `# Navidad 2026 · textos para publicar

Precios leídos del sitio en vivo el ${new Date().toLocaleString("es-CL", { timeZone: "America/Santiago", dateStyle: "long", timeStyle: "short" })}, hora de Chile. Si cambian, vuelve a generar las piezas.
Campaña: ${CAMPAIGN.period}. Enlace para la bio y las historias: https://${CAMPAIGN.url}

## Calendario sugerido

| Día | Feed | Historias |
|---|---|---|
| Jue 10 o vie 11 dic | 01 · Lanzamiento | 01 · Lanzamiento (con sticker de enlace) |
| Sáb 12 dic | 02 · Carrusel «5 regalos que brillan» | 02 · El regalo de la semana |
| Lun 14 dic | 03 · Kits para regalar | 03 · Kits para regalar |
| Mié 16 dic | 04 · Regalos bajo $15.000 | 04 · Regalos bajo $15.000 |
| Sáb 19 dic | Repostear 02 o 03 en historias | 02 y 03 otra vez |
| Lun 21 a jue 24 dic | 05 · Últimos días | 05 · Últimos días (todos los días) |

---

## 01 · Lanzamiento (feed)

Llegó la Navidad a Caro Sáez ✨
Toda la tienda hasta ${maxPercent}% de descuento, hasta el ${CAMPAIGN.endsLabel}.

Cada joya llega en su caja de regalo y el descuento se aplica solo en tu bolsa, sin códigos.
Elige el tuyo en ${CAMPAIGN.url} (enlace en la bio).

${HASHTAGS}

Letra chica (puedes agregarla al final del texto): ${LEGAL}

## 02 · Carrusel «${carousel.length} regalos que brillan»

${carousel.length} regalos que brillan esta Navidad 🎁 Desliza y elige el suyo:

${carousel.map((p, i) => `${i + 1}. ${line(p)}`).join("\n")}

Todos llegan en su caja Caro Sáez, listos para regalar.
Encuéntralos en ${CAMPAIGN.url} ✨

${HASHTAGS}

## 03 · Kits para regalar

Tres pares de aros en una sola caja: uno para cada día, o para repartir entre las que quieres 💫

${kits.map((p) => `· ${line(p)}`).join("\n")}

Plata 925 con baño de oro blanco 18k, en su caja de regalo. Hasta el ${CAMPAIGN.endsLabel} en ${CAMPAIGN.url}

${HASHTAGS} #KitDeAros

## 04 · Regalos bajo $15.000

Regalos lindos que no rompen el presupuesto 🎄 Todo esto a ${clp(LIMIT)} o menos:

${underFeed.map((p) => `· ${p.name}: ${clp(p.sale)}`).join("\n")}

Cada joya llega en su caja Caro Sáez. Elige en ${CAMPAIGN.url}

${HASHTAGS} #RegalosBaratos

## 05 · Últimos días

Últimos días de Navidad en Caro Sáez ⏳
Toda la tienda hasta ${maxPercent}%: termina el ${CAMPAIGN.endsLabel} a las 23:59.
Después vuelven los precios normales.

${CAMPAIGN.url}

${HASHTAGS} #UltimosDias

---

## Historias: qué poner encima

- **01 Lanzamiento:** sticker de enlace a https://${CAMPAIGN.url} con el texto «Ver ofertas».
- **02 El regalo de la semana:** sticker de enlace al producto: https://carosaez.cl/joyas/${featured.slug}
- **03 Kits:** sticker de enlace a https://carosaez.cl/joyas/categoria/sets
- **04 Bajo $15.000:** sticker de encuesta «¿Para quién es tu regalo? Mamá / Amiga».
- **05 Últimos días:** sticker de cuenta regresiva con fin el ${CAMPAIGN.endsLabel} a las 23:59 y sticker de enlace.

Las historias dejan libres los 250 px de arriba y los 340 de abajo para la barra y los stickers de Instagram.
`);
console.log("textos: ~/Desktop/CaroSaez-Entrega/redes-navidad/textos-para-publicar.md");
