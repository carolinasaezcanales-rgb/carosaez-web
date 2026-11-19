/**
 * Logos de Caro Sáez Joyas como vectores con las letras convertidas a curvas (sin depender de tipografías).
 *   node scripts/branding/marca-logos.mjs
 * Réplica fiel de src/components/brand/logo.tsx (Wordmark, Monogram, Seal) con Playfair Display y Montserrat.
 * Salida: ~/Desktop/CaroSaez-Entrega/marca/logos/{svg,png,jpg,pdf}/ y ~/Desktop/CaroSaez-Entrega/marca/redes-sociales/
 * También exporta `logoSvg(kind, variant)` para el manual de marca (scripts/branding/marca-manual.mjs).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const fontkit = require("@pdf-lib/fontkit");
const sharp = require("sharp");
const ROOT = join(fileURLToPath(import.meta.url), "../../..");
const FONTS = join(ROOT, "src/assets/fonts");
export const OUT = join(homedir(), "Desktop/CaroSaez-Entrega/marca");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const playfair = fontkit.create(readFileSync(join(FONTS, "PlayfairDisplay-Regular.ttf")));
const montserrat = fontkit.create(readFileSync(join(FONTS, "Montserrat-Medium.ttf")));

export const COLORS = { cream: "#faf7f2", ivory: "#fffdf9", sand: "#f3ebe1", beige: "#e8d9c9", blush: "#f2e4dc", gold: "#c9a964", goldLight: "#e4d2a6", goldDeep: "#a8873f", taupe: "#7a6e60", bronze: "#87674a", ink: "#3b322a" };
/** Variantes de color: principal (texto) y acento (estrella / filetes). */
export const VARIANTS = {
  bronce: { main: COLORS.bronze, accent: COLORS.gold, label: "Bronce y dorado (principal)", bg: COLORS.cream },
  tinta: { main: COLORS.ink, accent: COLORS.ink, label: "Tinta (un color)", bg: "#ffffff" },
  blanco: { main: "#ffffff", accent: "#ffffff", label: "Blanco (sobre fondos oscuros)", bg: COLORS.bronze },
  dorado: { main: COLORS.gold, accent: COLORS.gold, label: "Dorado (un color)", bg: COLORS.ink },
};

/** Texto → trazados SVG. Devuelve { d, width } en unidades "em" (tamaño 1) con tracking en em. */
function run(font, text, tracking = 0) {
  const layout = font.layout(text);
  const s = 1 / font.unitsPerEm;
  let x = 0;
  const paths = [];
  layout.glyphs.forEach((g, i) => {
    const pos = layout.positions[i];
    const gx = x + pos.xOffset * s;
    paths.push({ d: g.path.toSVG(), x: gx, y: pos.yOffset * s, adv: pos.xAdvance * s });
    x += pos.xAdvance * s + tracking;
  });
  return { paths, width: x - tracking, trackedWidth: x };
}
// Los trazados de fontkit están en unidades de la fuente: se escalan por 1/upm.
const glyphs = (font, r, ox, oy, size, fill, extra = "") =>
  r.paths
    .map((p) => `<path transform="translate(${(ox + p.x * size).toFixed(3)} ${(oy - p.y * size).toFixed(3)}) scale(${(size / font.unitsPerEm).toFixed(6)} ${(-size / font.unitsPerEm).toFixed(6)})" d="${p.d}" fill="${fill}" ${extra}/>`)
    .join("");

const STAR = (cx, cy, size, fill) => {
  const k = size / 24;
  return `<path transform="translate(${(cx - 12 * k).toFixed(3)} ${(cy - 12 * k).toFixed(3)}) scale(${k.toFixed(5)})" d="M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z" fill="${fill}"/>`;
};

