/**
 * Manual de marca gráfica de Caro Sáez Joyas (PDF A4 apaisado, vectorial).
 *   node scripts/branding/marca-manual.mjs
 * Salida: ~/Desktop/CaroSaez-Entrega/marca/Manual-de-marca-CaroSaez.pdf
 */
import { execFileSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { COLORS as C, OUT, logoSvg } from "./marca-logos.mjs";

const ROOT = join(import.meta.dirname, "../..");
const FONTS = join(ROOT, "src/assets/fonts");
const PHOTOS = join(ROOT, "src/assets/photos");
const ENT = join(homedir(), "Desktop/CaroSaez-Entrega");
const IG = join(ENT, "instagram");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const L = (kind, variant, width, style = "") => `<div style="width:${width};${style}" class="lg">${logoSvg(kind, variant)}</div>`;
const STAR = (c = C.gold, s = "4mm") => `<svg viewBox="0 0 24 24" style="width:${s};height:${s};color:${c}" fill="currentColor"><path d="M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z"/></svg>`;
const img = (p) => `file://${p}`;
const must = (p) => { if (!existsSync(p)) throw new Error(`falta ${p}`); return p; };

const hex2 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const cmyk = (h) => {
  const [r, g, b] = hex2(h).map((v) => v / 255);
  const k = 1 - Math.max(r, g, b);
  if (k === 1) return "0 · 0 · 0 · 100";
  return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k].map((v) => Math.round(v * 100)).join(" · ");
};
const swatch = (name, hex, role, dark = false) => `
  <div class="sw"><div class="chip" style="background:${hex};${hex === C.cream || hex === C.ivory ? `border:1px solid ${C.beige}` : ""}"></div>
  <b>${name}</b><span>${hex.toUpperCase()}</span><span>RGB ${hex2(hex).join(" · ")}</span><span>CMYK ${cmyk(hex)}</span><em>${role}</em></div>`;

let n = 0;
const page = (eyebrow, title, body, { dark = false, cls = "" } = {}) => {
  n++;
  return `<section class="page ${dark ? "dark" : ""} ${cls}">
    <header><span class="eb">${eyebrow}</span><span class="pn">${String(n).padStart(2, "0")}</span></header>
    ${title ? `<h2>${title}</h2>` : ""}${body}
    <footer><span>Caro Sáez Joyas · Manual de marca</span><span>carosaez.cl</span></footer></section>`;
};

const pages = [];

// 1 · Portada
n++;
pages.push(`<section class="page cover">
  <div class="cv-l">${L("principal", "bronce", "118mm")}<p class="cv-t">Manual de marca gráfica</p><p class="cv-s">Logotipo · color · tipografía · fotografía · papelería</p></div>
  <div class="cv-r" style="background-image:url('${img(must(join(PHOTOS, "hero-portrait.jpg")))}')"></div></section>`);

// 2 · Esencia
pages.push(page("01 · Esencia", "Joyas que te acompañan <em>en todas tus historias</em>", `
  <div class="cols">
    <div class="col"><p class="lead">Caro Sáez es joyería fina para mujeres reales, de todas las edades, que valoran la calidad, la belleza y los detalles: diseños elegantes, atemporales y versátiles en acero quirúrgico, plata 925 y baño de oro 18k.</p>
      <p class="quote">“Más que joyas, pequeños recordatorios de lo increíble que eres.”</p></div>
    <div class="col"><h4>Lo que nos define</h4>
      <ul class="vals"><li><b>Materiales de calidad</b> Acero quirúrgico, plata 925 y baño de oro 18k.</li><li><b>Diseños atemporales</b> Piezas pequeñas y delicadas para todos los días.</li><li><b>Hipoalergénicas y seguras</b> Pensadas para llevarlas siempre.</li><li><b>Ideales para regalar</b> Caja firma, banda con logo y tarjeta dedicatoria.</li></ul>
      <h4 style="margin-top:7mm">Cómo hablamos</h4><p>Español de Chile, tuteo, cálido y conciso. Sin exageraciones: la joya es la protagonista.</p></div>
  </div>`));

