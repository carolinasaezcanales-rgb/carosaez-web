/**
 * Kit de etiquetas de packaging (caja 9 x 9 x 5 cm) en PDF vectorial, A4.
 *   node scripts/branding/etiquetas.mjs [salida.pdf]
 * Genera el HTML y lo imprime con Chrome headless (fuentes Playfair Display + Montserrat de la marca).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { tmpdir } from "node:os";

const OUT = resolve(process.argv[2] ?? `${process.env.HOME}/Desktop/CaroSaez-Entrega/etiquetas/Etiquetas-CaroSaez-Caja-9x9x5.pdf`);
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const C = { cream: "#faf7f2", ivory: "#fffdf9", sand: "#f3ebe1", beige: "#e8d9c9", gold: "#c9a964", goldDeep: "#a8873f", taupe: "#7a6e60", bronze: "#87674a", ink: "#3b322a" };
const T = {
  cream: { name: "cream", bg: C.cream, fg: C.bronze, ac: C.gold, hair: C.gold, soft: C.beige, text: C.ink },
  kraft: { name: "kraft", bg: null, fg: C.ink, ac: C.ink, hair: C.ink, soft: C.ink, text: C.ink },
  holo: { name: "holo", bg: null, fg: C.ink, ac: C.ink, hair: C.ink, soft: C.ink, text: C.ink },
};
const SERIF = "'Playfair Display', Georgia, serif";
const SANS = "'Montserrat', Arial, sans-serif";
const BLEED = 1.5;

/* ——— primitivas (todo en mm) ——— */
const SPARK = "M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z";
const spark = (s, c, style = "") => `<svg viewBox="0 0 24 24" style="display:block;flex:none;width:${s};height:${s};${style}"><path fill="${c}" d="${SPARK}"/></svg>`;
const at = (x, y, html, style = "") => `<div style="position:absolute;left:${x}mm;top:${y}mm;${style}">${html}</div>`;
const mid = (x, y, html, style = "") => at(x, y, html, `transform:translate(-50%,-50%);${style}`);
const hline = (x, y, w, c, sw = 0.2, op = 1) => at(x, y, "", `width:${w}mm;height:${sw}mm;background:${c};opacity:${op}`);
const vline = (x, y, h, c, sw = 0.2, op = 1) => at(x, y, "", `width:${sw}mm;height:${h}mm;background:${c};opacity:${op}`);
const text = (html, size, c, style = "") => `<div style="font-family:${SANS};font-size:${size}mm;color:${c};white-space:nowrap;line-height:1.25;${style}">${html}</div>`;
const serif = (html, size, c, style = "") => `<div style="font-family:${SERIF};font-size:${size}mm;color:${c};white-space:nowrap;line-height:1.15;${style}">${html}</div>`;
const eyebrow = (html, size, c, tr = 0.4, style = "") => text(html, size, c, `font-weight:500;letter-spacing:${tr}em;text-transform:uppercase;padding-left:${tr}em;${style}`);
const bleed = (t, extra = "") => (t.bg ? `<div style="position:absolute;inset:-${BLEED}mm;background:${t.bg};${extra}"></div>` : "");

/** Marco de filete con esquinas libres para una estrella. */
function frame(W, H, i, c, sw, gap, op = 1) {
  return (
    hline(i + gap, i, W - 2 * i - 2 * gap, c, sw, op) + hline(i + gap, H - i - sw, W - 2 * i - 2 * gap, c, sw, op) +
    vline(i, i + gap, H - 2 * i - 2 * gap, c, sw, op) + vline(W - i - sw, i + gap, H - 2 * i - 2 * gap, c, sw, op)
  );
}
const cornerSparks = (W, H, i, s, c) =>
  [[i, i], [W - i, i], [i, H - i], [W - i, H - i]].map(([x, y]) => mid(x, y, spark(`${s}mm`, c))).join("");

/** Logotipo principal (réplica de <Wordmark/>). fs en mm. */
const wordmark = (fs, c, ac, tag = true) => `
<div style="display:inline-flex;flex-direction:column;align-items:center;line-height:1;color:${c};font-family:${SERIF};font-size:${fs}mm">
  <span style="letter-spacing:-.03em;white-space:nowrap">Caro Sáez</span>
  ${tag ? `<span style="margin-top:.16em;display:flex;width:78%;align-items:center;gap:.22em;color:${ac}">
    <span style="flex:1;height:max(.14mm,.012em);background:currentColor;opacity:.7"></span>${spark(".22em", "currentColor")}
    <span style="flex:1;height:max(.14mm,.012em);background:currentColor;opacity:.7"></span></span>
  <span style="margin-top:.18em;padding-left:.62em;font-family:${SANS};font-size:.2em;font-weight:500;letter-spacing:.62em;color:${c}">JOYAS</span>` : ""}
</div>`;

