/**
 * PDF único con los logos (principal, sello redondo y monograma) en sus 4 versiones de color, vectorial.
 *   node scripts/branding/marca-logos-pdf.mjs   → ~/Desktop/CaroSaez-Entrega/marca/Logos-CaroSaez.pdf
 */
import { execFileSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { COLORS as C, KINDS, OUT, VARIANTS, logoSvg } from "./marca-logos.mjs";

const FONTS = join(import.meta.dirname, "../../src/assets/fonts");
const W = { principal: "74mm", sello: "46mm", monograma: "30mm" };
const pages = Object.entries(KINDS).map(([kind, label], i) => `
<section class="page"><header><span class="eb">Caro Sáez Joyas · Logotipos</span><span>${String(i + 1).padStart(2, "0")} / 03</span></header>
<h1>${label}</h1>
<div class="grid">${Object.entries(VARIANTS).map(([v, m]) => `<div class="cell" style="background:${m.bg};${m.bg === "#ffffff" || m.bg === C.cream ? `border:.2mm solid ${C.beige}` : ""}"><div style="width:${W[kind]}" class="lg">${logoSvg(kind, v)}</div><span style="color:${["blanco", "dorado"].includes(v) ? "#e8d9c9" : C.taupe}">${m.label}</span></div>`).join("")}</div>
<footer>Archivos vectoriales: carpetas logos/pdf y logos/svg · PNG con transparencia: logos/png · JPG: logos/jpg</footer></section>`).join("");
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:P;src:url("file://${FONTS}/PlayfairDisplay-Regular.ttf")}
@font-face{font-family:M;font-weight:500;src:url("file://${FONTS}/Montserrat-Medium.ttf")}
@font-face{font-family:M;font-weight:400;src:url("file://${FONTS}/Montserrat-Regular.ttf")}
@page{size:297mm 210mm;margin:0}*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:M;color:${C.ink}}
.page{width:297mm;height:210mm;position:relative;background:${C.cream};padding:22mm 20mm 14mm;page-break-after:always;overflow:hidden}
header{position:absolute;left:20mm;right:20mm;top:10mm;display:flex;justify-content:space-between;font-size:8pt;color:${C.taupe}}
.eb{font-weight:500;letter-spacing:.3em;text-transform:uppercase;font-size:7.5pt;color:${C.gold}}
h1{font-family:P;font-weight:400;font-size:24pt;color:${C.bronze};margin-bottom:8mm}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:6mm}.cell{height:68mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8mm;position:relative}
.cell span{position:absolute;bottom:3mm;font-size:7.5pt;letter-spacing:.06em}.lg svg{display:block;width:100%;height:auto}
footer{position:absolute;left:20mm;right:20mm;bottom:6mm;font-size:7pt;letter-spacing:.1em;color:${C.taupe};border-top:.2mm solid ${C.beige};padding-top:2mm}
</style></head><body>${pages}</body></html>`;
const hp = join(OUT, ".logos.html");
writeFileSync(hp, html);
execFileSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${join(OUT, "Logos-CaroSaez.pdf")}`, `file://${hp}`], { stdio: "ignore" });
rmSync(hp);
console.log("ok Logos-CaroSaez.pdf");