// 3 · Logotipo principal
pages.push(page("02 · Logotipo", "Logotipo principal", `
  <div class="stage">${L("principal", "bronce", "150mm")}</div>
  <div class="notes"><div><b>Nombre</b> «Caro Sáez» en Playfair Display, con un ajuste de espaciado de −3 %.</div><div><b>Ornamento</b> Filete fino, estrella de cuatro puntas dorada y filete fino.</div><div><b>Descriptor</b> «JOYAS» en Montserrat Medium, en mayúsculas con amplio espaciado.</div></div>`));

// 4 · Variaciones
pages.push(page("02 · Logotipo", "Versiones del logotipo", `
  <div class="trio">
    <div class="tile"><div class="tl">${L("principal", "bronce", "62mm")}</div><h5>Principal</h5><p>Uso por defecto: encabezados, packaging, papelería, web.</p></div>
    <div class="tile"><div class="tl">${L("sello", "bronce", "46mm")}</div><h5>Sello redondo</h5><p>Sellos, cierres de caja, stickers, avatares y detalles.</p></div>
    <div class="tile"><div class="tl">${L("monograma", "bronce", "34mm")}</div><h5>Monograma C|S</h5><p>Espacios muy pequeños: favicon, grabados, perfil.</p></div>
  </div>`));

// 5 · Zona de protección y tamaños
pages.push(page("02 · Logotipo", "Zona de protección y tamaño mínimo", `
  <div class="cols">
    <div class="col"><div class="clear">
      <div class="cs-box">${L("principal", "bronce", "100%")}<i class="d t">x</i><i class="d b">x</i><i class="d l">x</i><i class="d r">x</i></div></div>
      <p style="margin-top:5mm">Deja alrededor del logotipo un margen mínimo igual a <b>x</b>: la altura de la letra «C» de «Caro». Nada (texto, bordes ni imágenes) debe invadir esa zona.</p></div>
    <div class="col"><table class="tbl"><tr><th></th><th>Impreso</th><th>Pantalla</th></tr>
      <tr><td>Logotipo principal</td><td>30 mm de ancho</td><td>130 px</td></tr>
      <tr><td>Sello redondo</td><td>20 mm</td><td>80 px</td></tr>
      <tr><td>Monograma C|S</td><td>10 mm</td><td>40 px</td></tr></table>
      <div class="mins">${L("principal", "bronce", "30mm")}${L("sello", "bronce", "20mm")}${L("monograma", "bronce", "10mm")}</div>
      <p class="small">Bajo estos tamaños el filete y «JOYAS» dejan de leerse. En tamaños pequeños usa el monograma.</p></div>
  </div>`));

// 6 · Color
pages.push(page("03 · Color", "Paleta de color", `
  <div class="sws">${swatch("Cream", C.cream, "Fondo principal")}${swatch("Beige", C.beige, "Fondos y filetes")}${swatch("Blush", C.blush, "Fondos cálidos")}${swatch("Dorado", C.gold, "Estrella y acentos")}${swatch("Taupe", C.taupe, "Texto secundario")}${swatch("Bronce", C.bronze, "Logotipo y titulares")}${swatch("Tinta", C.ink, "Texto principal")}</div>
  <div class="bar"><i style="flex:46;background:${C.cream}"></i><i style="flex:18;background:${C.beige}"></i><i style="flex:12;background:${C.blush}"></i><i style="flex:10;background:${C.bronze}"></i><i style="flex:6;background:${C.taupe}"></i><i style="flex:5;background:${C.gold}"></i><i style="flex:3;background:${C.ink}"></i></div>
  <p class="small">Proporción de uso: mucho crema y beige, bronce para el logotipo, dorado solo como destello. Los valores CMYK son una conversión de referencia: pide siempre una prueba de color a tu imprenta antes de producir.</p>`));

