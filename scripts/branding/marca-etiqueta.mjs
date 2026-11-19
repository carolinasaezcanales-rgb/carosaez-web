/**
 * Etiqueta colgante de regalo (5 × 9 cm) lista para imprimir en casa, a doble cara, con ojillo y cinta.
 *   node scripts/branding/marca-etiqueta.mjs
 * Salida (~/Desktop/CaroSaez-Entrega/etiquetas/):
 *   Etiqueta-colgante-A4.pdf         9 etiquetas por hoja, 2 páginas: 1 = FRENTE, 2 = DORSO (dúplex, voltear por borde largo)
 *   Etiqueta-colgante-Oficio.pdf     igual, hoja oficio 216 × 330 mm
 *   Etiqueta-colgante-individual.pdf una sola etiqueta (frente y dorso), tamaño exacto, para el pedido
 * Medidas en mm. Editables abajo (TAG_W, TAG_H, HOLE_*).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { COLORS as C, logoSvg } from "./marca-logos.mjs";

const FONTS = join(import.meta.dirname, "../../src/assets/fonts");
const OUT = join(homedir(), "Desktop/CaroSaez-Entrega/etiquetas");
const TMP = join(OUT, ".tmp");
mkdirSync(TMP, { recursive: true });
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export const TAG_W = 50, TAG_H = 90;
const HOLE_D = 4;       // diámetro del ojillo (perforación)
const HOLE_Y = 8;       // del borde superior al centro del ojillo
const GUTTER = 6, COLS = 3, ROWS = 3;
const SPARK = "M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z";

const star = (cx, cy, s, c) => `<path fill="${c}" transform="translate(${cx - s / 2} ${cy - s / 2}) scale(${s / 24})" d="${SPARK}"/>`;
function sprig(len, dir, sw, color) {
  const lean = 3.2 * dir;
  const pt = (t) => [2 * (1 - t) * t * lean * 1.6 + t * t * lean, -len * t];
  const leafPath = (l, w) => `M0 0C${l * 0.28} ${-w} ${l * 0.72} ${-w * 0.9} ${l} 0C${l * 0.72} ${w * 0.9} ${l * 0.28} ${w} 0 0Z`;
  const leaves = [];
  for (let i = 0; i < 5; i++) {
    const t = 0.16 + (i / 5) * 0.74;
    const [x, y] = pt(t);
    const size = 1 - i * 0.07;
    for (const side of [-1, 1]) {
      if (i % 2 === 0 && side === 1) continue;
      if (i % 2 === 1 && side === -1) continue;
      const l = 7 * size, w = 1.6 * size;
      leaves.push(`<g transform="translate(${x} ${y}) rotate(${-90 + side * 48})"><path d="${leafPath(l, w)}"/><path d="M0 0L${l * 0.8} 0" stroke-width="${sw * 0.6}"/></g>`);
    }
  }
  const [tx, ty] = pt(1);
  leaves.push(`<g transform="translate(${tx} ${ty}) rotate(-90)"><path d="${leafPath(6.5, 1.5)}"/><path d="M0 0L5 0" stroke-width="${sw * 0.6}"/></g>`);
  return `<g fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="M0 0Q${lean * 1.6} ${-len / 2} ${lean} ${-len}"/>${leaves.join("")}</g>`;
}
const heart = (cx, cy, s, c) => `<path transform="translate(${cx} ${cy}) scale(${s / 24})" fill="none" stroke="${c}" stroke-width="${24 * 0.09}" stroke-linejoin="round" d="M0 7.5C-9 0 -9 -8 -4.5 -9.5C-2 -10.3 0 -8 0 -6.5C0 -8 2 -10.3 4.5 -9.5C9 -8 9 0 0 7.5Z"/>`;

/** Marco fino + ojillo (anillo punteado: ahí se perfora) comunes a frente y dorso. */
const common = () => `
  <rect x="2.8" y="2.8" width="${TAG_W - 5.6}" height="${TAG_H - 5.6}" rx=".6" fill="none" stroke="${C.gold}" stroke-width=".25"/>
  <circle cx="${TAG_W / 2}" cy="${HOLE_Y}" r="${HOLE_D / 2 + 1.6}" fill="none" stroke="${C.gold}" stroke-width=".2" opacity=".8"/>
  <circle cx="${TAG_W / 2}" cy="${HOLE_Y}" r="${HOLE_D / 2}" fill="none" stroke="${C.taupe}" stroke-width=".18" stroke-dasharray=".5 .45"/>
  <path d="M${TAG_W / 2 - 1.2} ${HOLE_Y}H${TAG_W / 2 + 1.2}M${TAG_W / 2} ${HOLE_Y - 1.2}V${HOLE_Y + 1.2}" stroke="${C.taupe}" stroke-width=".15"/>`;

/** Logo vectorial como <svg> anidado: x, y, ancho en las unidades (mm) de la etiqueta; el alto sale del viewBox. */
function nested(kind, x, y, w) {
  const svg = logoSvg(kind, "bronce");
  const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  const h = (w * Number(vb[2])) / Number(vb[1]);
  return { h, svg: svg.replace(/ width="[\d.]+" height="[\d.]+"/, ` x="${x}" y="${y}" width="${w}" height="${h.toFixed(3)}"`) };
}

