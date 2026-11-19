/**
 * Tarjeta dedicatoria PERSONALIZADA de un pedido (11,5 × 12,5 cm, plegada, doble cara), lista para imprimir.
 * Interior izquierdo: el significado de la joya. Interior derecho: «Para …», el mensaje de quien la regala y su firma.
 *   node scripts/branding/tarjeta-pedido.mjs [pedido.json]
 * pedido.json: { "para": "Martina", "de": "Camila", "mensaje": "…", "producto": { "nombre": "…", "significado": "…" } }
 * Opciones: --idea 1|2|3 (diseño: sello seco, olivo y cobre, mensaje editorial). Sin argumento usa el pedido de ejemplo. Salida: ~/Desktop/CaroSaez-Entrega/tarjetas-para-imprimir/Pedido-<para>-<A4|Oficio>.pdf
 */
import { readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { COLORS as C } from "./marca-logos.mjs";
import { COBRE, i1, i2, i3, sprig, sprigSvg, state } from "./tarjeta-ideas.mjs";
import { HTML_PAGE, backs, papers, side, toPdf, TMP_DIR } from "./tarjeta-imprimir.mjs";

const OUT = join(homedir(), "Desktop/CaroSaez-Entrega/tarjetas-para-imprimir");
const SPARK = "M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z";
const star = (s, c) => `<svg viewBox="0 0 24 24" style="width:${s}mm;height:${s}mm;display:block"><path fill="${c}" d="${SPARK}"/></svg>`;
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");

const EJEMPLO = {
  para: "Martina",
  de: "Camila",
  mensaje: "Por cada momento que brillamos juntas.\nGracias por ser mi lugar favorito.",
  producto: {
    nombre: "Collar Corazón de Miel",
    significado: "Un corazón de cristal champagne, del color de la miel a contraluz. Es el cariño que se queda: dulce, luminoso y distinto según cómo le dé la luz, como las personas que más queremos.",
    significadoCorto: "Un corazón de cristal champagne, del color de la miel a contraluz. Es el cariño que se queda: dulce y luminoso.",
  },
};
const argv = process.argv.slice(2);
const ia = argv.indexOf("--idea");
const IDEA = ia >= 0 ? Number(argv[ia + 1]) : 1;
const file = argv.find((a, i) => a.endsWith(".json") && i !== ia + 1);
const pedido = file ? JSON.parse(readFileSync(file, "utf8")) : EJEMPLO;

export function panelesPedido(p, idea = 1) {
  const ramos = `<div style="position:absolute;left:50%;top:8mm;transform:translateX(-50%)">${sprigSvg(30, 20, `<g transform="translate(13 19)">${sprig(15, -1, 0.25, COBRE)}</g><g transform="translate(17 19)">${sprig(15, 1, 0.25, COBRE)}</g>`)}</div>`;
  const marco = `<div style="position:absolute;inset:6mm;border:.25mm solid ${COBRE};opacity:.85"></div><div style="position:absolute;inset:8mm;border:.12mm solid ${COBRE};opacity:.5"></div>`;
  const left = () => `<div class="art half">
    <div class="cap" style="position:absolute;left:0;right:0;top:15mm;color:${C.gold}">El significado de tu joya</div>
    <div style="position:absolute;left:12mm;right:12mm;top:27mm;text-align:center;font:italic 6mm/1.15 Playfair;color:${C.bronze}">${esc(p.producto.nombre)}</div>
    <div style="position:absolute;left:0;right:0;top:48mm;display:flex;justify-content:center;gap:3mm;align-items:center"><i style="width:12mm;height:.2mm;background:${C.gold}"></i>${star(2.8, C.gold)}<i style="width:12mm;height:.2mm;background:${C.gold}"></i></div>
    <div style="position:absolute;left:13mm;right:13mm;top:57mm;text-align:center;font:400 3.2mm/1.65 Mont;color:${C.ink}">${esc(p.producto.significado)}</div>
    <div class="cap" style="position:absolute;left:0;right:0;bottom:10mm;color:${C.taupe}">Caro Sáez · Joyas</div></div>`;
  const right = () => `<div class="art half">
    <div style="position:absolute;left:14mm;right:14mm;top:17mm;font:italic 7mm/1.1 Playfair;color:${C.bronze}">Para ${esc(p.para)},</div>
    <div style="position:absolute;left:14mm;right:14mm;top:34mm;font:italic 4.1mm/1.6 Playfair;color:${C.ink}">${esc(p.mensaje)}</div>
    <div style="position:absolute;left:14mm;right:14mm;top:78mm;text-align:right;font:italic 4.2mm/1.4 Playfair;color:${C.bronze}">Con cariño,<br>${esc(p.de)}</div>
    <div style="position:absolute;left:14mm;right:14mm;bottom:23mm;height:.2mm;background:${C.beige}"></div>
    <div class="msg" style="position:absolute;left:0;right:0;bottom:12mm;text-align:center;font-size:3.3mm">Que cada vez que la uses<br>recuerdes lo increíble que eres.</div></div>`;
  const cuidado = `<div style="position:absolute;left:13mm;right:13mm;top:50mm"><div class="cap" style="position:static;color:${C.gold};text-align:center">Cuida tu joya</div><ul class="care" style="margin-top:3mm"><li>Evita perfumes y cremas.</li><li>Quítala para bañarte y hacer deporte.</li><li>Límpiala con un paño suave y seco.</li><li>Guárdala en su bolsita.</li></ul></div>`;
  if (idea === 2) {
    const L = left, R = right;
    return { cover: i2.cover, left: async () => (await L()).replace('<div class="art half">', `<div class="art half">${marco}${ramos}`).replace("top:15mm", "top:30mm").replace("top:27mm", "top:39mm").replace("top:48mm", "top:58mm").replace("top:57mm", "top:66mm").replace("font:400 3.2mm/1.65", "font:400 3mm/1.6"), right: R };
  }
  if (idea === 3) {
    const L = left, R = right;
    const corto = () => p.producto.significadoCorto ?? p.producto.significado.split(/(?<=\.)\s/)[0];
    return { cover: i3.cover, left: async () => (await L()).replace("top:15mm", "top:12mm").replace("top:27mm", "top:21mm").replace("top:48mm", "top:34mm").replace("top:57mm", "top:41mm").replace("font:400 3.2mm/1.65", "font:400 3mm/1.55").replace(esc(p.producto.significado), esc(corto())).replace('<div class="cap" style="position:absolute;left:0;right:0;bottom:10mm;color:${C.taupe}">Caro Sáez · Joyas</div>', "").replace(/<\/div>$/, cuidado.replace("top:50mm", "top:68mm") + "</div>"), right: R };
  }
  return { cover: i1.cover, left, right };
}

state.print = true;
mkdirSync(TMP_DIR, { recursive: true });
const I = panelesPedido(pedido, IDEA);
const IDEAS_BACK = { 1: 1, 2: 2, 3: 3 };
const slug = pedido.para.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-");
for (const [pname, [pw, ph]] of Object.entries(papers)) {
  const html = HTML_PAGE(pw, ph, (await side(pw, ph, IDEA, 1, I, backs[IDEA])) + (await side(pw, ph, IDEA, 2, I, backs[IDEA])));
  const hp = join(TMP_DIR, `pedido-${IDEA}-${pname}.html`);
  writeFileSync(hp, html);
  toPdf(hp, join(OUT, `Pedido-${slug}-diseno${IDEA}-${pname}.pdf`));
  console.log("ok", `Pedido-${slug}-diseno${IDEA}-${pname}.pdf`);
}
rmSync(TMP_DIR, { recursive: true, force: true });