// 7 · Versiones de color y fondos
pages.push(page("03 · Color", "Logotipo sobre distintos fondos", `
  <div class="bgs">
    <div class="bgt" style="background:${C.cream}">${L("principal", "bronce", "50mm")}<span>Bronce sobre crema (principal)</span></div>
    <div class="bgt" style="background:#fff;border:1px solid ${C.beige}">${L("principal", "tinta", "50mm")}<span>Tinta sobre blanco (un color)</span></div>
    <div class="bgt" style="background:${C.bronze}">${L("principal", "blanco", "50mm")}<span>Blanco sobre bronce</span></div>
    <div class="bgt" style="background:${C.ink}">${L("principal", "dorado", "50mm")}<span>Dorado sobre tinta</span></div>
    <div class="bgt" style="background:url('${img(join(PHOTOS, "editorial-texture.jpg"))}') center/cover">${L("principal", "bronce", "50mm")}<span style="color:#5d4a38">Bronce sobre foto o textura clara y calma</span></div>
    <div class="bgt" style="background:${C.blush}">${L("sello", "bronce", "30mm")}<span>Sello sobre blush</span></div>
  </div>
  <p class="small">En impresión a un solo color (grabado, foil, sello seco) usa la versión Tinta o Blanco: logotipo y estrella en el mismo tono.</p>`));

// 8 · Tipografía
pages.push(page("04 · Tipografía", "Dos voces: una clásica, una moderna", `
  <div class="cols">
    <div class="col"><div class="tp"><span class="aa" style="font-family:P">Aa</span><div><b>Playfair Display</b><p>Titulares, citas y el nombre de la marca. La cursiva en bronce o dorado marca la palabra clave.</p></div></div>
      <p class="spec" style="font-family:P;font-size:25pt;line-height:1.1">Joyas que te acompañan <em style="color:${C.bronze}">en todas tus historias</em></p>
      <p class="spec" style="font-family:P;font-size:11pt;color:${C.taupe}">ABCDEFGHIJKLMNÑOPQRSTUVWXYZ abcdefghijklmnñopqrstuvwxyz 0123456789 ¡!¿? áéíóúü</p></div>
    <div class="col"><div class="tp"><span class="aa" style="font-family:M">Aa</span><div><b>Montserrat</b><p>Cuerpo de texto, etiquetas, botones y datos. Regular y Medium; las etiquetas van en mayúsculas con tracking amplio.</p></div></div>
      <p class="eb" style="margin:3mm 0 1mm">Etiqueta · versalitas</p>
      <p class="spec" style="font-size:10pt">Acero quirúrgico con baño de oro 18k, hipoalergénico. Cierre de mariposa. Despachos a todo Chile.</p>
      <p class="spec" style="font-size:8.5pt;color:${C.taupe}">ABCDEFGHIJKLMNÑOPQRSTUVWXYZ abcdefghijklmnñopqrstuvwxyz 0123456789</p></div>
  </div>
  <p class="small">Ambas son tipografías libres (licencia OFL) y están incluidas en la carpeta del proyecto. Para documentos de oficina, si no puedes instalarlas, usa Georgia (títulos) y Arial (cuerpo) como sustitutas.</p>`));

// 9 · Jerarquía
pages.push(page("04 · Tipografía", "Jerarquía y ejemplo", `
  <div class="hier"><div class="ex"><p class="eb">✦ Colección Esencia</p><h3 style="font-family:P;font-weight:400;font-size:34pt;line-height:1.05;color:${C.ink};margin:3mm 0">Un corazón que <em style="color:${C.bronze}">abraza</em> a otro</h3><p style="max-width:110mm;color:${C.taupe}">Un corazón dorado que abraza a otro, oscuro y facetado. Acero quirúrgico con baño de oro 18k.</p></div>
  <table class="tbl"><tr><td><b>Eyebrow</b></td><td>Montserrat Medium · mayúsculas · tracking .3 em · 8–9 pt</td></tr><tr><td><b>Titular</b></td><td>Playfair Display · tracking −2 % · cursiva de acento en bronce o dorado</td></tr><tr><td><b>Cuerpo</b></td><td>Montserrat Regular · 10–11 pt · interlineado 1,55</td></tr><tr><td><b>Botón</b></td><td>Montserrat Medium · mayúsculas · esquinas casi rectas (2–3 px)</td></tr></table></div>`));

