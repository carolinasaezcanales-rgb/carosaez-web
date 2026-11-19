/**
 * Tarjeta dedicatoria: archivos LISTOS PARA IMPRIMIR a doble cara, 3 versiones × 2 papeles (A4 y oficio 216 × 330).
 *   node scripts/branding/tarjeta-imprimir.mjs
 * Salida: ~/Desktop/CaroSaez-Entrega/tarjetas-para-imprimir/Tarjeta-<version>-<papel>.pdf   (2 páginas: 1 = EXTERIOR, 2 = INTERIOR)
 *
 * Geometría: tarjeta cerrada 115 × 125 mm, hoja plegada 230 × 125 mm (pliegue a los 115). La hoja abierta no cabe a lo ancho de A4/oficio, así que se
 * imprime girada 90° (125 × 230 mm, pliegue horizontal al centro). Impresión dúplex "borde largo" (vertical): lo que está detrás de la contraportada
 * (mitad superior) es el interior derecho; detrás de la portada (mitad inferior), el interior izquierdo. Los paneles del reverso van girados 90° en
 * sentido contrario porque al voltear la hoja el eje X se espeja.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { COLORS as C, logoSvg } from "./marca-logos.mjs";
import { CSS, H, W, i1, i2, i3, state } from "./tarjeta-ideas.mjs";

const OUT = join(homedir(), "Desktop/CaroSaez-Entrega/tarjetas-para-imprimir");
const TMP = join(OUT, ".tmp");
mkdirSync(TMP, { recursive: true });
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const COBRE = "#b5764f";
const SPARK = "M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z";
const star = (s, c) => `<svg viewBox="0 0 24 24" style="width:${s}mm;height:${s}mm;display:block"><path fill="${c}" d="${SPARK}"/></svg>`;
const logo = (kind, color, w) => `<div class="lg" style="width:${w}mm">${logoSvg(kind, "tinta").replaceAll(C.ink, color)}</div>`;
const url = (c) => `<span class="cap" style="position:absolute;left:0;right:0;bottom:9mm;color:${c}">carosaez.cl · @carosaez.cl</span>`;

/** Contraportadas (el interior y la portada vienen de tarjeta-ideas.mjs). */
export const backs = {
  1: () => `<div class="art"><div style="position:absolute;left:0;right:0;top:56mm;display:flex;justify-content:center">${star(3.2, C.gold)}</div>${url(C.taupe)}</div>`,
  2: () => `<div class="art"><div style="position:absolute;inset:6mm;border:.25mm solid ${COBRE};opacity:.85"></div>
    <div style="position:absolute;left:0;right:0;top:50mm;display:flex;justify-content:center">${logo("monograma", C.bronze, 18)}</div>${url(C.taupe)}</div>`,
  3: () => `<div class="art"><div style="position:absolute;left:0;right:0;top:50mm;display:flex;justify-content:center">${logo("monograma", C.bronze, 18)}</div>${url(C.taupe)}</div>`,
};
export const ideas = { 1: { name: "1-Sello-seco", i: i1 }, 2: { name: "2-Olivo-y-cobre", i: i2 }, 3: { name: "3-Mensaje-editorial", i: i3 } };

const RW = 125, RH = 230; // región plegable girada (mm)
/** Mitad de la región (125 × 115) con un panel de 115 × 125 girado ±90°. */
const half = (panelHtml, top, dir) => `<div style="position:absolute;left:0;top:${top}mm;width:${RW}mm;height:${W}mm">
  <div style="position:absolute;left:${(RW - W) / 2}mm;top:${(W - H) / 2}mm;width:${W}mm;height:${H}mm;transform:rotate(${dir}deg)">${panelHtml}</div></div>`;

function marks(x0, y0) {
  const o = 2, l = 5, s = 'stroke="#444" stroke-width=".15"';
  const x1 = x0 + RW, y1 = y0 + RH, yf = y0 + W;
  const corner = [[x0, y0, -1, -1], [x1, y0, 1, -1], [x0, y1, -1, 1], [x1, y1, 1, 1]].map(([px, py, dx, dy]) => `<path d="M${px + dx * o} ${py}h${dx * l}M${px} ${py + dy * o}v${dy * l}" ${s}/>`).join("");
  const fold = `<path d="M${x0 - o - l} ${yf}h${l}M${x1 + o} ${yf}h${l}" stroke="#444" stroke-width=".15" stroke-dasharray="1 .8"/>`;
  return corner + fold;
}

