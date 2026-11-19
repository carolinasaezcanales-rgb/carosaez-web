/**
 * Piezas para redes sociales con el logo vectorial: avatares, portadas, imagen para compartir y portadas de destacados.
 *   node scripts/branding/marca-redes.mjs
 * Salida: ~/Desktop/CaroSaez-Entrega/marca/redes-sociales/{png,jpg}/
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { COLORS as C, OUT, logoSvg, logoRatio } from "./marca-logos.mjs";

const require = createRequire(import.meta.url);
const sharp = require("sharp");
const ROOT = join(import.meta.dirname, "../..");
const FONTS = join(ROOT, "src/assets/fonts");
const PHOTOS = join(ROOT, "src/assets/photos");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const DEST = join(OUT, "redes-sociales");
const TMP = join(DEST, ".tmp");
mkdirSync(join(DEST, "png"), { recursive: true });
mkdirSync(join(DEST, "jpg"), { recursive: true });
mkdirSync(TMP, { recursive: true });

const logo = (kind, variant, widthPx) => logoSvg(kind, variant, { widthPx });
const STAR = (cls = "") => `<svg class="${cls}" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z"/></svg>`;
const BASE = `
@font-face{font-family:P;src:url("file://${FONTS}/PlayfairDisplay-Regular.ttf")}
@font-face{font-family:P;font-style:italic;src:url("file://${FONTS}/PlayfairDisplay-Italic.ttf")}
@font-face{font-family:M;font-weight:400;src:url("file://${FONTS}/Montserrat-Regular.ttf")}
@font-face{font-family:M;font-weight:500;src:url("file://${FONTS}/Montserrat-Medium.ttf")}
*{box-sizing:border-box;margin:0;padding:0}html,body{overflow:hidden}
body{font-family:M;color:${C.ink};background:${C.cream};position:relative;-webkit-font-smoothing:antialiased}
.abs{position:absolute}svg{display:block}em{font-style:italic}
.eb{font-weight:500;letter-spacing:.34em;text-transform:uppercase}
`;

async function render(name, w, h, css, body, { jpg = true, transparent = false } = {}) {
  const hp = join(TMP, `${name}.html`);
  const png = join(TMP, `${name}.png`);
  writeFileSync(hp, `<!doctype html><html><head><meta charset="utf-8"><style>${BASE}body{width:${w}px;height:${h}px}${css}</style></head><body>${body}</body></html>`);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", `--window-size=${w},${h}`, "--virtual-time-budget=8000", `--screenshot=${png}`, `file://${hp}`], { stdio: "ignore" });
  await sharp(png).resize(w, h, { fit: "cover" }).png().toFile(join(DEST, "png", `${name}.png`));
  if (jpg) await sharp(png).resize(w, h, { fit: "cover" }).jpeg({ quality: 93, mozjpeg: true }).toFile(join(DEST, "jpg", `${name}.jpg`));
  console.log("ok", name);
}

// ---- Avatares (se recortan en círculo: el diseño deja margen) ----
const avatarCss = (bg) => `body{background:${bg}}.ring{left:6%;top:6%;width:88%;height:88%;border-radius:50%;border:2px solid ${C.gold};opacity:.8}.ring2{left:10%;top:10%;width:80%;height:80%;border-radius:50%;border:1px solid ${C.gold};opacity:.35}.c{inset:0;display:flex;align-items:center;justify-content:center}`;
await render("avatar-monograma-crema", 1080, 1080, avatarCss(C.cream), `<div class="abs ring"></div><div class="abs ring2"></div><div class="abs c">${logo("monograma", "bronce", 470)}</div>`);
await render("avatar-monograma-bronce", 1080, 1080, avatarCss(C.bronze), `<div class="abs ring"></div><div class="abs ring2"></div><div class="abs c">${logo("monograma", "blanco", 470)}</div>`);
await render("avatar-sello-crema", 1080, 1080, `body{background:${C.cream}}.c{inset:0;display:flex;align-items:center;justify-content:center}`, `<div class="abs c">${logo("sello", "bronce", 820)}</div>`);
await render("avatar-whatsapp-640", 640, 640, avatarCss(C.cream), `<div class="abs ring"></div><div class="abs ring2"></div><div class="abs c">${logo("monograma", "bronce", 280)}</div>`);

// ---- Portadas: logo a la izquierda, foto de marca a la derecha ----
const photo = `file://${PHOTOS}/hero-main.jpg`;
function banner(name, w, h, { logoW, tag = true, photoW = 0.52, size = 1 } = {}) {
  return render(
    name, w, h,
    `.ph{right:0;top:0;bottom:0;width:${photoW * 100}%;background:url("${photo}") 62% 30%/cover}
     .fade{right:${photoW * 100 - 14}%;top:0;bottom:0;width:14%;background:linear-gradient(90deg,${C.cream},rgba(250,247,242,0))}
     .lg{left:0;top:0;bottom:0;width:${(1 - photoW) * 100}%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${Math.round(h * 0.05)}px}
     .tg{font-family:P;font-style:italic;font-size:${Math.round(h * 0.062 * size)}px;color:${C.ink};text-align:center;max-width:90%;line-height:1.2}
     .sp{color:${C.gold};width:${Math.round(h * 0.03)}px;height:${Math.round(h * 0.03)}px}`,
    `<div class="abs ph"></div><div class="abs fade"></div><div class="abs lg">${logo("principal", "bronce", logoW)}${tag ? `<div class="tg">Joyas que te acompañan<br>en todas tus historias</div>` : ""}</div>`,
  );
}
await banner("portada-facebook-1640x624", 1640, 624, { logoW: 520 });
await banner("portada-x-1500x500", 1500, 500, { logoW: 420 });
await banner("portada-linkedin-1584x396", 1584, 396, { logoW: 360, tag: false });
await banner("portada-youtube-2560x1440", 2560, 1440, { logoW: 760, photoW: 0.5, size: 1.1 });

// ---- Imagen para compartir enlaces (WhatsApp, Facebook, etc.) ----
await banner("compartir-enlace-1200x630", 1200, 630, { logoW: 420, photoW: 0.5 });

// ---- Portadas de historias destacadas (1080×1920, el círculo central es lo que se ve) ----
const highlights = [["Novedades", "novedades"], ["Regalos", "regalos"], ["Envíos", "envios"], ["Cuidado", "cuidado"]];
for (const [label, slug] of highlights) {
  await render(
    `destacado-${slug}`, 1080, 1920,
    `.r1{left:150px;top:690px;width:780px;height:780px;border-radius:50%;border:2px solid ${C.gold};opacity:.8}.r2{left:178px;top:718px;width:724px;height:724px;border-radius:50%;border:1px solid ${C.gold};opacity:.35}
     .in{left:150px;top:690px;width:780px;height:780px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px}
     .in svg.s{width:64px;height:64px;color:${C.gold}}
     .lb{font-family:P;font-size:96px;color:${C.bronze};letter-spacing:-.02em}`,
    `<div class="abs r1"></div><div class="abs r2"></div><div class="abs in">${STAR("s")}<div class="lb">${label}</div></div>`,
  );
}
rmSync(TMP, { recursive: true, force: true });
