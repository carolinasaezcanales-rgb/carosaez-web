/**
 * Banda kraft de la caja de regalo (lleva el logotipo de la web, potenciado) — PDF vectorial A4 listo para imprimir.
 *   node scripts/branding/banda-kraft.mjs [salida.pdf]
 * Páginas: 1 vista previa · 2 hoja de impresión (tinta oscura sobre kraft) · 3 placa para foil/hot-stamping (negro 100 %).
 * Medidas editables abajo (BW × BL en mm). Chrome headless + fuentes de marca (Playfair Display, Montserrat).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { tmpdir } from "node:os";

const OUT = resolve(process.argv[2] ?? `${process.env.HOME}/Desktop/CaroSaez-Entrega/etiquetas/Banda-Kraft-CaroSaez.pdf`);
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BW = 38; // ancho de la banda (mm)
const BL = 170; // largo: caída frontal 36 + tapa 90 + caída trasera 36 + traslape 8
const SERIF = "'Playfair Display', Georgia, serif";
const SANS = "'Montserrat', Arial, sans-serif";
const SPARK = "M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z";

/** Ramita de olivo en línea fina (mm). Crece hacia arriba desde (0,0); `dir` = 1 inclina a la derecha, -1 a la izquierda. */
function sprig(len, dir, sw, color) {
  const lean = 3.2 * dir;
  const pt = (t) => {
    // Bézier cuadrática: (0,0) → control (lean*1.6,-len/2) → (lean, -len)
    const x = 2 * (1 - t) * t * lean * 1.6 + t * t * lean;
    const y = -len * t;
    return [x, y];
  };
  const leafPath = (l, w) => `M0 0C${l * 0.28} ${-w} ${l * 0.72} ${-w * 0.9} ${l} 0C${l * 0.72} ${w * 0.9} ${l * 0.28} ${w} 0 0Z`;
  const leaves = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const t = 0.16 + (i / n) * 0.74;
    const [x, y] = pt(t);
    const size = 1 - i * 0.07;
    for (const side of [-1, 1]) {
      if (i % 2 === 0 && side === 1) continue; // alternas, como el olivo
      if (i % 2 === 1 && side === -1) continue;
      const l = 11 * size, w = 2.5 * size;
      const a = -90 + side * 48;
      leaves.push(`<g transform="translate(${x} ${y}) rotate(${a})"><path d="${leafPath(l, w)}"/><path d="M0 0L${l * 0.8} 0" stroke-width="${sw * 0.6}"/></g>`);
    }
  }
  const [tx, ty] = pt(1);
  leaves.push(`<g transform="translate(${tx} ${ty}) rotate(-90)"><path d="${leafPath(10, 2.3)}"/><path d="M0 0L8 0" stroke-width="${sw * 0.6}"/></g>`);
  return `<g fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="M0 0Q${lean * 1.6} ${-len / 2} ${lean} ${-len}"/>${leaves.join("")}</g>`;
}
const star = (cx, cy, s, c) => `<path fill="${c}" transform="translate(${cx - s / 2} ${cy - s / 2}) scale(${s / 24})" d="${SPARK}"/>`;