/** Logotipo principal: "Caro Sáez" + filete con estrella + "JOYAS". Tamaño base 1000 (alto del nombre = 1000). */
function principal(v, { pad = 0.12 } = {}) {
  const S = 1000;
  const name = run(playfair, "Caro Sáez", -0.03);
  const nameW = name.width * S;
  const baseline = 0.8 * S;
  const ruleY = 1.27 * S;
  const ruleW = nameW * 0.78;
  const gap = 0.22 * S * 0.22;
  const starSz = 0.22 * S;
  const x0 = pad * S;
  const cx = x0 + nameW / 2;
  const joyasSize = 0.2 * S;
  const joyas = run(montserrat, "JOYAS", 0.62);
  const joyasW = joyas.width * joyasSize;
  const joyasBase = 1.72 * S;
  const lineY = ruleY;
  const half = (ruleW - starSz - gap * 2) / 2;
  const W = nameW + pad * 2 * S;
  const H = 1.72 * S + pad * S + 0.05 * S;
  const topPad = pad * S + 0.14 * S; // espacio para la tilde de la Á
  const body = [
    glyphs(playfair, name, x0, baseline, S, v.main),
    `<rect x="${(cx - ruleW / 2).toFixed(2)}" y="${(lineY - 2.5).toFixed(2)}" width="${half.toFixed(2)}" height="5" fill="${v.accent}" opacity=".8"/>`,
    `<rect x="${(cx + starSz / 2 + gap).toFixed(2)}" y="${(lineY - 2.5).toFixed(2)}" width="${half.toFixed(2)}" height="5" fill="${v.accent}" opacity=".7"/>`,
    STAR(cx, lineY, starSz, v.accent),
    glyphs(montserrat, joyas, cx - joyasW / 2 + 0.31 * joyasSize, joyasBase, joyasSize, v.main),
  ].join("");
  return { w: W, h: H + 0.14 * S, inner: `<g transform="translate(0 ${0.14 * S})">${body}</g>` };
}

/** Monograma C | S con la estrella bajo la barra. */
function monograma(v, { pad = 0.25 } = {}) {
  const S = 1000;
  const C = run(playfair, "C"), Sg = run(playfair, "S");
  const cw = C.width * S, sw = Sg.width * S;
  const gap = 0.14 * S;
  const barW = 6;
  const barX = pad * S + cw + gap;
  const sX = barX + barW + gap;
  const W = sX + sw + pad * S;
  const base = pad * S + 0.92 * S;
  const barTop = base - 0.885 * S;
  const barBottom = base + 0.165 * S;
  const H = barBottom + 0.17 * S + 0.15 * S + pad * S * 0.6;
  return {
    w: W, h: H,
    inner: [
      glyphs(playfair, C, pad * S, base, S, v.main),
      `<rect x="${barX.toFixed(2)}" y="${barTop.toFixed(2)}" width="${barW}" height="${(barBottom - barTop).toFixed(2)}" fill="${v.main}" opacity=".7"/>`,
      STAR(barX + barW / 2, barBottom + 0.17 * S, 0.3 * S, v.accent),
      glyphs(playfair, Sg, sX, base, S, v.main),
    ].join(""),
  };
}

/** Sello circular "CARO SÁEZ · JOYAS" con monograma (200×200, igual que el componente Seal). */
function sello(v) {
  const cx = 100, cy = 100;
  const arc = (font, text, size, tracking, radius, mode) => {
    const r = run(font, text, tracking);
    const total = (r.width * size) / radius; // ángulo total
    return r.paths
      .map((p, i) => {
        const mid = (p.x + p.adv / 2) * size / radius; // posición angular del centro del glifo
        const a = mid - total / 2;
        const deg = (a * 180) / Math.PI;
        const scale = size / font.unitsPerEm;
        const gx = (p.adv / 2) * size;
        if (mode === "top") {
          const x = cx + radius * Math.sin(a), y = cy - radius * Math.cos(a);
          return `<g transform="translate(${x.toFixed(3)} ${y.toFixed(3)}) rotate(${deg.toFixed(3)})"><path transform="translate(${(-gx).toFixed(3)} 0) scale(${scale.toFixed(6)} ${(-scale).toFixed(6)})" d="${p.d}" fill="${v.main}"/></g>`;
        }
        const x = cx + radius * Math.sin(a), y = cy + radius * Math.cos(a);
        return `<g transform="translate(${x.toFixed(3)} ${y.toFixed(3)}) rotate(${(-deg).toFixed(3)})"><path transform="translate(${(-gx).toFixed(3)} 0) scale(${scale.toFixed(6)} ${(-scale).toFixed(6)})" d="${p.d}" fill="${v.main}"/></g>`;
      })
      .join("");
  };
  const C = run(playfair, "C"), Sg = run(playfair, "S");
  const size = 38;
  const cw = C.width * size, sw = Sg.width * size;
  const total = cw + 10 + 1 + 10 + sw;
  const x0 = cx - total / 2;
  return {
    w: 200, h: 200,
    inner: [
      `<circle cx="100" cy="100" r="96" fill="none" stroke="${v.main}" stroke-opacity=".35" stroke-width=".75"/>`,
      arc(montserrat, "CARO SÁEZ", 13, 0.42, 70, "top"),
      arc(montserrat, "JOYAS", 11, 0.5, 78, "bottom"),
      glyphs(playfair, C, x0, 112, size, v.main),
      `<rect x="${(x0 + cw + 10).toFixed(2)}" y="84" width=".8" height="34" fill="${v.main}" opacity=".6"/>`,
      glyphs(playfair, Sg, x0 + cw + 21, 112, size, v.main),
      STAR(100, 130, 12, v.accent),
      STAR(22, 100, 10, v.main).replace('transform="', 'transform="translate(0 -5) '),
      STAR(178, 100, 10, v.main).replace('transform="', 'transform="translate(0 -5) '),
    ].join(""),
  };
}

