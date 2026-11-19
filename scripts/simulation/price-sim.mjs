// Simulación Monte Carlo de compra por segmento socioeconómico (Chile) para fijar el precio del Collar Latido Libre.
//   node scripts/simulation/price-sim.mjs
// ADVERTENCIA: la disposición a pagar por segmento es un SUPUESTO (no hay datos públicos); los escenarios existen para
// ver qué precio aguanta si ese supuesto está equivocado. Reemplaza los parámetros con datos reales (Instagram/analítica).
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// --- PRNG reproducible (mulberry32) y normal (Box-Muller)
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const normal = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

// --- Economía unitaria real del dueño (CLP)
const COST = 9990, PACK = 1200 + 300 + 500, IVA = 1.19, FEE = 0.035, RET = 0.02;
const unitProfit = (P) => (P / IVA) * (1 - FEE - RET) - COST - PACK;

// --- Segmentos (ABC1 / C1 / C2). Valor percibido SIN experiencia (collar de acero con baño de oro, marca desconocida), CLP.
const SEG = {
  ABC1: { base: 19000, experience: 1.45, interest: 1.00 },
  C1:   { base: 16000, experience: 1.35, interest: 0.90 },
  C2:   { base: 12000, experience: 1.20, interest: 0.75 },
};
const TRUST = 0.92;      // marca nueva sin reseñas todavía
const SIGMA = 0.35;      // dispersión de la disposición a pagar (lognormal)
const SCEN = { Conservador: 0.80, Base: 1.00, Optimista: 1.25 };   // multiplicador de la disposición a pagar
const MIXES = {
  "Audiencia general (20/35/45)": { ABC1: 0.20, C1: 0.35, C2: 0.45 },
  "Audiencia Instagram de imagen (35/40/25)": { ABC1: 0.35, C1: 0.40, C2: 0.25 },
};
const PRICES = [14990, 17990, 19990, 22990, 24990, 26990, 27990, 29990, 32990, 34990, 39990];
const N = 200000; // personas simuladas por segmento y precio

// Calibración: conversión global (ficha → compra) = 3 % a $19.990 en escenario Base y mezcla general (rango sectorial moda 2,7–3,8 %)
function simulate(P, scen, seed) {
  const out = {};
  for (const [name, s] of Object.entries(SEG)) {
    const r = rng(seed + name.length * 7919 + P);
    const median = s.base * s.experience * TRUST * scen;
    let ok = 0;
    for (let i = 0; i < N; i++) { const wtp = median * Math.exp(SIGMA * normal(r)); if (wtp >= P) ok++; }
    out[name] = ok / N;
  }
  return out; // P(WTP ≥ precio) por segmento
}
const interestBase = (() => { // factor global para que Base/general a 19.990 convierta 3 %
  const p = simulate(19990, 1, 11); const mix = Object.values(MIXES)[0];
  const raw = Object.entries(SEG).reduce((a, [k, s]) => a + mix[k] * s.interest * p[k], 0);
  return 0.03 / raw;
})();

function evaluate(mix, scenMul, P) {
  const p = simulate(P, scenMul, 11);
  const bySeg = {}; let conv = 0;
  for (const [k, s] of Object.entries(SEG)) { bySeg[k] = Math.min(1, interestBase * s.interest * p[k]); conv += mix[k] * bySeg[k]; }
  const per1000 = conv * 1000;
  return { P, conv, bySeg, units: per1000, revenue: per1000 * P, profit: per1000 * unitProfit(P) };
}