/** La banda completa en SVG (mm). `c` tinta principal. */
function band(c, { bg = null } = {}) {
  const cx = BW / 2;
  const mid = 85; // centro de la tapa
  return `<svg viewBox="0 0 ${BW} ${BL}" width="${BW}mm" height="${BL}mm" xmlns="http://www.w3.org/2000/svg" style="display:block">
  ${bg ? `<rect width="${BW}" height="${BL}" fill="${bg}"/>` : ""}
  <!-- filetes de remate -->
  <g stroke="${c}" fill="none">
    <path d="M${cx - 9} 3.6H${cx + 9}" stroke-width=".25"/><path d="M${cx - 5} 5H${cx + 5}" stroke-width=".14" opacity=".7"/>
    <path d="M${cx - 9} ${BL - 3.6}H${cx + 9}" stroke-width=".25"/><path d="M${cx - 5} ${BL - 5}H${cx + 5}" stroke-width=".14" opacity=".7"/>
  </g>
  <!-- ramitas que enmarcan el logotipo (puntas hacia afuera) -->
  <g transform="translate(${cx - 3} ${mid - 17}) rotate(0)">${sprig(34, -1, 0.28, c)}</g>
  <g transform="translate(${cx + 3} ${mid + 17}) scale(1 -1)">${sprig(34, 1, 0.28, c)}</g>
  <!-- ornamento superior e inferior de las caídas -->
  ${star(cx, 17, 3, c)}${star(cx, BL - 17, 3, c)}
  <g stroke="${c}" stroke-width=".18" opacity=".7"><path d="M${cx - 8} 17H${cx - 3}"/><path d="M${cx + 3} 17H${cx + 8}"/><path d="M${cx - 8} ${BL - 17}H${cx - 3}"/><path d="M${cx + 3} ${BL - 17}H${cx + 8}"/></g>
  <!-- logotipo de la web: Caro Sáez + filete con estrella + JOYAS -->
  <text x="${cx}" y="${mid - 1.2}" text-anchor="middle" font-family="${SERIF}" font-size="8.2" letter-spacing="-.25" fill="${c}">Caro Sáez</text>
  <g stroke="${c}" stroke-width=".2" opacity=".75"><path d="M${cx - 14.5} ${mid + 3.2}H${cx - 2.6}"/><path d="M${cx + 2.6} ${mid + 3.2}H${cx + 14.5}"/></g>
  ${star(cx, mid + 3.2, 2.6, c)}
  <text x="${cx + 0.8}" y="${mid + 8.6}" text-anchor="middle" font-family="${SANS}" font-size="2.35" font-weight="500" letter-spacing="1.45" fill="${c}">JOYAS</text>
  <text x="${cx + 0.4}" y="${mid + 13.4}" text-anchor="middle" font-family="${SANS}" font-size="1.45" font-weight="500" letter-spacing=".42" fill="${c}" opacity=".85">CAROSAEZ.CL</text>
</svg>`;
}

const KRAFT = "linear-gradient(135deg,#cfae85,#bd9669)";
const COPPER = "#b5683a";
const DARK = "#3b322a";

const page = (inner, cls = "") => `<section class="page ${cls}">${inner}</section>`;
const label = (t, s = 2.2, style = "") => `<div style="font-family:${SANS};font-size:${s}mm;letter-spacing:.14em;text-transform:uppercase;${style}">${t}</div>`;

/* 1 — vista previa */
const preview = page(`
  <div style="position:absolute;inset:0;background:#faf7f2"></div>
  <div style="position:absolute;left:0;right:0;top:16mm;text-align:center">
    <div style="font-family:${SERIF};font-size:11mm;color:#87674a">Banda de la caja de regalo</div>
    <div style="margin-top:2mm;font-family:${SANS};font-size:2.6mm;letter-spacing:.3em;color:#7a6e60;text-transform:uppercase">Papel kraft · foil cobre o tinta oscura · ${BW} × ${BL} mm</div>
  </div>
  <div style="position:absolute;left:18mm;top:50mm;width:${BW + 8}mm;height:${BL + 8}mm;background:${KRAFT};box-shadow:0 1.2mm 3mm rgba(60,40,20,.25);display:flex;align-items:center;justify-content:center">${band(COPPER)}</div>
  <div style="position:absolute;left:${18 + BW + 8 + 14}mm;top:50mm;width:${BW + 8}mm;height:${BL + 8}mm;background:${KRAFT};box-shadow:0 1.2mm 3mm rgba(60,40,20,.25);display:flex;align-items:center;justify-content:center">${band(DARK)}</div>
  <div style="position:absolute;left:${18 + 2 * (BW + 8) + 28}mm;top:56mm;width:${210 - (18 + 2 * (BW + 8) + 28) - 14}mm;font-family:${SANS};font-size:2.5mm;line-height:1.7;color:#3b322a">
    ${label("Cómo está pensada", 2.2, "color:#87674a;margin-bottom:2.5mm")}
    <p style="margin:0 0 3mm"><b>Logotipo de la web</b> («Caro Sáez» en Playfair Display, filete con estrella y «JOYAS»), más grande y centrado sobre la tapa.</p>
    <p style="margin:0 0 3mm"><b>Dos ramitas de olivo</b> en línea fina enmarcan el logotipo, como en la banda original.</p>
    <p style="margin:0 0 3mm"><b>Remates con estrella</b> en las caídas de la tapa y «carosaez.cl» discreto.</p>
    ${label("Medidas", 2.2, "color:#87674a;margin:6mm 0 2.5mm")}
    <p style="margin:0 0 3mm">Caída frontal 36 mm · tapa 90 mm · caída trasera 36 mm · traslape 8 mm.<br>El logotipo queda a 85 mm del borde: justo al centro de la tapa de 9 × 9 cm.</p>
    ${label("Impresión", 2.2, "color:#87674a;margin:6mm 0 2.5mm")}
    <p style="margin:0 0 3mm">Izquierda: foil o tinta cobre. Derecha: una sola tinta oscura. Las páginas 2 y 3 traen la hoja lista (4 bandas) y la placa negra para el foil.</p>
  </div>
`);