/** Frente: el logotipo de la web y ramitas de olivo. SVG en mm del tamaño de la etiqueta. */
function front() {
  const cx = TAG_W / 2;
  const logoW = 36;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TAG_W} ${TAG_H}" width="${TAG_W}mm" height="${TAG_H}mm" style="display:block">
    ${common()}
    ${star(cx, 22, 2.6, C.gold)}
    <g stroke="${C.gold}" stroke-width=".2" opacity=".8"><path d="M${cx - 9} 22H${cx - 3}"/><path d="M${cx + 3} 22H${cx + 9}"/></g>
    ${nested("principal", cx - logoW / 2, 33, logoW).svg}
    <g transform="translate(${cx - 2.2} 82)">${sprig(14, -1, 0.22, C.gold)}</g>
    <g transform="translate(${cx + 2.2} 82)">${sprig(14, 1, 0.22, C.gold)}</g>
  </svg>`;
}
/** Dorso: monograma, frase de marca y datos de contacto. */
function back() {
  const cx = TAG_W / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TAG_W} ${TAG_H}" width="${TAG_W}mm" height="${TAG_H}mm" style="display:block">
    ${common()}
    ${nested("monograma", cx - 6.5, 19, 13).svg}
    <text text-anchor="middle" x="${cx}" y="47" font-family="Playfair" font-style="italic" font-size="4.6" fill="${C.ink}">
      <tspan x="${cx}" dy="0">Que cada joya</tspan><tspan x="${cx}" dy="6.2">te recuerde</tspan><tspan x="${cx}" dy="6.2">tu propia luz</tspan></text>
    ${heart(cx, 70, 4, C.bronze)}
    <text text-anchor="middle" x="${cx}" y="80" font-family="Mont" font-weight="500" font-size="1.8" letter-spacing=".45" fill="${C.taupe}">CAROSAEZ.CL</text>
    <text text-anchor="middle" x="${cx}" y="83.2" font-family="Mont" font-weight="400" font-size="1.7" letter-spacing=".3" fill="${C.taupe}">@carosaez.cl</text>
  </svg>`;
}

const FONT_CSS = `
@font-face{font-family:Playfair;src:url("file://${FONTS}/PlayfairDisplay-Regular.ttf")}
@font-face{font-family:Playfair;font-style:italic;src:url("file://${FONTS}/PlayfairDisplay-Italic.ttf")}
@font-face{font-family:Mont;font-weight:400;src:url("file://${FONTS}/Montserrat-Regular.ttf")}
@font-face{font-family:Mont;font-weight:500;src:url("file://${FONTS}/Montserrat-Medium.ttf")}
*{margin:0;padding:0;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html,body{background:#fff}svg{overflow:visible}`;

/** Marcas de corte en la canaleta (no tocan la etiqueta). */
function cropMarks(x, y) {
  const o = 0.8, l = 1.8, s = 'stroke="#555" stroke-width=".12"';
  const x2 = x + TAG_W, y2 = y + TAG_H;
  return [x, x2].flatMap((px) => [y, y2].map((py) => {
    const dx = px === x ? -1 : 1, dy = py === y ? -1 : 1;
    return `<path d="M${px + dx * o} ${py}h${dx * l}M${px} ${py + dy * o}v${dy * l}" ${s}/>`;
  })).join("");
}

function sheet(pageW, pageH, side) {
  const gw = COLS * TAG_W + (COLS - 1) * GUTTER, gh = ROWS * TAG_H + (ROWS - 1) * GUTTER;
  const left = (pageW - gw) / 2, top = (pageH - gh) / 2;
  const tag = side === "FRENTE" ? front() : back();
  const cells = [];
  const marks = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    // Dorso espejado: al voltear por el borde largo, la columna c del frente queda detrás de la columna (COLS-1-c).
    const col = side === "FRENTE" ? c : COLS - 1 - c;
    const x = left + col * (TAG_W + GUTTER), y = top + r * (TAG_H + GUTTER);
    cells.push(`<div style="position:absolute;left:${x}mm;top:${y}mm;width:${TAG_W}mm;height:${TAG_H}mm">${tag}</div>`);
    marks.push(cropMarks(x, y));
  }
  return `<section style="position:relative;width:${pageW}mm;height:${pageH}mm;page-break-after:always;overflow:hidden">
    <svg viewBox="0 0 ${pageW} ${pageH}" width="${pageW}mm" height="${pageH}mm" style="position:absolute;left:0;top:0">${marks.join("")}</svg>
    ${cells.join("")}
    <div style="position:absolute;left:0;right:0;top:${Math.max(2, top / 2 - 1.6)}mm;text-align:center;font:400 5.5pt Mont;color:#8a8a8a;letter-spacing:.04em">${side} · imprimir al 100 % (sin «ajustar a página») · doble cara: voltear por el borde largo · cortar por las marcas · perforar el ojillo y pasar la cinta</div>
  </section>`;
}

function pdf(name, w, h, html) {
  const hp = join(TMP, `${name}.html`);
  writeFileSync(hp, `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:${w}mm ${h}mm;margin:0}${FONT_CSS}</style></head><body>${html}</body></html>`);
  const out = join(OUT, `${name}.pdf`);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${out}`, "--virtual-time-budget=15000", `file://${hp}`], { stdio: "ignore" });
  console.log("ok", name);
}

pdf("Etiqueta-colgante-A4", 210, 297, sheet(210, 297, "FRENTE") + sheet(210, 297, "DORSO"));
pdf("Etiqueta-colgante-Oficio", 216, 330, sheet(216, 330, "FRENTE") + sheet(216, 330, "DORSO"));
pdf("Etiqueta-colgante-individual", TAG_W, TAG_H, `<section style="width:${TAG_W}mm;height:${TAG_H}mm;page-break-after:always">${front()}</section><section style="width:${TAG_W}mm;height:${TAG_H}mm">${back()}</section>`);
rmSync(TMP, { recursive: true, force: true });