// 10 · Ornamentos
pages.push(page("05 · Elementos gráficos", "Estrella, filete y marco", `
  <div class="trio">
    <div class="tile"><div class="tl">${STAR(C.gold, "26mm")}</div><h5>Estrella de cuatro puntas</h5><p>Nuestro ornamento firma: destello, brillo, «aquí hay luz». Úsala poco y siempre en dorado.</p></div>
    <div class="tile"><div class="tl"><div style="display:flex;align-items:center;gap:4mm;width:80mm;color:${C.gold}"><i style="flex:1;height:.3mm;background:${C.gold};opacity:.7"></i>${STAR(C.gold, "6mm")}<i style="flex:1;height:.3mm;background:${C.gold};opacity:.7"></i></div></div><h5>Filete con estrella</h5><p>Separa secciones y cierra el logotipo. Líneas finísimas, nunca gruesas.</p></div>
    <div class="tile"><div class="tl"><div style="width:42mm;height:52mm;border:.3mm solid ${C.gold};border-radius:21mm 21mm 1mm 1mm;opacity:.85"></div></div><h5>Arco y marco fino</h5><p>Ventana en arco para retratos y marco de filete interior en fotos de campaña.</p></div>
  </div>
  <p class="small">Esquinas casi rectas (2–3 px de radio), mucho aire, sombras casi inexistentes. La marca se siente minimalista, editorial y luminosa.</p>`));

// 11 · Fotografía
const ph = (f) => img(must(join(IG, "originales", f)));
pages.push(page("06 · Fotografía", "Fotografía: luz natural, piel real, la joya como protagonista", `
  <div class="photos">${["f01-feed-v1.jpg", "f03-feed-v1.jpg", "f08-feed-v1.jpg", "f09-feed-v1.jpg"].map((f) => `<div class="pic" style="background-image:url('${ph(f)}')"></div>`).join("")}</div>
  <div class="rules"><div><b>Hacer</b><br>Luz natural suave de ventana · paleta neutra (crema, arena, camel) · joya nítida y a escala real · piel con textura natural · mucho aire.</div><div><b>Evitar</b><br>Flash duro · piel plástica o retocada en exceso · otras joyas que compitan · logos o textos dentro de la foto · poses de catálogo rígidas.</div></div>`));

// 12 · Packaging
pages.push(page("07 · Packaging", "Así llega tu joya", `
  <div class="photos three">${["caja-cerrada-banda-v2.jpg", "tarjeta-abierta-martina.jpg", "envio-kraft-v1.jpg"].map((f) => `<div class="pic" style="background-image:url('${img(must(join(ENT, "empaque", f)))}')"></div>`).join("")}</div>
  <div class="rules"><div><b>Caja firma</b><br>Caja rígida crema con base rosada, papel de seda y banda kraft con el logotipo en foil cobre y ramas de olivo.</div><div><b>Tarjeta dedicatoria</b><br>Tarjeta con borde rasgado: mensaje escrito a mano con el nombre y texto impreso en Playfair, firmado «Caro Sáez · Joyas».</div></div>`));

// 13 · Papelería
const card = `<div class="stat card"><div style="background:${C.cream}" class="f">${L("principal", "bronce", "36mm")}</div><div style="background:${C.bronze}" class="f">${L("monograma", "blanco", "17mm")}</div><span>Tarjeta de presentación 90 × 50 mm</span></div>`;
pages.push(page("08 · Papelería", "Papelería", `
  <div class="stats">
    <div class="stat env"><div class="envl">${L("principal", "bronce", "32mm")}<i></i></div><span>Sobre DL 220 × 110 mm</span></div>
    <div class="stat memb"><div class="sheet">${L("principal", "bronce", "36mm", "margin:0 auto")}<i></i><i></i><i></i><i style="width:60%"></i><div class="ft">carosaez.cl · @carosaez.cl</div></div><span>Hoja membretada A4</span></div>
    ${card}
  </div>
  <p class="small">Sobres y papel: tintas bronce y dorado sobre papel crema o marfil de textura suave (mín. 100 g); foil o sello seco para el logotipo en piezas de regalo. En las carpetas «logos/pdf» y «logos/svg» tienes los archivos vectoriales listos para la imprenta.</p>`));