/* 2 y 3 — hojas de impresión (4 bandas con marcas de corte) */
function sheet(color, bg, footer, plate) {
  const gap = 10;
  const total = 4 * BW + 3 * gap;
  const x0 = (210 - total) / 2;
  const y0 = (297 - BL) / 2;
  const bands = Array.from({ length: 4 }, (_, i) => {
    const x = x0 + i * (BW + gap);
    const marks = [
      [x - 3, y0, x - 0.6, y0], [x + BW + 0.6, y0, x + BW + 3, y0],
      [x - 3, y0 + BL, x - 0.6, y0 + BL], [x + BW + 0.6, y0 + BL, x + BW + 3, y0 + BL],
      [x, y0 - 3, x, y0 - 0.6], [x, y0 + BL + 0.6, x, y0 + BL + 3],
      [x + BW, y0 - 3, x + BW, y0 - 0.6], [x + BW, y0 + BL + 0.6, x + BW, y0 + BL + 3],
    ];
    return `<div style="position:absolute;left:${x}mm;top:${y0}mm;width:${BW}mm;height:${BL}mm;${bg ? `outline:.15mm dashed #9a8a78;outline-offset:0` : ""}">${band(color)}</div>
    <svg viewBox="0 0 210 297" style="position:absolute;left:0;top:0;width:210mm;height:297mm" stroke="#000" stroke-width=".18" fill="none">${marks.map(([a, b, c2, d]) => `<path d="M${a} ${b}L${c2} ${d}"/>`).join("")}</svg>`;
  }).join("");
  return page(`
    <div style="position:absolute;left:0;right:0;top:12mm;text-align:center">${label(footer, 2.4, "color:#6b5a4a")}</div>
    ${bands}
    <div style="position:absolute;left:0;right:0;bottom:12mm;text-align:center">${label(plate ? "Placa para foil · negro 100 % · sin fondo · no escalar" : "Imprimir al 100 % (sin ajustar a página) · cortar en las marcas", 2.2, "color:#8b7b6b")}</div>
  `, plate ? "plate" : "");
}
const printKraft = sheet(DARK, true, "Hoja de impresión · papel kraft adhesivo · tinta oscura", false);
const plateFoil = sheet("#000", false, "Placa para foil / hot-stamping cobre · vector", true);

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Banda kraft · Caro Sáez Joyas</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600&family=Playfair+Display:ital,wght@0,400;0,500;1,400&display=block" rel="stylesheet">
<style>
@page{size:210mm 297mm;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{position:relative;width:210mm;height:297mm;overflow:hidden;background:#fff;page-break-after:always;break-after:page}
.page:last-child{page-break-after:auto;break-after:auto}
</style></head><body>${preview}${printKraft}${plateFoil}</body></html>`;

mkdirSync(dirname(OUT), { recursive: true });
const htmlPath = resolve(process.env.BANDA_HTML ?? `${tmpdir()}/banda-kraft-carosaez.html`);
writeFileSync(htmlPath, html);
console.log("HTML:", htmlPath);
execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${OUT}`, "--virtual-time-budget=20000", `file://${htmlPath}`], { stdio: "ignore" });
console.log("PDF:", OUT);