/** Monograma C|S (réplica de <Monogram/>). */
const mono = (fs, c, ac) => `
<div style="display:inline-flex;align-items:center;line-height:1;color:${c};font-family:${SERIF};font-size:${fs}mm">
  <span>C</span>
  <span style="position:relative;display:inline-block;margin:0 .14em;height:1.05em;width:max(.14mm,.012em);background:currentColor;opacity:.7">
    <span style="position:absolute;left:50%;bottom:-.32em;transform:translateX(-50%);display:block;width:.3em;height:.3em;color:${ac}">${spark("100%", "currentColor")}</span>
  </span>
  <span>S</span>
</div>`;

let uid = 0;
/** Sello circular (réplica de <Seal/>). size = diámetro del corte en mm. */
function seal({ size, c, ac, disc = null, rays = false, guide = null, inner = null }) {
  const id = `s${++uid}`;
  const pad = rays ? 30 : 0;
  const vb = 200 + 2 * pad;
  const px = (size * vb) / 200;
  const u = 200 / size; // unidades por mm
  const rayLines = rays
    ? Array.from({ length: 72 }, (_, i) => {
        const a = (i * 5 * Math.PI) / 180, r1 = 104, r2 = i % 2 === 0 ? 127 : 115;
        return `<line x1="${100 + r1 * Math.sin(a)}" y1="${100 - r1 * Math.cos(a)}" x2="${100 + r2 * Math.sin(a)}" y2="${100 - r2 * Math.cos(a)}" stroke="${c}" stroke-width=".9" stroke-linecap="round"/>`;
      }).join("")
    : "";
  return `<svg width="${px}mm" height="${px}mm" viewBox="${-pad} ${-pad} ${vb} ${vb}" style="display:block;overflow:visible">
  <defs><path id="${id}t" d="M 30 100 A 70 70 0 0 1 170 100"/><path id="${id}b" d="M 22 100 A 78 78 0 0 0 178 100"/></defs>
  ${disc ? `<circle cx="100" cy="100" r="${100 + BLEED * u}" fill="${disc}"/>` : ""}
  ${guide ? `<circle cx="100" cy="100" r="99" fill="none" stroke="${guide}" stroke-width="1"/>` : ""}
  <circle cx="100" cy="100" r="96" fill="none" stroke="${inner ?? c}" stroke-opacity="${inner ? 1 : 0.55}" stroke-width="${inner ? 1.4 : 1.1}"/>
  ${inner ? `<circle cx="100" cy="100" r="91" fill="none" stroke="${inner}" stroke-opacity=".5" stroke-width=".7"/>` : ""}
  ${rayLines}
  <text fill="${c}" style="font-family:${SANS};font-size:13px;letter-spacing:.42em;font-weight:500"><textPath href="#${id}t" startOffset="50%" text-anchor="middle">CARO SÁEZ</textPath></text>
  <text fill="${c}" style="font-family:${SANS};font-size:11px;letter-spacing:.5em;font-weight:500"><textPath href="#${id}b" startOffset="50%" text-anchor="middle">JOYAS</textPath></text>
  <text x="100" y="112" text-anchor="middle" fill="${c}" style="font-family:${SERIF};font-size:38px">C<tspan dx="10" fill-opacity=".6">|</tspan><tspan dx="10">S</tspan></text>
  <path d="M100 124c.3 3.2 2.8 5.7 6 6-3.2.3-5.7 2.8-6 6-.3-3.2-2.8-5.7-6-6 3.2-.3 5.7-2.8 6-6Z" fill="${ac}"/>
  <path d="M22 95c.25 2.6 2.4 4.75 5 5-2.6.25-4.75 2.4-5 5-.25-2.6-2.4-4.75-5-5 2.6-.25 4.75-2.4 5-5Z" fill="${c}"/>
  <path d="M178 95c.25 2.6 2.4 4.75 5 5-2.6.25-4.75 2.4-5 5-.25-2.6-2.4-4.75-5-5 2.6-.25 4.75-2.4 5-5Z" fill="${c}"/>
</svg>`;
}

/** Sello mini: monograma dentro de doble anillo. */
function miniSeal({ size, c, ac, disc = null, guide = null }) {
  const u = 200 / size;
  return `<svg width="${size}mm" height="${size}mm" viewBox="0 0 200 200" style="display:block;overflow:visible">
  ${disc ? `<circle cx="100" cy="100" r="${100 + BLEED * u}" fill="${disc}"/>` : ""}
  ${guide ? `<circle cx="100" cy="100" r="99" fill="none" stroke="${guide}" stroke-width="1.4"/>` : ""}
  <circle cx="100" cy="100" r="93" fill="none" stroke="${c}" stroke-width="2.2"/>
  <circle cx="100" cy="100" r="84" fill="none" stroke="${c}" stroke-opacity=".5" stroke-width="1.1"/>
  <text x="100" y="116" text-anchor="middle" fill="${c}" style="font-family:${SERIF};font-size:66px">C<tspan dx="12" fill-opacity=".6">|</tspan><tspan dx="12">S</tspan></text>
  <path d="M100 128c.5 5.5 4.5 9.5 10 10-5.5.5-9.5 4.5-10 10-.5-5.5-4.5-9.5-10-10 5.5-.5 9.5-4.5 10-10Z" fill="${ac}"/>
</svg>`;
}