const label = (txt, x, y, rot = -90) => `<div style="position:absolute;left:${x}mm;top:${y}mm;transform:translate(-50%,-50%) rotate(${rot}deg);font:500 5.2pt Mont;letter-spacing:.16em;color:#8b8b8b;white-space:nowrap">${txt}</div>`;

export async function side(pw, ph, n, lado, I = ideas[n]?.i, back = backs[n]) {
  const x0 = (pw - RW) / 2, y0 = (ph - RH) / 2;
  const [top, bottom, dir, tl, bl] = lado === 1
    ? [back(), await I.cover(), 90, "CONTRAPORTADA", "PORTADA"]
    : [await I.right(), await I.left(), -90, "INTERIOR DERECHO (dedicatoria)", "INTERIOR IZQUIERDO"];
  const head = lado === 1
    ? "LADO 1 de 2 · EXTERIOR · imprimir al 100 % (sin «ajustar a página») · dúplex: voltear por el borde largo"
    : "LADO 2 de 2 · INTERIOR · puede salir con un desfase de ±1 mm: no pasa nada, no hay bordes ni fondos que alinear";
  return `<section style="position:relative;width:${pw}mm;height:${ph}mm;overflow:hidden;page-break-after:always">
    <svg viewBox="0 0 ${pw} ${ph}" width="${pw}mm" height="${ph}mm" style="position:absolute;left:0;top:0">${marks(x0, y0)}</svg>
    <div style="position:absolute;left:${x0}mm;top:${y0}mm;width:${RW}mm;height:${RH}mm">${half(top, 0, dir)}${half(bottom, W, dir)}</div>
    ${label(tl, x0 - 11, y0 + W / 2)}${label(bl, x0 - 11, y0 + W + W / 2)}
    <div style="position:absolute;left:0;right:0;top:${Math.max(3, y0 / 2 - 2)}mm;text-align:center;font:400 5.6pt Mont;color:#8a8a8a;letter-spacing:.04em">${head}</div>
    <div style="position:absolute;left:0;right:0;bottom:${Math.max(3, y0 / 2 - 2)}mm;text-align:center;font:400 5.4pt Mont;color:#8a8a8a;letter-spacing:.04em">Cortar por las marcas · marcar el pliegue (línea punteada) con regla y punta sin tinta · doblar con la PORTADA hacia afuera</div>
  </section>`;
}

export const papers = { A4: [210, 297], Oficio: [216, 330] };
export const HTML_PAGE = (pw, ph, inner) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
      @page{size:${pw}mm ${ph}mm;margin:0}html,body{background:#fff}.page{display:none}.hand-area{border:none!important;color:transparent!important}</style></head><body>${inner}</body></html>`;
export function toPdf(htmlPath, out) { execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${out}`, "--virtual-time-budget=15000", `file://${htmlPath}`], { stdio: "ignore" }); }
export const TMP_DIR = TMP;
async function main() {
  state.print = true;
for (const [n, { name }] of Object.entries(ideas)) {
  for (const [pname, [pw, ph]] of Object.entries(papers)) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
      @page{size:${pw}mm ${ph}mm;margin:0}html,body{background:#fff}.page{display:none}.hand-area{border:none!important;color:transparent!important}</style></head><body>${await side(pw, ph, Number(n), 1)}${await side(pw, ph, Number(n), 2)}</body></html>`;
    const hp = join(TMP, `${name}-${pname}.html`);
    writeFileSync(hp, html);
    execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${join(OUT, `Tarjeta-${name}-${pname}.pdf`)}`, "--virtual-time-budget=15000", `file://${hp}`], { stdio: "ignore" });
    console.log("ok", name, pname);
  }
}

  rmSync(TMP, { recursive: true, force: true });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
