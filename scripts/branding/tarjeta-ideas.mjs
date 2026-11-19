/**
 * 3 ideas de branding para la tarjeta dedicatoria que va dentro de la caja (11,5 × 12,5 cm cerrada, plegada; 23 × 12,5 abierta).
 *   node scripts/branding/tarjeta-ideas.mjs   →  ~/Desktop/CaroSaez-Entrega/etiquetas/Tarjeta-3-ideas-CaroSaez.pdf
 */
import { execFileSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { COLORS as C, logoSvg } from "./marca-logos.mjs";

const require = createRequire(import.meta.url);
const QR = require("qrcode");
const FONTS = join(import.meta.dirname, "../../src/assets/fonts");
const OUT = join(homedir(), "Desktop/CaroSaez-Entrega/etiquetas");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const W = 115, H = 125; // tarjeta cerrada (mm)
export const COBRE = "#b5764f", PAPEL = "#f6f0e4", EMB = "#e4d8c3";
const SPARK = "M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z";

const star = (s, c) => `<svg viewBox="0 0 24 24" style="width:${s}mm;height:${s}mm;display:block"><path fill="${c}" d="${SPARK}"/></svg>`;
export function sprig(len, dir, sw, color) {
  const lean = 3.2 * dir;
  const pt = (t) => [2 * (1 - t) * t * lean * 1.6 + t * t * lean, -len * t];
  const leaf = (l, w) => `M0 0C${l * 0.28} ${-w} ${l * 0.72} ${-w * 0.9} ${l} 0C${l * 0.72} ${w * 0.9} ${l * 0.28} ${w} 0 0Z`;
  const leaves = [];
  for (let i = 0; i < 6; i++) {
    const t = 0.14 + (i / 6) * 0.76;
    const [x, y] = pt(t);
    const size = 1 - i * 0.06;
    for (const side of [-1, 1]) {
      if ((i % 2 === 0) === (side === 1)) continue;
      const l = (len / 3.1) * size, w = l * 0.23;
      leaves.push(`<g transform="translate(${x} ${y}) rotate(${-90 + side * 48})"><path d="${leaf(l, w)}"/><path d="M0 0L${l * 0.8} 0" stroke-width="${sw * 0.6}"/></g>`);
    }
  }
  const [tx, ty] = pt(1);
  leaves.push(`<g transform="translate(${tx} ${ty}) rotate(-90)"><path d="${leaf(len / 3.4, len / 15)}"/></g>`);
  return `<g fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="M0 0Q${lean * 1.6} ${-len / 2} ${lean} ${-len}"/>${leaves.join("")}</g>`;
}
/** SVG de un ramo (mm) con n ramitas. */
export const sprigSvg = (w, h, inner) => `<svg viewBox="0 0 ${w} ${h}" style="width:${w}mm;height:${h}mm;display:block;overflow:visible">${inner}</svg>`;

/** Logo con color propio (parte de la variante «tinta», cuyo único color es #3b322a). */
const logo = (kind, color, w, extra = "") => `<div class="lg" style="width:${w}mm;${extra}">${logoSvg(kind, "tinta").replaceAll(C.ink, color)}</div>`;

async function qr(text, color) {
  const svg = await QR.toString(text, { type: "svg", margin: 0, color: { dark: color, light: "#00000000" } });
  return svg.replace(/<svg /, '<svg style="width:100%;height:100%;display:block" ');
}

const grainSvg = "<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' seed='4'/><feColorMatrix values='0 0 0 0 .45  0 0 0 0 .38  0 0 0 0 .28  0 0 0 .22 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>";
const grain = `url('data:image/svg+xml;utf8,${encodeURIComponent(grainSvg)}')`;
/** state.print = true quita el fondo de papel y los efectos de maqueta: se imprime solo la tinta, el papel ya es el fondo. */
export const state = { print: false };
const paper = (extra = "") => state.print ? "" : `background:${PAPEL};background-image:${grain};box-shadow:0 .8mm 2.4mm rgba(60,45,30,.22),0 .1mm .3mm rgba(60,45,30,.25);${extra}`;
/** Relieve/sello seco: tono sobre tono con luz y sombra. */
const DEB = () => state.print ? "" : `filter:drop-shadow(.22mm .22mm 0 rgba(255,255,255,.85)) drop-shadow(-.18mm -.18mm 0 rgba(90,70,45,.28))`;

const guide = (w, label) => `<div style="display:flex;align-items:flex-end;gap:2mm;width:${w}mm"><span class="hand">${label}</span><i style="flex:1;border-bottom:.2mm solid ${C.beige};height:0;margin-bottom:.8mm"></i></div>`;
const MENSAJE = `Que cada vez que la uses<br>recuerdes lo increíble que eres.`;

/* ============ IDEA 1 · SELLO (minimal, relieve) ============ */
export const i1 = {
  cover: () => `<div class="art" style="${paper()}"><div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;${DEB()}">${logo("sello", state.print ? "#c9b99f" : EMB, 56)}</div>
    <div class="cap" style="bottom:9mm;color:${C.taupe}">Caro Sáez · Joyas</div></div>`,
  left: () => `<div class="art half" style="${paper("box-shadow:none")}"><div style="position:absolute;left:0;right:0;bottom:11mm;display:flex;justify-content:center">${star(3.2, C.gold)}</div>
    <div style="position:absolute;left:12mm;right:12mm;top:12mm;text-align:center" class="cap" >&nbsp;</div></div>`,
  right: () => `<div class="art half" style="${paper("box-shadow:none")}">
    <div style="position:absolute;left:13mm;right:13mm;top:16mm">${guide(89, "Para")}</div>
    <div style="position:absolute;left:13mm;right:13mm;top:30mm"><div class="hand-area">tu mensaje escrito a mano</div></div>
    <div class="msg" style="position:absolute;left:0;right:0;bottom:22mm;text-align:center">${MENSAJE}</div>
    <div style="position:absolute;left:0;right:0;bottom:12mm;display:flex;flex-direction:column;align-items:center;gap:1.4mm">${star(2.4, C.gold)}<span class="cap" style="color:${C.bronze}">Caro Sáez · Joyas</span></div></div>`,
};

/* ============ IDEA 2 · OLIVO Y COBRE (botánica, foil) ============ */
const ramo = (len, c) => sprigSvg(26, len + 4, `<g transform="translate(13 ${len + 2})">${sprig(len, -1, 0.3, c)}</g>`);
export const i2 = {
  cover: () => `<div class="art" style="${paper()}">
    <div style="position:absolute;inset:6mm;border:.25mm solid ${COBRE};opacity:.85"></div><div style="position:absolute;inset:8mm;border:.12mm solid ${COBRE};opacity:.5"></div>
    <div style="position:absolute;left:50%;top:18mm;transform:translateX(-50%)">${sprigSvg(40, 38, `<g transform="translate(19 36) scale(1 1)">${sprig(34, -1, 0.3, COBRE)}</g><g transform="translate(23 36)">${sprig(34, 1, 0.3, COBRE)}</g>`)}</div>
    <div style="position:absolute;left:0;right:0;top:63mm;display:flex;justify-content:center">${logo("principal", C.bronze, 56)}</div>
    <div style="position:absolute;left:0;right:0;bottom:15mm;display:flex;justify-content:center">${star(3, COBRE)}</div></div>`,
  left: () => `<div class="art half" style="${paper("box-shadow:none")}">
    <div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);opacity:.9">${sprigSvg(44, 70, `<g transform="translate(20 66)">${sprig(62, -1, 0.34, COBRE)}</g><g transform="translate(26 66)">${sprig(62, 1, 0.34, COBRE)}</g>`)}</div>
    <div class="cap" style="position:absolute;left:0;right:0;bottom:10mm;color:${C.taupe}">Con cariño</div></div>`,
  right: () => `<div class="art half" style="${paper("box-shadow:none")}">
    <div style="position:absolute;left:13mm;right:13mm;top:16mm">${guide(89, "Para")}</div>
    <div style="position:absolute;left:13mm;right:13mm;top:30mm"><div class="hand-area">tu mensaje escrito a mano</div></div>
    <div class="msg" style="position:absolute;left:0;right:0;bottom:23mm;text-align:center">${MENSAJE}</div>
    <div style="position:absolute;left:0;right:0;bottom:11mm;display:flex;justify-content:center">${logo("principal", C.bronze, 26)}</div></div>`,
};

/* ============ IDEA 3 · MENSAJE EDITORIAL (frase + cuidado) ============ */
export const i3 = {
  cover: () => `<div class="art" style="${paper()}">
    <div style="position:absolute;left:12mm;right:12mm;top:24mm;text-align:center;font:italic 6.6mm/1.2 Playfair;color:${C.ink}">Más que joyas, <span style="color:${C.bronze}">pequeños recordatorios</span> de lo increíble que eres.</div>
    <div style="position:absolute;left:0;right:0;top:78mm;display:flex;justify-content:center;gap:3mm;align-items:center"><i style="width:14mm;height:.2mm;background:${C.gold}"></i>${star(3.2, C.gold)}<i style="width:14mm;height:.2mm;background:${C.gold}"></i></div>
    <div style="position:absolute;left:0;right:0;bottom:12mm;display:flex;justify-content:center">${logo("principal", C.bronze, 30)}</div></div>`,
  left: async () => `<div class="art half" style="${paper("box-shadow:none")}">
    <div style="position:absolute;left:12mm;right:12mm;top:13mm"><div class="cap" style="color:${C.goldDeep ?? C.gold};text-align:left">Cuida tu joya</div>
      <ul class="care"><li>Evita el contacto con perfumes y cremas.</li><li>Quítala para bañarte y hacer deporte.</li><li>Límpiala con un paño suave y seco.</li><li>Guárdala en su bolsita, lejos de otras joyas.</li></ul></div>
    <div style="position:absolute;left:12mm;bottom:12mm;display:flex;align-items:center;gap:3mm"><div style="width:14mm;height:14mm">${await qr("https://carosaez.cl", C.bronze)}</div><span class="cap" style="text-align:left;line-height:1.6;color:${C.taupe}">Más en<br>carosaez.cl</span></div></div>`,
  right: () => `<div class="art half" style="${paper("box-shadow:none")}">
    <div style="position:absolute;left:13mm;right:13mm;top:16mm">${guide(89, "Para")}</div>
    <div style="position:absolute;left:13mm;right:13mm;top:30mm"><div class="hand-area">tu mensaje escrito a mano</div></div>
    <div class="msg" style="position:absolute;left:0;right:0;bottom:21mm;text-align:center">${MENSAJE}</div>
    <div style="position:absolute;left:0;right:0;bottom:11mm;display:flex;flex-direction:column;align-items:center;gap:1.2mm">${star(2.4, C.gold)}<span class="cap" style="color:${C.bronze}">Caro Sáez · Joyas</span></div></div>`,
};


export const CSS = `
@font-face{font-family:Playfair;src:url("file://${FONTS}/PlayfairDisplay-Regular.ttf")}
@font-face{font-family:Playfair;font-style:italic;src:url("file://${FONTS}/PlayfairDisplay-Italic.ttf")}
@font-face{font-family:Mont;font-weight:400;src:url("file://${FONTS}/Montserrat-Regular.ttf")}
@font-face{font-family:Mont;font-weight:500;src:url("file://${FONTS}/Montserrat-Medium.ttf")}
@page{size:297mm 210mm;margin:0}
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Mont;color:${C.ink};font-size:9.5pt;line-height:1.5}
.page{width:297mm;height:210mm;position:relative;overflow:hidden;page-break-after:always;background:${C.cream};padding:18mm 20mm 14mm}
header{position:absolute;left:20mm;right:20mm;top:9mm;display:flex;justify-content:space-between;color:${C.taupe}}
.eb{font-weight:500;letter-spacing:.28em;text-transform:uppercase;font-size:7.5pt;color:${C.gold}}.pn{font-size:8pt}
footer{position:absolute;left:20mm;right:20mm;bottom:6mm;display:flex;justify-content:space-between;font-size:6.8pt;letter-spacing:.18em;text-transform:uppercase;color:${C.taupe};border-top:.2mm solid ${C.beige};padding-top:2mm}
h1,h2{font-family:Playfair;font-weight:400;color:${C.bronze};letter-spacing:-.02em}
h2{font-size:23pt;margin:5mm 0 6mm}h2 em{color:${C.gold}}
.row{display:flex;gap:12mm;align-items:flex-start}figure figcaption{margin-top:3mm;font-size:6.6pt;letter-spacing:.16em;color:${C.taupe}}
.notes{display:flex;gap:9mm;margin-top:9mm;font-size:8.6pt}.notes>div{flex:1}.notes b{display:block;font-size:6.8pt;letter-spacing:.2em;text-transform:uppercase;color:${C.gold};margin-bottom:1mm}.notes p{color:${C.ink}}
.art{position:relative;width:${W}mm;height:${H}mm;overflow:hidden}.art.half{width:${W}mm}
.cap{font:500 2.1mm Mont;letter-spacing:.34em;text-transform:uppercase;text-align:center;position:absolute;left:0;right:0}
.cap[style*="position:absolute"]{position:absolute}.cap:not([style*="bottom"]):not([style*="top"]){position:static}
.msg{font:italic 3.7mm/1.5 Playfair;color:${C.ink}}
.hand{font:italic 3.7mm Playfair;color:${C.bronze}}
.hand-area{height:46mm;border:.15mm dashed ${C.beige};display:flex;align-items:center;justify-content:center;font:2.1mm Mont;letter-spacing:.2em;text-transform:uppercase;color:#cdbfaa}
.care{list-style:none;margin-top:4mm;font-size:3.1mm;line-height:1.55;color:${C.ink}}.care li{padding-left:4mm;margin-bottom:2.2mm;position:relative}.care li:before{content:"✦";position:absolute;left:0;color:${C.gold};font-size:2.4mm}
.lg svg{display:block;width:100%;height:auto}
.cover{display:flex;padding:0}.cv-l{width:150mm;padding:34mm 22mm 20mm;display:flex;flex-direction:column;justify-content:center}
.cv-r{flex:1;background:${C.blush};display:flex;align-items:center;justify-content:center;gap:10mm}
table{width:100%;border-collapse:collapse;font-size:9pt;margin-top:4mm}th{text-align:left;font-size:6.8pt;letter-spacing:.2em;text-transform:uppercase;color:${C.gold};border-bottom:.3mm solid ${C.bronze};padding:2mm}td{padding:2.6mm 2mm;border-bottom:.2mm solid ${C.beige};vertical-align:top}
`;

async function main() {
const S = 0.7;
const scaled = (w, h, inner) => `<div style="width:${w * S}mm;height:${h * S}mm"><div style="width:${w}mm;height:${h}mm;transform:scale(${S});transform-origin:0 0;position:relative">${inner}</div></div>`;
const show = async (idea) => `<div class="row">
  <figure>${scaled(W, H, await idea.cover())}<figcaption>PORTADA · 11,5 × 12,5 cm</figcaption></figure>
  <figure>${scaled(W * 2, H, `<div style="display:flex;box-shadow:0 .8mm 2.4mm rgba(60,45,30,.22);position:relative">${await idea.left()}${await idea.right()}<i style="position:absolute;left:${W}mm;top:0;bottom:0;width:.01mm;box-shadow:0 0 1.6mm .5mm rgba(80,60,40,.18)"></i></div>`)}<figcaption>INTERIOR ABIERTO · 23 × 12,5 cm (dedicatoria a mano a la derecha)</figcaption></figure></div>`;

const page = (n, title, tag, body, notes) => `<section class="page"><header><span class="eb">Tarjeta de regalo · Idea ${n} de 3</span><span class="pn">${n + 1}</span></header>
  <h2>${title} <em>${tag}</em></h2>${body}
  <div class="notes">${notes.map(([h, t]) => `<div><b>${h}</b><p>${t}</p></div>`).join("")}</div>
  <footer><span>Caro Sáez Joyas · Tarjeta dedicatoria</span><span>carosaez.cl</span></footer></section>`;

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
<section class="page cover">
  <div class="cv-l"><p class="eb">Tarjeta de regalo · Branding</p><h1 style="font-size:34pt;line-height:1.05;margin:6mm 0">Tres ideas para la tarjeta <em style="color:${C.gold}">dentro de la caja</em></h1>
    <p style="max-width:118mm;color:${C.taupe}">Tarjeta plegada de <b>11,5 × 12,5 cm</b> cerrada (23 × 12,5 cm abierta), en papel de textura suave, atada con cinta de lino. Cada idea resuelve la portada y el interior, con espacio para tu dedicatoria escrita a mano.</p>
    <p style="max-width:118mm;color:${C.taupe};margin-top:4mm;font-size:8.5pt">Si la medida correcta es otra (por ejemplo, 11 × 12 cm), avísame y ajusto los tres diseños.</p></div>
  <div class="cv-r">${scaled(W, H, await i1.cover())}</div>
</section>
${page(1, "Sello", "seco", await show(i1), [["Concepto", "Silencio y elegancia: el sello redondo de la marca grabado en relieve, tono sobre tono, como en una invitación. El interior queda limpio para que lo protagonice tu letra."], ["En casa", "Impresión a una tinta (bronce) solo en el interior, sobre opalina o papel ivory. La portada se deja lisa o con el sello impreso en beige muy suave."], ["Con imprenta", "Sello seco (blind emboss) en la portada: es el detalle que más eleva la tarjeta y se ve igual al de la foto de la caja."]])}
${page(2, "Olivo", "y cobre", await show(i2), [["Concepto", "La misma familia de la banda kraft de la caja: ramitas de olivo y el logotipo de la web, con filetes finos en cobre. Cálida, botánica, reconocible."], ["En casa", "Impresión en dos tintas (bronce + un naranja cobrizo cercano al foil) sobre ivory. Los filetes finos pueden perder definición en papel muy texturado: usar opalina."], ["Con imprenta", "Foil cobre en las ramitas y los filetes, igual que la banda. Es la opción más coherente con el packaging."]])}
${page(3, "Mensaje", "editorial", await show(i3), [["Concepto", "La frase de marca como protagonista de la portada y utilidad en el interior: consejos para cuidar la joya y un QR hacia la tienda. Menos ornamento, más contenido."], ["En casa", "Es la más fácil de imprimir: tipografía y líneas simples, sin relieves. Funciona bien en opalina 200 g o en oficio ivory."], ["Con imprenta", "Tinta bronce sobre papel texturado; opcional: foil dorado solo en la estrella."]])}
<section class="page"><header><span class="eb">Tarjeta de regalo · Comparación</span><span class="pn">5</span></header>
  <h2>Cuál elegir</h2>
  <table><tr><th></th><th>1 · Sello seco</th><th>2 · Olivo y cobre</th><th>3 · Mensaje editorial</th></tr>
  <tr><td><b>Personalidad</b></td><td>Sobria, de lujo silencioso</td><td>Cálida, botánica, de la familia de la banda</td><td>Expresiva, útil, conversacional</td></tr>
  <tr><td><b>Imprimible en casa</b></td><td>Sí (interior); el sello seco requiere imprenta</td><td>Sí, en dos tintas; el foil requiere imprenta</td><td>Sí, 100 %</td></tr>
  <tr><td><b>Con imprenta</b></td><td>Sello seco: más elegante</td><td>Foil cobre: más coherente con el packaging</td><td>Tinta bronce, opcional foil en la estrella</td></tr>
  <tr><td><b>Lo mejor</b></td><td>Se ve «caro» con muy poca tinta</td><td>Una sola identidad entre caja, banda y tarjeta</td><td>Aporta información y lleva al sitio (QR)</td></tr>
  <tr><td><b>Ojo con</b></td><td>El relieve no se puede hacer en casa</td><td>Los filetes finos piden buen papel</td><td>Menos «regalo», más «tarjeta de marca»</td></tr></table>
  <p style="margin-top:8mm;max-width:210mm"><b>Mi recomendación:</b> la idea 2 (Olivo y cobre) si quieres que caja, banda y tarjeta se vean como una sola familia, o la 1 si prefieres lo más sobrio. Puedes combinarlas: portada de la 1 con el interior de la 3.</p>
  <p style="margin-top:4mm;max-width:210mm;color:${C.taupe};font-size:8.6pt"><b>Rendimiento en casa:</b> abierta mide 23 × 12,5 cm, así que en una hoja A4 o en oficio entra una tarjeta por hoja (con la hoja girada); en imprenta, un pliego rinde varias. Cuando elijas, te entrego el archivo listo para imprimir, a doble cara, con las líneas de corte y de pliegue.</p>
  <footer><span>Caro Sáez Joyas · Tarjeta dedicatoria</span><span>carosaez.cl</span></footer></section>
</body></html>`;

const hp = join(OUT, ".tarjeta.html");
writeFileSync(hp, html);
execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${join(OUT, "Tarjeta-3-ideas-CaroSaez.pdf")}`, "--virtual-time-budget=15000", `file://${hp}`], { stdio: "ignore" });
rmSync(hp);
console.log("ok Tarjeta-3-ideas-CaroSaez.pdf");

}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
