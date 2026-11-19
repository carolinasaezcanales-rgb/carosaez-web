/**
 * Estudio de identidad de perfiles (casting editorial) de Caro Sáez Joyas → PDF A4.
 *   node scripts/branding/estudio-perfiles.mjs [salida.pdf]
 * Las imágenes salen de ~/Desktop/CaroSaez-Entrega/branding-home/originales/.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { homedir, tmpdir } from "node:os";

const HOME = homedir();
const OUT = resolve(process.argv[2] ?? `${HOME}/Desktop/CaroSaez-Entrega/Estudio-identidad-perfiles-CaroSaez.pdf`);
const IMG = `file://${HOME}/Desktop/CaroSaez-Entrega/branding-home/originales`;
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const C = { cream: "#faf7f2", sand: "#f3ebe1", beige: "#e8d9c9", gold: "#c9a964", bronze: "#87674a", taupe: "#7a6e60", ink: "#3b322a" };

const bars = (rows) =>
  rows
    .map(
      ([label, v, note]) => `<div class="bar"><div class="bl">${label}</div><div class="bt"><i style="width:${v * 10}%"></i></div><div class="bn">${v}/10 · ${note}</div></div>`,
    )
    .join("");

const profile = ({ img, kicker, name, age, facts, pieces, where, keys, accent }) => `
<article class="prof">
  <div class="ph" style="background-image:url('${IMG}/${img}')"></div>
  <div class="pb">
    <p class="eyebrow">${kicker}</p>
    <h3>${name}</h3>
    <p class="age">${age}</p>
    <dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
    <p class="mini"><b>Joyas afines:</b> ${pieces}</p>
    <p class="mini"><b>Dónde aparece:</b> ${where}</p>
    <p class="keys">${keys}</p>
    ${accent ? `<p class="acc">${accent}</p>` : ""}
  </div>
</article>`;

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Estudio de identidad de perfiles · Caro Sáez</title>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600&family=Playfair+Display:ital,wght@0,400;0,500;1,400&display=block" rel="stylesheet">
<style>
@page{size:210mm 297mm;margin:0}
*{box-sizing:border-box}
html,body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;font-family:'Montserrat',sans-serif;color:${C.ink}}
.page{position:relative;width:210mm;height:297mm;overflow:hidden;page-break-after:always;break-after:page;background:${C.cream};padding:20mm 18mm 16mm}
.page:last-child{page-break-after:auto;break-after:auto}
.frame{position:absolute;inset:8mm;border:.3mm solid ${C.gold};opacity:.55;pointer-events:none}
.eyebrow{font-size:2.3mm;letter-spacing:.34em;text-transform:uppercase;color:${C.taupe};margin:0 0 3mm;font-weight:500}
h1,h2,h3{font-family:'Playfair Display',serif;font-weight:400;margin:0;color:${C.ink}}
h1{font-size:15mm;line-height:1.05;color:${C.bronze}} h1 em,h2 em,h3 em{font-style:italic;color:${C.bronze}}
h2{font-size:8.6mm;line-height:1.1;margin-bottom:5mm} h3{font-size:5.4mm}
p{font-size:3.15mm;line-height:1.6;margin:0 0 3mm;color:${C.taupe}}
.lead{font-size:3.7mm;color:${C.ink}}
.rule{width:30mm;height:.25mm;background:${C.gold};margin:4mm 0 6mm;opacity:.8}
.cover{display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center}
.cover .ph3{display:flex;gap:4mm;margin-top:14mm}
.cover .ph3 div{width:42mm;height:56mm;background-size:cover;background-position:center;border-radius:1mm}
.bar{display:grid;grid-template-columns:34mm 1fr;gap:1mm 4mm;margin-bottom:3.2mm;align-items:center}
.bl{font-size:3mm;font-weight:500;color:${C.ink}} .bt{height:2mm;background:${C.beige};border-radius:1mm;overflow:hidden}.bt i{display:block;height:100%;background:${C.bronze}}
.bn{grid-column:2;font-size:2.6mm;color:${C.taupe};margin-top:-1mm}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:8mm}
.card{background:#fff8;border:.25mm solid ${C.beige};padding:5mm;border-radius:1mm}
.sw{display:flex;gap:2.5mm;margin:3mm 0 4mm}.sw i{width:11mm;height:11mm;border-radius:50%;display:block;border:.2mm solid ${C.beige}}
ul{margin:0 0 3mm;padding-left:4.5mm}li{font-size:3.1mm;line-height:1.55;color:${C.taupe};margin-bottom:1.2mm}
.prof{display:grid;grid-template-columns:50mm 1fr;gap:6mm;margin-bottom:4.5mm;padding-bottom:4.5mm;border-bottom:.25mm solid ${C.beige}}
.prof:last-child{border-bottom:0;margin-bottom:0}
.ph{height:64mm;background-size:cover;background-position:center top;border-radius:1mm}
.age{font-size:3.3mm;color:${C.bronze};margin:0 0 3mm;font-style:italic}
dl{margin:0 0 3mm;display:grid;grid-template-columns:22mm 1fr;gap:1.4mm 3mm}dt{font-size:2.6mm;letter-spacing:.14em;text-transform:uppercase;color:${C.taupe};padding-top:.4mm}dd{margin:0;font-size:2.8mm;line-height:1.4;color:${C.ink}}
.mini{font-size:2.7mm;line-height:1.45;margin-bottom:1.2mm}.keys{font-size:2.6mm;font-family:ui-monospace,Menlo,monospace;color:${C.bronze};background:${C.sand};padding:2mm 2.5mm;border-radius:1mm;line-height:1.5}
.acc{font-size:2.8mm;color:${C.ink};margin-top:2mm}
table{width:100%;border-collapse:collapse;font-size:2.9mm}th{font-size:2.4mm;letter-spacing:.16em;text-transform:uppercase;text-align:left;color:${C.taupe};padding:2mm 2mm;border-bottom:.3mm solid ${C.gold}}td{padding:2.3mm 2mm;border-bottom:.2mm solid ${C.beige};vertical-align:top;color:${C.ink};line-height:1.4}
td b{font-weight:600}.tag{display:inline-block;font-size:2.4mm;padding:.6mm 2mm;border-radius:5mm;background:${C.sand};color:${C.bronze};margin-right:1mm}
.do li::marker{color:${C.bronze}}
.foot{position:absolute;left:18mm;right:18mm;bottom:11mm;display:flex;justify-content:space-between;font-size:2.3mm;letter-spacing:.16em;text-transform:uppercase;color:${C.taupe}}
</style></head><body>

<section class="page cover"><div class="frame"></div>
  <p class="eyebrow">Caro Sáez Joyas · Dirección de arte</p>
  <h1>Estudio de identidad<br>de <em>perfiles</em></h1>
  <div class="rule" style="margin:8mm auto"></div>
  <p class="lead" style="max-width:120mm">A quién ve la clienta cuando abre la tienda: estilo, casting y reglas para que cada imagen del landing hable con la misma voz.</p>
  <div class="ph3">
    <div style="background-image:url('${IMG}/hero-main-v2.jpg')"></div>
    <div style="background-image:url('${IMG}/collection-luz-v3.jpg')"></div>
    <div style="background-image:url('${IMG}/collection-esencia-v1.jpg')"></div>
  </div>
  <p style="margin-top:12mm;font-size:2.6mm;letter-spacing:.2em;text-transform:uppercase">Versión 1.0 · noviembre 2026</p>
</section>

<section class="page"><div class="frame"></div>
  <p class="eyebrow">1 · Diagnóstico</p>
  <h2>¿Qué estilo tiene <em>el landing</em>?</h2>
  <p class="lead">Veredicto: <b>chic orgánico, con la calma del quiet luxury</b> y apenas un susurro boho (lino, eucalipto, cerámica). No es boho festivalero, ni glam, ni streetwear: es una estética de “mujer que ya sabe lo que le gusta”.</p>
  <div class="rule"></div>
  <div class="cols">
    <div>
      ${bars([
        ["Minimalista", 9, "mucho aire, filetes finos, una sola estrella como ornamento"],
        ["Chic / elegante", 8, "serif Playfair, bronce y dorado, lino marfil, blazer camel"],
        ["Orgánico / natural", 7, "travertino, lino crudo, eucalipto, luz de ventana"],
        ["Boho", 3, "solo en detalles: ondas sueltas, cerámica artesanal"],
        ["Glam / maximalista", 1, "no hay brillos excesivos ni estampados"],
        ["Urbano / street", 1, "no aplica"],
      ])}
    </div>
    <div class="card">
      <p class="eyebrow" style="margin-bottom:2mm">La evidencia (brand board y web)</p>
      <div class="sw"><i style="background:${C.cream}"></i><i style="background:${C.beige}"></i><i style="background:${C.gold}"></i><i style="background:${C.bronze}"></i><i style="background:${C.taupe}"></i></div>
      <ul>
        <li><b>Paleta:</b> crema, beige, dorado, bronce y taupe: neutros cálidos; el brillo lo pone solo la joya.</li>
        <li><b>Tipografía:</b> Playfair Display (femenina, editorial) + Montserrat (moderna).</li>
        <li><b>Props:</b> travertino, lino, eucalipto seco, cerámica mate.</li>
        <li><b>Mensaje:</b> “Más que joyas, pequeños recordatorios de lo increíble que eres”.</li>
        <li><b>Packaging:</b> caja crema con monograma C|S y tarjeta escrita a mano.</li>
      </ul>
    </div>
  </div>
  <h2 style="margin-top:8mm;font-size:6.4mm">Consecuencia para el casting</h2>
  <p>La modelo correcta es <b>una mujer real de 30 a 35 años</b>, de belleza natural y cuidada, con ropa neutra y lisa (lino blanco, tejido crema, blazer camel o marfil) y un único protagonista: la joya. El brand board habla de “mujeres reales de todas las edades”; en el landing priorizamos 30–35 porque es la clienta que compra, regala y comparte en Instagram. La mujer madura queda como perfil de reserva (sección 3).</p>
  <div class="foot"><span>Caro Sáez Joyas</span><span>Estudio de perfiles · 2</span></div>
</section>

<section class="page"><div class="frame"></div>
  <p class="eyebrow">2 · Perfiles principales</p>
  <h2>Tres mujeres, <em>una misma luz</em></h2>
  ${profile({
    img: "hero-main-v2.jpg",
    kicker: "Rostro de la marca",
    name: "La Anfitriona <em>luminosa</em>",
    age: "34 años · rubia miel, ondas suaves, pecas",
    facts: [
      ["Estilo", "chic orgánico; lino blanco, tejido crema; maquillaje casi invisible"],
      ["Escenario", "hogar con luz de ventana, cortinas de lino, un café sobre travertino"],
      ["Actitud", "tranquila, segura, mira fuera de cámara; nunca posa de catálogo"],
    ],
    pieces: "Collar Latido Libre, Corazón de Miel, Aros Pradera, kits de regalo.",
    where: "Portada (hero), colección Momentos, categoría Aros, mosaico.",
    keys: "Chilean woman looks 33–34, honey-blonde sun-kissed soft waves, freckles, white linen shirt, window light, quiet luxury",
  })}
  ${profile({
    img: "collection-luz-v3.jpg",
    kicker: "Colección Luz",
    name: "La Ejecutiva <em>moderna</em>",
    age: "30 años · rubia cálida, coleta baja pulida",
    facts: [
      ["Estilo", "blazer marfil sobre camisola de seda; contemporánea, precisa"],
      ["Escenario", "oficina luminosa de roble claro, ventanal, notebook cerrado; café de especialidad"],
      ["Actitud", "mira a cámara con media sonrisa; segura y cercana"],
    ],
    pieces: "Hilo de Estrellas, Flor de Rocío, Estrella Polar, Primera Luz, kits de cristal.",
    where: "Colección Luz, historia de marca, mosaico (segunda vista).",
    keys: "Chilean young executive about 30, warm golden-blonde sleek low ponytail, ivory blazer, bright modern office, confident smile",
  })}
  ${profile({
    img: "collection-esencia-v1.jpg",
    kicker: "Colección Esencia",
    name: "La Cuica <em>atemporal</em>",
    age: "33 años · morena, melena larga lisa, piel oliva clara",
    facts: [
      ["Estilo", "‘cuica’ de Vitacura/Las Condes: blazer camel, cuello limpio, cero excesos"],
      ["Escenario", "interior neutro de luz cálida; perfil o tres cuartos, piel y joya nítidas"],
      ["Actitud", "serena, elegante; el lujo está en lo que no se ve"],
    ],
    pieces: "Doble Corazón, Trébol de Noche, Estrella de Mar, collar Latido Libre (vitrina).",
    where: "Colección Esencia, vitrina de la pieza firma, mosaico.",
    keys: "Chilean woman about 33, long glossy dark-brown hair, light olive skin, camel blazer, cream knit, warm neutral background",
  })}
  <div class="foot"><span>Caro Sáez Joyas</span><span>Estudio de perfiles · 3</span></div>
</section>

<section class="page"><div class="frame"></div>
  <p class="eyebrow">3 · Perfil de reserva</p>
  <h2>La que <em>regala</em></h2>
  ${profile({
    img: "collection-luz-v1.jpg",
    kicker: "Uso acotado",
    name: "Mujer madura <em>ABC1</em>",
    age: "50–55 años · rubia ceniza, melena corta, elegante",
    facts: [
      ["Rol", "la que regala y la que recibe un regalo; mamás, madrinas, tías"],
      ["Estilo", "blusa de seda marfil, jersey crema; sobria"],
      ["Regla", "no va en el hero ni en las colecciones: el landing habla a 30–35"],
    ],
    pieces: "Kits de regalo, Flor de Rocío (aros pequeños), Doble Corazón.",
    where: "Solo en campañas de regalo (Día de la Madre, Navidad), newsletter y un cuadro del mosaico si se decide.",
    keys: "Chilean elegant woman about 54, champagne-blonde short bob, ivory silk blouse, natural fine lines, warm light",
    accent: "Decisión del 1-nov-2026: se retira de la portada y las colecciones. Queda archivada como reserva para campañas de regalo.",
  })}
  <h2 style="margin-top:6mm;font-size:6.8mm">Mapa de casting por sección</h2>
  <table>
    <tr><th style="width:34mm">Sección</th><th style="width:30mm">Perfil</th><th>Joya y toma</th></tr>
    <tr><td><b>Hero</b></td><td><span class="tag">Anfitriona</span></td><td>Collar de corazón / Latido Libre; tres cuartos, cuello y clavícula visibles, luz de ventana</td></tr>
    <tr><td><b>Categorías</b></td><td><span class="tag">Anfitriona</span></td><td>Aros: perfil de oreja, pelo recogido; Collares: cuello; Sets: caja abierta</td></tr>
    <tr><td><b>Colecciones</b></td><td><span class="tag">Cuica</span><span class="tag">Ejecutiva</span><span class="tag">Anfitriona</span></td><td>Esencia (perfil, blazer camel) · Luz (mirada a cámara, oficina) · Momentos (caja de regalo)</td></tr>
    <tr><td><b>Favoritas</b></td><td>—</td><td>Solo producto sobre travertino (claridad para vender)</td></tr>
    <tr><td><b>Concepto de marca</b></td><td><span class="tag">Ejecutiva</span></td><td>Retrato espontáneo junto a la ventana con café</td></tr>
    <tr><td><b>Pieza firma</b></td><td><span class="tag">Cuica</span></td><td>Vista de espalda/tres cuartos con el collar protagonista</td></tr>
    <tr><td><b>Regalo / Instagram</b></td><td>Las tres</td><td>Close-ups en movimiento, café, calle luminosa</td></tr>
  </table>
  <div class="foot"><span>Caro Sáez Joyas</span><span>Estudio de perfiles · 4</span></div>
</section>

<section class="page"><div class="frame"></div>
  <p class="eyebrow">4 · Reglas de dirección de arte</p>
  <h2>Para que todo se vea <em>como una sola sesión</em></h2>
  <div class="cols">
    <div class="card"><p class="eyebrow">Sí</p><ul class="do">
      <li>La joya es lo más nítido de la imagen y está a escala real (los aros son pequeños).</li>
      <li>Ropa lisa y neutra: lino blanco, tejido crema, blazer camel o marfil.</li>
      <li>Luz natural de ventana desde la izquierda, balance cálido.</li>
      <li>Piel con textura real: pecas, líneas leves; nada de piel de plástico.</li>
      <li>Una sola pieza protagonista por foto; sin otras joyas.</li>
      <li>La misma mujer en todas las tomas de su perfil (se ancla con una imagen de referencia).</li>
    </ul></div>
    <div class="card"><p class="eyebrow">No</p><ul>
      <li>Poses de catálogo, sonrisas de stock, flash duro.</li>
      <li>Estampados, logos, texto en la ropa o en el fondo.</li>
      <li>Cabello que tape la joya; manos deformadas.</li>
      <li>Más de una edad principal en la portada: la clienta se ve reflejada en 30–35.</li>
      <li>Dorado en piezas plateadas, ni piedras que la pieza real no tiene.</li>
      <li>Retoque que borre toda textura de la piel.</li>
    </ul></div>
  </div>
  <h2 style="margin-top:8mm;font-size:6.4mm">Cómo se produce</h2>
  <ul>
    <li><b>Anclaje de fidelidad:</b> cada toma recibe 2 fotos de la joya real (la imagen aprobada del producto) como “fuente de verdad”.</li>
    <li><b>Consistencia de rostro:</b> la primera imagen aprobada de cada mujer se guarda como referencia y se reutiliza (archivo <i>faces.json</i>).</li>
    <li><b>Aprobación:</b> se revisa cada imagen contra la pieza real; las que inventan elementos se descartan.</li>
    <li><b>Transparencia:</b> las modelos son imágenes generadas con IA; se recomienda indicarlo (“imágenes referenciales”).</li>
  </ul>
  <h2 style="margin-top:8mm;font-size:6.4mm">Qué falta validar</h2>
  <p>Este estudio es una <b>hipótesis de dirección de arte</b> basada en el brand board y en lo que dijo la dueña de marca; no hay datos de audiencia. Cuando existan métricas reales (Instagram, analítica del sitio, ventas por perfil), conviene probar dos portadas (Anfitriona vs. Ejecutiva) y quedarse con la que más convierta.</p>
  <div class="foot"><span>Caro Sáez Joyas</span><span>Estudio de perfiles · 5</span></div>
</section>
</body></html>`;

mkdirSync(dirname(OUT), { recursive: true });
const htmlPath = `${tmpdir()}/estudio-perfiles-carosaez.html`;
writeFileSync(htmlPath, html);
execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${OUT}`, "--virtual-time-budget=20000", "--allow-file-access-from-files", `file://${htmlPath}`], { stdio: "ignore" });
console.log("PDF:", OUT);