// 14 · Redes
pages.push(page("09 · Redes sociales", "En redes: un solo hilo visual", `
  <div class="photos four">
    <div class="pic sq" style="background-image:url('${img(join(ENT, "marca/redes-sociales/jpg/avatar-monograma-crema.jpg"))}')"></div>
    <div class="pic" style="background-image:url('${img(must(join(IG, "fijas/fija-1-presentacion.jpg")))}')"></div>
    <div class="pic" style="background-image:url('${img(must(join(IG, "fijas/fija-2-promesa.jpg")))}')"></div>
    <div class="pic tall" style="background-image:url('${img(must(join(IG, "historias/04-historia-aros-pradera.jpg")))}')"></div>
  </div>
  <div class="rules"><div><b>Feed</b><br>1080 × 1350 px (4:5). Alternar foto a sangre con marco fino y foto sobre crema con titular en Playfair. Sin precios en la imagen.</div><div><b>Historias</b><br>1080 × 1920 px (9:16). Logotipo arriba, titular centrado, sticker de enlace en la zona libre inferior.</div></div>`));

// 15 · Usos incorrectos
const bad = (cap, inner, bg = C.cream) => `<div class="bad"><div class="bx" style="background:${bg}">${inner}</div><span>✕ ${cap}</span></div>`;
pages.push(page("10 · Buenas prácticas", "Usos incorrectos del logotipo", `
  <div class="bads">
    ${bad("No lo deformes", `<div class="lg" style="width:60mm;transform:scaleX(1.5) scaleY(.7)">${logoSvg("principal", "bronce")}</div>`)}
    ${bad("No cambies sus colores", `<div class="lg" style="width:50mm">${logoSvg("principal", "bronce").replaceAll(C.bronze, "#c0392b").replaceAll(C.gold, "#2e86c1")}</div>`)}
    ${bad("No le pongas sombras ni efectos", `<div class="lg" style="width:50mm;filter:drop-shadow(1.4mm 1.4mm .8mm rgba(0,0,0,.45))">${logoSvg("principal", "bronce")}</div>`)}
    ${bad("No lo gires", `<div class="lg" style="width:50mm;transform:rotate(-14deg)">${logoSvg("principal", "bronce")}</div>`)}
    ${bad("No lo uses sobre fondos con poco contraste", `<div class="lg" style="width:50mm">${logoSvg("principal", "bronce")}</div>`, "#a0805f")}
    ${bad("No lo reescribas con otra tipografía", `<div style="font:22pt Arial,sans-serif;color:${C.bronze};text-align:center">Caro Sáez<br><span style="font-size:8pt;letter-spacing:.5em">JOYAS</span></div>`)}
  </div>`));

// 16 · Archivos
pages.push(page("11 · Archivos", "Qué archivo usar", `
  <table class="tbl big"><tr><th>Formato</th><th>Úsalo para</th><th>Carpeta</th></tr>
    <tr><td><b>PDF vectorial</b></td><td>Imprenta, sobres, papelería, packaging, grabado, foil.</td><td>logos/pdf</td></tr>
    <tr><td><b>SVG</b></td><td>Vector editable (Illustrator, Figma, Canva) y web. Las letras ya están convertidas a curvas.</td><td>logos/svg</td></tr>
    <tr><td><b>PNG</b></td><td>Fondo transparente, para superponer en diseños, presentaciones y redes. «-web» para pantalla.</td><td>logos/png</td></tr>
    <tr><td><b>JPG</b></td><td>Cuando el programa no acepta transparencia (documentos, formularios, firmas de correo).</td><td>logos/jpg</td></tr>
    <tr><td><b>Redes sociales</b></td><td>Avatares, portadas de Facebook/X/LinkedIn/YouTube, imagen para compartir y destacados de Instagram.</td><td>redes-sociales</td></tr></table>
  <p class="small">Cada logotipo viene en 4 colores: bronce y dorado (principal), tinta, blanco y dorado de un solo color.</p>`));