const fmt = (n) => Math.round(n).toLocaleString("es-CL");
const pct = (x) => (x * 100).toFixed(2) + "%";
let html = `<!doctype html><meta charset=utf-8><title>Simulación de precio · Collar Latido Libre</title><style>body{font:14px Montserrat,Helvetica,sans-serif;color:#3b322a;background:#faf7f2;max-width:1100px;margin:30px auto;padding:0 20px}h1{font:400 30px Georgia,serif;color:#87674a}h2{font:400 20px Georgia,serif;color:#87674a;margin-top:34px}table{border-collapse:collapse;width:100%;margin:10px 0;font-size:13px}td,th{border-bottom:1px solid #e5d9cb;padding:6px 8px;text-align:right}th:first-child,td:first-child{text-align:left}th{color:#7a6e60}tr.best td{background:#f3ebe1;font-weight:600}.note{color:#7a6e60}</style><h1>Simulación de compra · Collar Latido Libre</h1><p class=note>Por cada 1.000 personas que ven la ficha. Costo unitario $${fmt(COST + PACK)} (collar $${fmt(COST)} + embalaje $${fmt(PACK)}), comisión ${FEE * 100}%, cambios ${RET * 100}%, IVA 19%. La disposición a pagar por segmento es un supuesto, no un dato.</p>`;
const bestByCase = {};
for (const [mixName, mix] of Object.entries(MIXES)) {
  html += `<h2>${mixName}</h2>`;
  for (const [scenName, mul] of Object.entries(SCEN)) {
    const rows = PRICES.map((P) => evaluate(mix, mul, P));
    const best = rows.reduce((a, b) => (b.profit > a.profit ? b : a));
    bestByCase[`${mixName} | ${scenName}`] = { best: best.P, rows };
    console.log(`\n== ${mixName} · ${scenName}: mejor precio por ganancia = $${fmt(best.P)}`);
    console.log("precio     conv.   ABC1    C1     C2   compras  ganancia/1000 visitas");
    for (const r of rows) console.log(`${String(fmt(r.P)).padStart(7)}  ${pct(r.conv).padStart(7)} ${pct(r.bySeg.ABC1).padStart(7)} ${pct(r.bySeg.C1).padStart(7)} ${pct(r.bySeg.C2).padStart(7)} ${r.units.toFixed(1).padStart(7)}  $${fmt(r.profit).padStart(9)}${r.P === best.P ? "  <== máx" : ""}`);
    html += `<h3 style="font-weight:600;margin:18px 0 0">${scenName} (disposición a pagar ×${mul})</h3><table><tr><th>Precio</th><th>Conversión</th><th>ABC1</th><th>C1</th><th>C2</th><th>Compras</th><th>Ingreso</th><th>Ganancia</th></tr>` +
      rows.map((r) => `<tr class="${r.P === best.P ? "best" : ""}"><td>$${fmt(r.P)}</td><td>${pct(r.conv)}</td><td>${pct(r.bySeg.ABC1)}</td><td>${pct(r.bySeg.C1)}</td><td>${pct(r.bySeg.C2)}</td><td>${r.units.toFixed(1)}</td><td>$${fmt(r.revenue)}</td><td>$${fmt(r.profit)}</td></tr>`).join("") + "</table>";
  }
}
// Robustez: ganancia relativa al máximo de cada caso; peor caso y promedio por precio
console.log("\n== ROBUSTEZ: % de la ganancia máxima que logra cada precio en cada caso (peor caso y promedio)");
const robust = PRICES.map((P) => {
  const rel = Object.values(bestByCase).map(({ rows }) => { const mx = Math.max(...rows.map((r) => r.profit)); return rows.find((r) => r.P === P).profit / mx; });
  return { P, worst: Math.min(...rel), avg: rel.reduce((a, b) => a + b, 0) / rel.length };
});
for (const r of robust) console.log(`$${fmt(r.P).padStart(7)}  peor caso ${(r.worst * 100).toFixed(0).padStart(3)}%  promedio ${(r.avg * 100).toFixed(0).padStart(3)}%`);
html += `<h2>Robustez entre los 6 casos</h2><p class=note>Qué % de la ganancia máxima de cada caso logra cada precio.</p><table><tr><th>Precio</th><th>Peor caso</th><th>Promedio</th></tr>${robust.map((r) => `<tr><td>$${fmt(r.P)}</td><td>${(r.worst * 100).toFixed(0)}%</td><td>${(r.avg * 100).toFixed(0)}%</td></tr>`).join("")}</table>`;
// Punto de cruce: cuánto ABC1 se necesita para que 29.990 supere a 24.990 (escenario Base)
console.log("\n== ¿Qué % de visitas ABC1 hace que $29.990 gane a $24.990? (escenario Base; resto repartido C1 60 % / C2 40 %)");
let cross = null;
for (let a = 0; a <= 1.0001; a += 0.01) { const mix = { ABC1: a, C1: (1 - a) * 0.6, C2: (1 - a) * 0.4 }; const hi = evaluate(mix, 1, 29990).profit, lo = evaluate(mix, 1, 24990).profit; if (hi >= lo) { cross = a; break; } }
console.log(cross == null ? "nunca en este rango" : `desde ~${(cross * 100).toFixed(0)}% de ABC1`);
html += `<h2>Punto de cruce $29.990 vs $24.990 (escenario Base)</h2><p>$29.990 supera a $24.990 solo si ${cross == null ? "ninguna mezcla lo logra" : `al menos ~${(cross * 100).toFixed(0)}% de quienes ven la ficha son ABC1`} (resto: 60% C1 / 40% C2).</p>`;
writeFileSync(join(homedir(), "Desktop/CaroSaez-Entrega/simulacion-precio-latido-libre.html"), html);
console.log("\nreporte: ~/Desktop/CaroSaez-Entrega/simulacion-precio-latido-libre.html · factor de interés calibrado:", interestBase.toFixed(3));