/* ——— etiquetas (cada una: w, h en mm y render(t)) ——— */
const tapaCream = {
  key: "tapa-cream", w: 80, h: 80,
  render: (t) => bleed(t) + frame(80, 80, 3.4, t.hair, 0.3, 3.6) + frame(80, 80, 5, t.soft, 0.15, 5.6) + cornerSparks(80, 80, 3.55, 2.8, t.ac) +
    mid(40, 14, spark("2.4mm", t.ac)) +
    mid(40, 38, wordmark(12.6, t.fg, t.ac)) +
    mid(40, 62.5, eyebrow("Joyas que te acompañan", 1.7, t.fg, 0.32)) +
    mid(40, 66.2, eyebrow("en todas tus historias", 1.7, t.fg, 0.32)),
};
const tapaKraft = {
  key: "tapa-kraft", w: 80, h: 80,
  render: (t) => frame(80, 80, 3.4, t.hair, 0.35, 3.6) + frame(80, 80, 5.2, t.soft, 0.15, 5.8, 0.6) + cornerSparks(80, 80, 3.55, 2.8, t.ac) +
    mid(40, 40, seal({ size: 52, c: t.fg, ac: t.ac, guide: null, inner: t.fg })) +
    mid(40, 9.6, eyebrow("Hecho con amor", 1.8, t.fg, 0.4)) +
    mid(40, 70.4, eyebrow("carosaez.cl", 1.8, t.fg, 0.4)),
};
const tapaHolo = {
  key: "tapa-holo", w: 80, h: 80,
  render: (t) => frame(80, 80, 3.4, t.hair, 0.35, 3.6) + cornerSparks(80, 80, 3.55, 2.8, t.ac) +
    mid(40, 40, seal({ size: 50, c: t.fg, ac: t.ac, rays: true, inner: t.fg })),
};
const lateralCream = {
  key: "lateral", w: 80, h: 25,
  render: (t) => bleed(t) + frame(80, 25, 2.2, t.hair, 0.25, 2.6) + cornerSparks(80, 25, 2.325, 2.2, t.ac) +
    mid(40, 12.2, wordmark(6.6, t.fg, t.ac)) +
    hline(8, 12.5, 14, t.hair, 0.18, 0.8) + hline(58, 12.5, 14, t.hair, 0.18, 0.8) +
    mid(24.5, 12.5, spark("1.7mm", t.ac)) + mid(55.5, 12.5, spark("1.7mm", t.ac)),
};
const BANDA_TEXT = {
  cream: ["CARO SÁEZ", "ÁBRELO CON CARIÑO", "JOYAS"],
  kraft: ["CARO SÁEZ", "ÁBRELO CON CARIÑO", "JOYAS"],
  holo: ["CARO SÁEZ", "HECHO CON AMOR", "JOYAS"],
};
const banda = {
  key: "banda", w: 90, h: 18,
  render: (t) => {
    const words = BANDA_TEXT[t.name];
    const items = words.map((w) => eyebrow(w, 2.05, t.fg, 0.34, "padding-left:0")).flatMap((h, i) => (i ? [spark("1.9mm", t.ac), h] : [h]));
    return bleed(t) + hline(0, 3.2, 90, t.hair, 0.22, 0.9) + hline(0, 3.9, 90, t.soft, 0.12, 0.7) +
      hline(0, 14.1, 90, t.soft, 0.12, 0.7) + hline(0, 14.8, 90, t.hair, 0.22, 0.9) +
      mid(45, 9, `<div style="display:flex;align-items:center;gap:2.6mm">${items.join("")}</div>`);
  },
};
const selloCream = (size) => ({
  key: `sello-${size}`, w: size, h: size, round: true,
  render: (t) => at(0, 0, seal({ size, c: t.fg, ac: t.ac, disc: t.bg ?? undefined, inner: t.ac })),
});
const selloInk = (size, rays = false) => ({
  key: `sello-${size}`, w: size, h: size, round: true,
  render: (t) => at(0, 0, seal({ size, c: t.fg, ac: t.ac, guide: t.fg, inner: t.fg })),
});
const miniSello = (size) => ({
  key: `mini-${size}`, w: size, h: size, round: true,
  render: (t) => at(0, 0, miniSeal({ size, c: t.fg, ac: t.ac, guide: t.fg })),
});
const estrella = {
  key: "estrella", w: 20, h: 20,
  render: (t) => mid(10, 10, spark("15mm", t.fg)) + mid(16.8, 3.6, spark("3.2mm", t.fg)) + mid(3.6, 16.6, spark("2.6mm", t.fg)),
};
const FRAME_SM = (t, W = 58, H = 35) => frame(W, H, 1.8, t.hair, 0.22, 2.2) + cornerSparks(W, H, 1.9, 1.8, t.ac);
const paraDe = {
  key: "para-de", w: 58, h: 35,
  render: (t) => bleed(t) + FRAME_SM(t) + mid(29, 7.4, mono(4.6, t.fg, t.ac)) +
    at(7, 14.4, serif("<i>Para</i>", 3.1, t.fg)) + hline(17.5, 18.1, 33.5, t.hair, 0.18, 0.9) +
    at(7, 21.9, serif("<i>De</i>", 3.1, t.fg)) + hline(13, 25.6, 38, t.hair, 0.18, 0.9) +
    mid(29, 30.4, eyebrow("con cariño", 1.55, t.fg, 0.4)),
};
const ficha = {
  key: "ficha", w: 58, h: 35,
  render: (t) => bleed(t) + FRAME_SM(t) +
    mid(29, 7.4, eyebrow("Caro Sáez Joyas", 1.85, t.fg, 0.42)) +
    mid(29, 11.2, `<div style="display:flex;width:16mm;align-items:center;gap:1.2mm;color:${t.ac}"><span style="flex:1;height:.15mm;background:currentColor;opacity:.7"></span>${spark("1.6mm", "currentColor")}<span style="flex:1;height:.15mm;background:currentColor;opacity:.7"></span></div>`) +
    mid(29, 16.2, serif("<i>Hecho con amor en Chile</i>", 3.1, t.fg)) +
    mid(29, 21.6, text("carosaez.cl  ·  @carosaez.joyas", 1.85, t.text, "letter-spacing:.06em")) +
    mid(29, 27, text("Guárdala en su caja, lejos de perfumes,<br>cloro y humedad.", 1.6, t.text, "text-align:center;opacity:.85")),
};
const gracias = {
  key: "gracias", w: 58, h: 35,
  render: (t) => bleed(t) + FRAME_SM(t) +
    mid(29, 12.8, serif("<i>Gracias</i>", 8.6, t.fg)) +
    mid(29, 20.6, spark("2.2mm", t.ac)) +
    mid(29, 25.6, eyebrow("Que cada joya te recuerde", 1.55, t.fg, 0.3)) +
    mid(29, 28.6, eyebrow("tu propia luz", 1.55, t.fg, 0.3)),
};