const css = `
@font-face{font-family:P;src:url("file://${FONTS}/PlayfairDisplay-Regular.ttf")}
@font-face{font-family:P;font-style:italic;src:url("file://${FONTS}/PlayfairDisplay-Italic.ttf")}
@font-face{font-family:M;font-weight:400;src:url("file://${FONTS}/Montserrat-Regular.ttf")}
@font-face{font-family:M;font-weight:500;src:url("file://${FONTS}/Montserrat-Medium.ttf")}
@font-face{font-family:M;font-weight:600;src:url("file://${FONTS}/Montserrat-SemiBold.ttf")}
@page{size:297mm 210mm;margin:0}
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:M;color:${C.ink};font-size:10pt;line-height:1.55}
em{font-style:italic}
.page{width:297mm;height:210mm;position:relative;overflow:hidden;page-break-after:always;background:${C.cream};padding:20mm 22mm 16mm}
.page header{position:absolute;left:22mm;right:22mm;top:10mm;display:flex;justify-content:space-between;color:${C.taupe}}
.page footer{position:absolute;left:22mm;right:22mm;bottom:7mm;display:flex;justify-content:space-between;font-size:7pt;letter-spacing:.2em;text-transform:uppercase;color:${C.taupe};border-top:.2mm solid ${C.beige};padding-top:2mm}
.eb{font-weight:500;letter-spacing:.3em;text-transform:uppercase;font-size:7.5pt;color:${C.goldDeep ?? C.gold}}.pn{font-size:8pt;color:${C.taupe}}
h2{font-family:P;font-weight:400;font-size:25pt;line-height:1.1;letter-spacing:-.02em;color:${C.bronze};margin:7mm 0 8mm;max-width:210mm}h2 em{color:${C.gold}}
h4{font-size:7.5pt;letter-spacing:.25em;text-transform:uppercase;color:${C.goldDeep ?? C.gold};margin-bottom:2mm;font-weight:500}
h5{font-family:P;font-weight:400;font-size:13pt;color:${C.bronze};margin:6mm 0 1.5mm}
.lg svg{display:block;width:100%;height:auto}
.small{font-size:8.5pt;color:${C.taupe};margin-top:6mm;max-width:230mm}
.cover{display:flex;padding:0;background:${C.cream}}
.cv-l{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center}.cv-t{font-family:P;font-style:italic;font-size:19pt;color:${C.ink};margin-top:16mm}.cv-s{font-size:7.5pt;letter-spacing:.28em;text-transform:uppercase;color:${C.taupe};margin-top:3mm}
.cv-r{width:112mm;background:center/cover}
.cols{display:flex;gap:16mm}.col{flex:1}.lead{font-size:12pt;line-height:1.6}.quote{font-family:P;font-style:italic;font-size:20pt;line-height:1.25;color:${C.bronze};margin-top:10mm}
.vals{list-style:none}.vals li{margin-bottom:3.2mm;padding-left:5mm;position:relative}.vals li:before{content:"✦";position:absolute;left:0;color:${C.gold};font-size:8pt}.vals b{display:block;font-family:P;font-weight:400;font-size:12pt;color:${C.bronze}}
.stage{background:#fff;border:.2mm solid ${C.beige};height:105mm;display:flex;align-items:center;justify-content:center}
.notes{display:flex;gap:8mm;margin-top:8mm;font-size:9pt}.notes>div{flex:1}.notes b{display:block;font-size:7pt;letter-spacing:.2em;text-transform:uppercase;color:${C.goldDeep ?? C.gold}}
.trio{display:flex;gap:10mm}.tile{flex:1;background:#fff;border:.2mm solid ${C.beige};padding:10mm 8mm;display:flex;flex-direction:column;align-items:center;text-align:center;height:112mm;justify-content:flex-start}.tile .tl{height:58mm;width:100%;display:flex;align-items:center;justify-content:center}.tile p{font-size:9pt;color:${C.taupe}}
.clear{background:#fff;border:.2mm solid ${C.beige};height:88mm;display:flex;align-items:center;justify-content:center}
.cs-box{position:relative;width:110mm;padding:10mm;border:.3mm dashed ${C.gold};background:${C.cream}}.cs-box .d{position:absolute;font-style:normal;font-size:8pt;color:${C.goldDeep ?? C.gold};background:${C.blush};width:6mm;height:6mm;display:flex;align-items:center;justify-content:center}
.cs-box .t{top:2mm;left:50%}.cs-box .b{bottom:2mm;left:50%}.cs-box .l{left:2mm;top:50%}.cs-box .r{right:2mm;top:50%}
.tbl{width:100%;border-collapse:collapse;font-size:9pt}.tbl th{text-align:left;font-size:7pt;letter-spacing:.2em;text-transform:uppercase;color:${C.goldDeep ?? C.gold};border-bottom:.3mm solid ${C.bronze};padding:2mm}.tbl td{padding:2.6mm 2mm;border-bottom:.2mm solid ${C.beige};vertical-align:top}.tbl.big{font-size:10pt}
.mins{display:flex;align-items:flex-end;gap:10mm;margin:8mm 0 2mm}
.sws{display:flex;gap:4mm}.sw{flex:1;font-size:7.5pt;display:flex;flex-direction:column;gap:.6mm}.chip{height:50mm;border-radius:1mm;margin-bottom:3mm}.sw b{font-family:P;font-weight:400;font-size:12pt;color:${C.bronze}}.sw span{color:${C.taupe};letter-spacing:.02em}.sw em{font-style:normal;margin-top:1.5mm;color:${C.ink}}
.bar{display:flex;height:8mm;margin-top:10mm;border-radius:1mm;overflow:hidden;border:.2mm solid ${C.beige}}.bar i{display:block}
.bgs{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}.bgt{height:50mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5mm;position:relative}.bgt span{position:absolute;bottom:2.5mm;font-size:7pt;letter-spacing:.06em;color:${C.taupe}}.bgt:nth-child(3) span,.bgt:nth-child(4) span{color:#ddd}
.tp{display:flex;gap:6mm;align-items:center;margin-bottom:6mm}.aa{font-size:60pt;line-height:1;color:${C.bronze}}.tp b{font-family:P;font-weight:400;font-size:15pt}.tp p{font-size:9pt;color:${C.taupe}}.spec{margin-bottom:4mm}
.hier{display:flex;flex-direction:column;gap:9mm}.ex{background:#fff;border:.2mm solid ${C.beige};padding:10mm}
.photos{display:flex;gap:5mm;height:100mm}.pic{flex:1;background:center/cover;border-radius:1mm}.photos.three .pic{flex:1}.photos.four{height:104mm}.photos.four .pic{flex:1}.pic.sq{flex:.8;align-self:center;height:56mm;border-radius:50%}.pic.tall{flex:.62}
.rules{display:flex;gap:10mm;margin-top:7mm;font-size:9pt}.rules>div{flex:1}.rules b{font-size:7pt;letter-spacing:.2em;text-transform:uppercase;color:${C.goldDeep ?? C.gold}}
.stats{display:flex;gap:9mm;align-items:flex-end}.stat{flex:1;display:flex;flex-direction:column;gap:3mm;font-size:7.5pt;color:${C.taupe}}
.envl{height:55mm;background:${C.sand};border:.2mm solid ${C.beige};position:relative;padding:7mm;box-shadow:0 1mm 3mm rgba(0,0,0,.08)}.envl i{position:absolute;right:8mm;bottom:9mm;width:42mm;height:1mm;background:${C.beige}}
.sheet{height:96mm;background:#fff;border:.2mm solid ${C.beige};padding:8mm;position:relative;box-shadow:0 1mm 3mm rgba(0,0,0,.08)}.sheet i{display:block;height:1.4mm;background:${C.beige};margin-top:3mm}.sheet i:first-of-type{margin-top:12mm}.ft{position:absolute;left:8mm;right:8mm;bottom:5mm;text-align:center;font-size:5.5pt;letter-spacing:.2em;text-transform:uppercase;color:${C.taupe};border-top:.2mm solid ${C.gold};padding-top:2mm}
.card{flex:1.1}.card .f{height:44mm;display:flex;align-items:center;justify-content:center;margin-bottom:3mm;box-shadow:0 1mm 3mm rgba(0,0,0,.12);border-radius:.5mm}
.bads{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}.bx{height:44mm;display:flex;align-items:center;justify-content:center;border:.2mm solid ${C.beige};overflow:hidden}.bad span{display:block;font-size:8pt;color:#a04a3a;margin-top:2mm}
`;

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Manual de marca Caro Sáez Joyas</title><style>${css}</style></head><body>${pages.join("")}</body></html>`;
const hp = join(OUT, ".manual.html");
writeFileSync(hp, html);
const out = join(OUT, "Manual-de-marca-CaroSaez.pdf");
execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${out}`, "--virtual-time-budget=20000", `file://${hp}`], { stdio: "ignore" });
rmSync(hp);
console.log(pages.length, "páginas →", out);
