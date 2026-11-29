/**
 * Logo para Webpay / Transbank: 130 × 59 píxeles exactos (el que aparece en «Estás pagando en:»).
 *   node scripts/branding/logo-transbank.mjs
 * Salida: ~/Desktop/CaroSaez-Entrega/marca/transbank/
 *   logo-transbank-130x59.png / .jpg / .gif   → el archivo que se envía a Transbank (fondo blanco)
 *   logo-transbank-260x118.png                → la misma pieza al doble, por si la piden en mayor resolución
 *   variantes/…                               → las otras composiciones, para comparar
 *
 * Se dibuja con las tipografías de la marca (Playfair Display y Montserrat) en Chrome a 8× y se reduce con
 * Lanczos: a este tamaño cada píxel cuenta, y dibujar directo a 130 px deja los trazos finos borrosos.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const sharp = require("sharp");
const ROOT = join(fileURLToPath(import.meta.url), "../../..");
const FONTS = join(ROOT, "src/assets/fonts");
const OUT = join(homedir(), "Desktop/CaroSaez-Entrega/marca/transbank");
const TMP = join(OUT, ".tmp");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const W = 130;
const H = 59;
const SCALE = 8;
const C = { bronze: "#87674a", gold: "#c9a964", goldDeep: "#a8873f", ink: "#3b322a" };

const STAR = (size, color) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="display:block"><path fill="${color}" d="M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z"/></svg>`;

const font = (file) => pathToFileURL(join(FONTS, file)).href;
const page = (body) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:"Playfair";src:url("${font("PlayfairDisplay-Regular.ttf")}")}
@font-face{font-family:"Montserrat";src:url("${font("Montserrat-SemiBold.ttf")}");font-weight:600}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;background:#fff;overflow:hidden}
.box{width:${W}px;height:${H}px;display:flex;flex-direction:column;align-items:center;justify-content:center}
.name{font-family:"Playfair";color:${C.bronze};letter-spacing:-.012em;line-height:1;white-space:nowrap;text-rendering:geometricPrecision;-webkit-font-smoothing:antialiased}
.rule{display:flex;align-items:center;justify-content:center}
.rule i{display:block;height:1px;background:${C.gold}}
.sub{font-family:"Montserrat";font-weight:600;color:${C.bronze};line-height:1;text-indent:.44em;letter-spacing:.44em;white-space:nowrap}
</style></head><body>${body}</body></html>`;

// Tres composiciones. La principal (a) es el logo de la marca completo; (b) sin «JOYAS»; (c) solo el nombre, más grande.
const VARIANTS = {
  a: `<div class="box">
        <div class="name" style="font-size:27.5px">Caro Sáez</div>
        <div class="rule" style="margin-top:4.5px;gap:4px"><i style="width:27px"></i>${STAR(6.2, C.gold)}<i style="width:27px"></i></div>
        <div class="sub" style="margin-top:4.2px;font-size:6.1px">JOYAS</div>
      </div>`,
  b: `<div class="box">
        <div class="name" style="font-size:29px">Caro Sáez</div>
        <div class="rule" style="margin-top:6px;gap:4.5px"><i style="width:34px"></i>${STAR(7, C.gold)}<i style="width:34px"></i></div>
      </div>`,
  c: `<div class="box"><div class="name" style="font-size:28.5px;margin-top:-2px">Caro Sáez</div></div>`,
};

function render(html, file) {
  const src = join(TMP, "logo.html");
  writeFileSync(src, html);
  execFileSync(CHROME, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", `--force-device-scale-factor=${SCALE}`,
    `--window-size=${W},${H}`, `--screenshot=${file}`, "--virtual-time-budget=4000", pathToFileURL(src).href,
  ], { stdio: "ignore" });
}

rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
mkdirSync(join(OUT, "variantes"), { recursive: true });

for (const [id, body] of Object.entries(VARIANTS)) {
  const big = join(TMP, `${id}@${SCALE}x.png`);
  render(page(body), big);
  const base = id === "a" ? join(OUT, "logo-transbank") : join(OUT, "variantes", `logo-transbank-${id}`);
  const small = sharp(big).resize(W, H, { kernel: "lanczos3", fit: "fill" }).flatten({ background: "#ffffff" });
  await small.clone().png({ compressionLevel: 9 }).toFile(`${base}-${W}x${H}.png`);
  await small.clone().jpeg({ quality: 96, chromaSubsampling: "4:4:4" }).toFile(`${base}-${W}x${H}.jpg`);
  await small.clone().gif().toFile(`${base}-${W}x${H}.gif`);
  await sharp(big).resize(W * 2, H * 2, { kernel: "lanczos3", fit: "fill" }).flatten({ background: "#ffffff" }).png({ compressionLevel: 9 }).toFile(`${base}-${W * 2}x${H * 2}.png`);
  const meta = await sharp(`${base}-${W}x${H}.png`).metadata();
  console.log(`${id}: ${base.replace(homedir(), "~")}-${W}x${H}.png  ${meta.width}×${meta.height}`);
}
rmSync(TMP, { recursive: true, force: true });