/* ——— maquetación de hojas ——— */
const PW = 210, PH = 297, G = 6, MX = 12, MY = 12;
function place(page, items, y, theme, xStart = null) {
  const total = items.reduce((s, it) => s + it.w, 0) + G * (items.length - 1);
  let x = xStart ?? (PW - total) / 2;
  const rowH = Math.max(...items.map((i) => i.h));
  const top = y - G / 2, bot = y + rowH + G / 2;
  page.cuts.h.push([top, 8, 202], [bot, 8, 202]);
  items.forEach((it, i) => {
    page.html += `<div style="position:absolute;left:${x}mm;top:${y}mm;width:${it.w}mm;height:${it.h}mm">${it.render(theme)}</div>`;
    if (i < items.length - 1) page.cuts.v.push([x + it.w + G / 2, top, bot]);
    x += it.w + G;
  });
  return y + rowH + G;
}
const repeat = (it, n) => Array.from({ length: n }, () => it);
function cutsSvg(cuts, c) {
  const seen = new Set();
  const L = [];
  for (const [k, list] of [["h", cuts.h], ["v", cuts.v]]) {
    for (const [a, b, e] of list) {
      const key = `${k}${a.toFixed(2)}${b.toFixed(2)}${e.toFixed(2)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      L.push(k === "h" ? `<line x1="${b}" y1="${a}" x2="${e}" y2="${a}"/>` : `<line x1="${a}" y1="${b}" x2="${a}" y2="${e}"/>`);
      if (k === "h" && b <= 8.5) L.push(`<text x="3.2" y="${a + 1.1}" stroke="none" fill="${c}" font-size="3.2" font-family="Apple Symbols, Arial Unicode MS, sans-serif">&#9986;</text>`);
    }
  }
  return `<svg viewBox="0 0 ${PW} ${PH}" style="position:absolute;left:0;top:0;width:${PW}mm;height:${PH}mm" stroke="${c}" stroke-opacity=".75" stroke-width=".15" stroke-dasharray="1.3 1" fill="none">${L.join("")}</svg>`;
}
const footer = (label, c) => at(0, PH - 7.2, `<div style="width:${PW}mm;text-align:center;font-family:${SANS};font-size:1.9mm;letter-spacing:.14em;color:${c};text-transform:uppercase">${label}</div>`);