const BUILD = { principal, monograma, sello };
export const KINDS = { principal: "Logotipo principal", monograma: "Monograma C|S", sello: "Sello redondo" };

/** SVG autónomo. bg: color de fondo opcional (para JPG/previsualización). */
export function logoSvg(kind, variant = "bronce", { bg = null, widthPx = null } = {}) {
  const v = VARIANTS[variant];
  const { w, h, inner } = BUILD[kind](v);
  const size = widthPx ? `width="${widthPx}" height="${Math.round((widthPx * h) / w)}"` : `width="${w.toFixed(0)}" height="${h.toFixed(0)}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}" ${size}>${bg ? `<rect width="100%" height="100%" fill="${bg}"/>` : ""}${inner}</svg>`;
}
export const logoRatio = (kind) => { const { w, h } = BUILD[kind](VARIANTS.bronce); return h / w; };

const pngOf = (svg, width) => sharp(Buffer.from(svg), { density: 72 }).resize({ width }).png().toBuffer();

async function main() {
  const dirs = ["svg", "png", "jpg", "pdf"].map((d) => join(OUT, "logos", d));
  dirs.forEach((d) => mkdirSync(d, { recursive: true }));
  const tmp = join(OUT, ".tmp");
  mkdirSync(tmp, { recursive: true });
  const names = { principal: "logo-principal", monograma: "logo-monograma", sello: "logo-sello-redondo" };
  for (const kind of Object.keys(KINDS)) {
    for (const variant of Object.keys(VARIANTS)) {
      const base = `${names[kind]}-${variant}`;
      const svg = logoSvg(kind, variant);
      writeFileSync(join(OUT, "logos/svg", `${base}.svg`), svg);
      const wide = kind === "principal" ? 4000 : 3000;
      // PNG con transparencia (impresión 300 dpi: 4000 px ≈ 34 cm de ancho) y versión web
      writeFileSync(join(OUT, "logos/png", `${base}.png`), await pngOf(svg, wide));
      writeFileSync(join(OUT, "logos/png", `${base}-web.png`), await pngOf(svg, kind === "principal" ? 1200 : 800));
      // JPG: el JPG no tiene transparencia, se entrega sobre su fondo natural
      const v = VARIANTS[variant];
      const bgSvg = logoSvg(kind, variant, { bg: v.bg });
      await sharp(await pngOf(bgSvg, wide)).flatten({ background: v.bg }).jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toFile(join(OUT, "logos/jpg", `${base}-fondo-${variant === "bronce" ? "crema" : variant === "tinta" ? "blanco" : variant === "blanco" ? "bronce" : "tinta"}.jpg`));
      // PDF vectorial (Chrome)
      const { w, h } = BUILD[kind](v);
      const mm = kind === "principal" ? 160 : 110; // ancho de página en mm
      const wmm = mm, hmm = (mm * h) / w;
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>*{-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{size:${wmm}mm ${hmm}mm;margin:0}html,body{margin:0;padding:0;background:${variant === "bronce" || variant === "tinta" ? "transparent" : v.bg}}svg{display:block;width:${wmm}mm;height:${hmm}mm}</style></head><body>${logoSvg(kind, variant, { widthPx: 600 })}</body></html>`;
      const hp = join(tmp, `${base}.html`);
      writeFileSync(hp, html);
      execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${join(OUT, "logos/pdf", `${base}.pdf`)}`, `file://${hp}`], { stdio: "ignore" });
      console.log("ok", base);
    }
  }
  rmSync(tmp, { recursive: true, force: true });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