function printSheet(label, theme, build) {
  const page = { html: "", cuts: { h: [], v: [] }, cls: "print" };
  build(page, theme);
  page.html += cutsSvg(page.cuts, "#6b5a4a") + footer(label, "#8b7b6b");
  return page;
}

/* Hoja 1 — adhesivo crema (color completo) */
const sheetCream = printSheet("Hoja 1 · Papel adhesivo blanco/crema · imprimir al 100 % · color", T.cream, (p, t) => {
  let y = MY;
  y = place(p, repeat(tapaCream, 2), y, t);
  y = place(p, repeat(lateralCream, 2), y, t);
  y = place(p, repeat(banda, 2), y, t);
  y = place(p, repeat(banda, 2), y, t);
  y = place(p, repeat(selloCream(40), 4), y, t);
  y = place(p, [paraDe, ficha, gracias], y, t);
});

/* Hoja 2 — fotográfico kraft (una sola tinta oscura) */
const sheetKraft = printSheet("Hoja 2 · Papel fotográfico kraft adhesivo · imprimir al 100 % · tinta oscura", T.kraft, (p, t) => {
  let y = MY;
  y = place(p, repeat(tapaKraft, 2), y, t);
  y = place(p, repeat(banda, 2), y, t);
  y = place(p, repeat(banda, 2), y, t);
  y = place(p, repeat(selloInk(40), 4), y, t);
  y = place(p, [paraDe, paraDe, gracias], y, t);
  y = place(p, [ficha, ficha, gracias], y, t);
});

/* Hoja 3 — holográfico PET (tinta oscura sobre el holograma) */
const sheetHolo = printSheet("Hoja 3 · Papel adhesivo holográfico PET · imprimir al 100 % · tinta oscura", T.holo, (p, t) => {
  let y = MY;
  const x0 = (PW - (80 + G + 35 * 2 + G)) / 2;
  place(p, [tapaHolo], y, t, x0);
  const sx = x0 + 80 + G;
  for (const [r, c] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
    const it = selloInk(35);
    p.html += `<div style="position:absolute;left:${sx + c * (35 + G)}mm;top:${y + r * (35 + G)}mm;width:35mm;height:35mm">${it.render(t)}</div>`;
  }
  p.cuts.v.push([x0 + 83, y - G / 2, y + 80 + G / 2], [sx + 35 + G / 2, y - G / 2, y + 80 + G / 2]);
  p.cuts.h.push([y + 38, x0 + 83, 202]);
  y += 80 + G;
  y = place(p, repeat(miniSello(25), 6), y, t);
  y = place(p, repeat(banda, 2), y, t);
  y = place(p, repeat(banda, 2), y, t);
  y = place(p, repeat(estrella, 7), y, t);
  y = place(p, repeat(miniSello(30), 5), y, t);
});

/* ——— maqueta isométrica ——— */
function isoBox() {
  const a = 90, h = 50, seam = 22, k = 0.8660254, cxm = 105, cy0 = 6;
  const face = (css, bg, inner) => `<div style="position:absolute;left:0;top:0;width:${css.w}mm;height:${css.h}mm;transform-origin:0 0;transform:translate(${css.x}mm,${css.y}mm) matrix(${css.m});background:${bg}">${inner}</div>`;
  const hair = (n) => `<div style="position:absolute;left:0;right:0;top:${seam}mm;height:.5mm;background:rgba(80,60,40,.18)"></div><div style="position:absolute;left:0;right:0;top:${seam + 0.5}mm;height:1.2mm;background:linear-gradient(rgba(80,60,40,.14),transparent)"></div>`;
  const topInner = `<div style="position:absolute;left:5mm;top:5mm;width:80mm;height:80mm">${tapaCream.render(T.cream)}</div>`;
  const leftInner = hair() + `<div style="position:absolute;left:5mm;top:${seam + 2.5}mm;width:80mm;height:25mm">${lateralCream.render(T.cream)}</div>`;
  const rightInner = hair() +
    `<div style="position:absolute;left:0;top:${seam - 9}mm;width:90mm;height:18mm">${banda.render(T.cream)}</div>` +
    `<div style="position:absolute;left:${a / 2 - 14}mm;top:${seam - 14}mm;width:28mm;height:28mm"><div style="position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 20deg,#f7d9ee,#cfe9f7,#e5f7d9,#fbefc6,#f1d3f5,#cfe6fb,#f7d9ee);box-shadow:0 0 .6mm rgba(0,0,0,.25)"></div><div style="position:absolute;left:0;top:0">${miniSeal({ size: 28, c: C.ink, ac: C.ink })}</div></div>`;
  return `<div style="position:absolute;left:0;top:0;width:${PW}mm;height:160mm">
    <div style="position:absolute;left:${cxm - 85}mm;top:${cy0 + 118}mm;width:170mm;height:22mm;border-radius:50%;background:radial-gradient(closest-side,rgba(110,85,60,.28),transparent)"></div>
    ${face({ w: a, h: h, x: cxm - a * k, y: cy0 + a * 0.5, m: `${k},0.5,0,1,0,0` }, `linear-gradient(180deg,#eadfce,#e2d4c1)`, leftInner)}
    ${face({ w: a, h: h, x: cxm, y: cy0 + a, m: `${k},-0.5,0,1,0,0` }, `linear-gradient(180deg,#f1e7d8,#ebdfcd)`, rightInner)}
    ${face({ w: a, h: a, x: cxm, y: cy0, m: `${k},0.5,${-k},0.5,0,0` }, `#f8f1e7`, topInner)}
  </div>`;
}

/* ——— páginas de presentación ——— */
const SW = {
  kraft: `background:linear-gradient(135deg,#cdaa80,#bd966b);`,
  cream: `background:${C.cream};box-shadow:inset 0 0 0 .3mm ${C.beige};`,
  holo: `background:conic-gradient(from 30deg,#f7d9ee,#cfe9f7,#e5f7d9,#fbefc6,#f1d3f5,#cfe6fb,#f7d9ee);`,
};
const pageFrame = (c = C.gold) => frame(PW, PH, 9, c, 0.3, 6) + frame(PW, PH, 11, C.beige, 0.15, 8) + cornerSparks(PW, PH, 9.15, 3.4, C.gold);

const cover = {
  cls: "preview",
  html: `<div style="position:absolute;inset:0;background:${C.cream}"></div>` + pageFrame() +
    mid(105, 28, eyebrow("Kit de marca · Packaging", 2.6, C.taupe, 0.5)) +
    mid(105, 112, wordmark(40, C.bronze, C.gold)) +
    mid(105, 168, eyebrow("Etiquetas para caja", 3.2, C.ink, 0.5)) +
    mid(105, 178, serif("<i>9 × 9 × 5 cm</i>", 7, C.bronze)) +
    mid(105, 191, `<div style="display:flex;width:36mm;align-items:center;gap:2.5mm;color:${C.gold}"><span style="flex:1;height:.2mm;background:currentColor;opacity:.7"></span>${spark("3mm", "currentColor")}<span style="flex:1;height:.2mm;background:currentColor;opacity:.7"></span></div>`) +
    [["kraft", "Papel fotográfico", "kraft adhesivo"], ["cream", "Papel adhesivo", "blanco / crema"], ["holo", "Adhesivo holográfico", "PET"]].map(([k, a, b], i) => {
      const x = 105 + (i - 1) * 54;
      return mid(x, 218, `<div style="width:30mm;height:30mm;border-radius:50%;${SW[k]}"></div>`) + mid(x, 242, eyebrow(a, 1.9, C.ink, 0.28)) + mid(x, 245.6, serif(`<i>${b}</i>`, 2.8, C.bronze));
    }).join("") +
    mid(105, 270, eyebrow("Versión 1.0 · noviembre 2026", 1.9, C.taupe, 0.4)),
};

const mockup = {
  cls: "preview",
  html: `<div style="position:absolute;inset:0;background:${C.cream}"></div>` + pageFrame() +
    mid(105, 24, eyebrow("Así se verá tu caja", 2.4, C.taupe, 0.5)) +
    mid(105, 36, serif("Una caja que se <i>reconoce</i> al instante", 6.6, C.bronze)) +
    at(0, 44, isoBox()) +
    (() => {
      const rows = [
        ["1", "Tapa", "80 × 80 mm · centrada sobre la tapa"],
        ["2", "Banda de apertura", "90 × 18 mm · cruza la unión tapa–base; se corta al abrir"],
        ["3", "Sello", "Ø 25–40 mm · sobre la banda o en el cierre"],
        ["4", "Lateral", "80 × 25 mm · solo sobre la base, nunca cruza la unión"],
      ];
      return rows.map(([n, a, b], i) => {
        const x = 24 + (i % 2) * 88, y = 206 + Math.floor(i / 2) * 20;
        return at(x, y, `<div style="display:flex;gap:3mm;align-items:flex-start"><div style="flex:none;width:6mm;height:6mm;border-radius:50%;border:.25mm solid ${C.gold};color:${C.bronze};font-family:${SERIF};font-size:3.2mm;display:grid;place-items:center">${n}</div><div>${eyebrow(a, 2, C.ink, 0.3, "padding-left:0")}<div style="margin-top:1mm;font-family:${SANS};font-size:2.1mm;line-height:1.45;color:${C.taupe};width:68mm;white-space:normal">${b}</div></div></div>`);
      }).join("");
    })() +
    mid(105, 258, serif("<i>Medidas orientativas: ajusta según el alto real de tu tapa.</i>", 2.6, C.taupe)),
};

const guide = {
  cls: "preview",
  html: `<div style="position:absolute;inset:0;background:${C.cream}"></div>` + pageFrame() +
    mid(105, 24, eyebrow("Guía rápida", 2.4, C.taupe, 0.5)) +
    mid(105, 35, serif("Imprime, corta y <i>pega</i>", 7, C.bronze)) +
    (() => {
      const blocks = [
        ["Hoja 1", "Adhesivo blanco / crema", "Color completo. Tapa, laterales, bandas y sellos en el crema y bronce de la marca.", "cream"],
        ["Hoja 2", "Fotográfico kraft", "El kraft no imprime blanco: por eso va todo en una sola tinta oscura. Incluye tarjetas “Para / De”, fichas y “Gracias”.", "kraft"],
        ["Hoja 3", "Holográfico PET", "Tinta oscura sobre el holograma: los rayos finos y la estrella hacen que brille. Para sellos de cierre y detalles.", "holo"],
      ];
      return blocks.map(([h, n, d, k], i) => {
        const y = 52 + i * 31;
        return mid(30, y + 10, `<div style="width:22mm;height:22mm;border-radius:50%;${SW[k]}"></div>`) +
          at(48, y, eyebrow(`${h} · ${n}`, 2.3, C.ink, 0.28, "padding-left:0")) +
          at(48, y + 5, `<div style="font-family:${SANS};font-size:2.5mm;line-height:1.55;color:${C.taupe};width:132mm;white-space:normal">${d}</div>`);
      }).join("");
    })() +
    hline(24, 142, 162, C.beige, 0.2) +
    at(24, 150, eyebrow("Para imprimir", 2.3, C.ink, 0.3, "padding-left:0")) +
    at(24, 157, `<ol style="margin:0;padding-left:5mm;font-family:${SANS};font-size:2.5mm;line-height:1.7;color:${C.taupe};width:162mm">
      <li>Haz primero una <b>prueba en papel normal</b> con la página 7 (tamaño real) y comprueba cómo calza en tu caja.</li>
      <li>En el diálogo de impresión elige <b>Tamaño real / 100 %</b> (nunca “Ajustar a página”), papel A4 y calidad alta.</li>
      <li>Kraft: tipo de papel fotográfico mate. Holográfico: deja secar 10 minutos antes de manipular.</li>
      <li>Si tu impresora es láser, usa papel PET apto para láser; en inyección, el recubierto para tinta.</li></ol>`) +
    at(24, 201, eyebrow("Para cortar", 2.3, C.ink, 0.3, "padding-left:0")) +
    at(24, 208, `<ol style="margin:0;padding-left:5mm;font-family:${SANS};font-size:2.5mm;line-height:1.7;color:${C.taupe};width:162mm">
      <li><b>Guillotina:</b> alinea la cuchilla con las <b>líneas punteadas</b> (✂): primero los cortes horizontales, que separan las filas, y luego los verticales.</li>
      <li>El diseño sangra 1,5 mm por fuera del corte, así que no quedan bordes blancos aunque cortes algo corrido.</li>
      <li><b>Tijeras:</b> los sellos redondos se recortan siguiendo el borde del círculo (en kraft y holográfico el borde del sello trae una línea guía).</li>
      <li>Pega con la caja a temperatura ambiente, desde el centro hacia los bordes, y presiona 10 segundos.</li></ol>`) +
    mid(105, 262, `<div style="display:flex;width:44mm;align-items:center;gap:3mm;color:${C.gold}"><span style="flex:1;height:.2mm;background:currentColor;opacity:.7"></span>${spark("3mm", "currentColor")}<span style="flex:1;height:.2mm;background:currentColor;opacity:.7"></span></div>`) +
    mid(105, 268, serif("<i>Más que joyas, pequeños recordatorios de lo increíble que eres.</i>", 3, C.bronze)),
};

/* ——— página 7: prueba de tamaño real ——— */
const proof = (() => {
  const c = "#444";
  let h = at(0, 12, `<div style="width:${PW}mm;text-align:center;font-family:${SANS};font-size:2.2mm;letter-spacing:.18em;text-transform:uppercase;color:${c}">Prueba de tamaño real · imprímela en papel normal al 100 %</div>`);
  const dash = (x, y, w, hh, extra = "") => at(x, y, "", `width:${w}mm;height:${hh}mm;border:.2mm dashed ${c};box-sizing:border-box;${extra}`);
  const lab = (x, y, s) => at(x, y, `<div style="font-family:${SANS};font-size:1.9mm;color:${c};white-space:nowrap">${s}</div>`);
  const x0 = 12;
  // vista superior
  h += lab(x0, 22, "Vista superior de la caja · 90 × 90 mm") + dash(x0, 26, 90, 90) + dash(x0 + 5, 31, 80, 80, `border-style:solid;border-color:${C.gold}`) + mid(x0 + 45, 71, `<div style="font-family:${SANS};font-size:2.2mm;color:${c};text-align:center">Tapa<br>80 × 80 mm</div>`);
  // vistas laterales
  const fx = x0 + 96;
  h += lab(fx, 22, "Frente · 90 × 50 mm (con banda de apertura)") + dash(fx, 26, 90, 50) + hline(fx, 26 + 22, 90, c, 0.2, 0.8) + lab(fx + 1.5, 26 + 23.4, "unión tapa–base") +
    dash(fx, 26 + 13, 90, 18, `border-style:solid;border-color:${C.gold}`) + mid(fx + 45, 26 + 9, `<div style="font-family:${SANS};font-size:2.1mm;color:${c}">Banda 90 × 18 mm</div>`);
  h += lab(fx, 84, "Lado · 90 × 50 mm (con lateral)") + dash(fx, 88, 90, 50) + hline(fx, 88 + 22, 90, c, 0.2, 0.8) + lab(fx + 1.5, 88 + 18.2, "unión tapa–base") +
    dash(fx + 5, 88 + 23.5, 80, 25, `border-style:solid;border-color:${C.gold}`) + mid(fx + 45, 88 + 36, `<div style="font-family:${SANS};font-size:2.1mm;color:${c}">Lateral 80 × 25 mm</div>`);
  // tamaños sueltos
  let y = 146;
  const circ = (x, yy, d, s) => at(x, yy, "", `width:${d}mm;height:${d}mm;border:.2mm solid ${c};border-radius:50%;box-sizing:border-box`) + lab(x, yy + d + 1.5, s);
  h += circ(x0, y, 40, "Sello Ø 40") + circ(x0 + 46, y, 35, "Sello Ø 35") + circ(x0 + 88, y, 30, "Sello Ø 30") + circ(x0 + 124, y, 25, "Sello Ø 25") + dash(x0 + 156, y, 20, 20) + lab(x0 + 156, y + 21.5, "Estrella 20 × 20");
  y += 52;
  h += dash(x0, y, 58, 35) + lab(x0, y + 36.5, "Ficha · Para/De · Gracias 58 × 35") + dash(x0 + 66, y, 90, 18) + lab(x0 + 66, y + 19.5, "Banda 90 × 18") + dash(x0 + 66, y + 25, 80, 25) + lab(x0 + 66, y + 51.5, "Lateral 80 × 25");
  h += hline(x0, 262, 100, c, 0.3) + lab(x0, 264, "Regla de control: esta línea mide exactamente 100 mm.") + hline(x0, 262 - 1.2, 0.3, c, 2.4) + vline(x0 + 100, 262 - 1.2, 2.4, c, 0.3) + vline(x0 + 50, 262 - 0.8, 1.6, c, 0.3);
  return { cls: "print", html: h };
})();

const pages = [cover, mockup, guide, sheetCream, sheetKraft, sheetHolo, proof];

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Etiquetas Caro Sáez · Caja 9×9×5</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600&family=Playfair+Display:ital,wght@0,400;0,500;1,400&display=block" rel="stylesheet">
<style>
@page{size:210mm 297mm;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{position:relative;width:210mm;height:297mm;overflow:hidden;background:#fff;page-break-after:always;break-after:page}
.page:last-child{page-break-after:auto;break-after:auto}
</style></head><body>
${pages.map((p, i) => `<section class="page" data-p="${i + 1}">${p.html}</section>`).join("\n")}
<script>
const q=new URLSearchParams(location.search).get("p");
if(q){document.querySelectorAll(".page").forEach(s=>{if(s.dataset.p!==q)s.style.display="none"})}
</script></body></html>`;

mkdirSync(dirname(OUT), { recursive: true });
const htmlPath = resolve(process.env.ETIQUETAS_HTML ?? `${tmpdir()}/etiquetas-carosaez.html`);
writeFileSync(htmlPath, html);
console.log("HTML:", htmlPath);
if (!process.env.ETIQUETAS_NO_PDF) {
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${OUT}`, "--virtual-time-budget=20000", `file://${htmlPath}`], { stdio: "ignore" });
  console.log("PDF:", OUT);
}
