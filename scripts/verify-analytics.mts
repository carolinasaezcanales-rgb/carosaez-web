/**
 * Verificación de la analítica de visitas (puro, sin AWS):
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/verify-analytics.mts
 */
import { cleanIp, hashIp, maskIp } from "@/server/analytics/ip";
import { aggregate, classifySource, hourlySeries, isBot, parseUa, rangeDays, visitDate, visitStamp } from "@/server/analytics/visits";
import type { VisitEvent } from "@/server/types";

let failures = 0;
let checks = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  checks++;
  if (!ok) {
    failures++;
    console.error(`FAIL ${name}`, detail ?? "");
  } else console.log(`ok   ${name}`);
}
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ── Enmascarado y huella
check("maskIp v4", maskIp("190.45.12.34") === "190.45.x.x");
check("maskIp v4 con puerto", maskIp("190.45.12.34:5555") === "190.45.x.x");
check("maskIp v4-mapeada", maskIp("::ffff:10.20.30.40") === "10.20.x.x");
check("maskIp v6", maskIp("2800:300:abcd:1::7") === "2800:300::", maskIp("2800:300:abcd:1::7"));
check("maskIp vacía", maskIp("") === "" && maskIp(undefined) === "");
check("cleanIp toma el primero de x-forwarded-for", cleanIp("1.2.3.4, 10.0.0.1") === "1.2.3.4");
const h1 = hashIp("190.45.12.34", "20261101", "secreto");
check("hashIp estable", h1 === hashIp("190.45.12.34", "20261101", "secreto") && h1.length === 32);
check("hashIp cambia por día", h1 !== hashIp("190.45.12.34", "20261102", "secreto"));
check("hashIp cambia por IP", h1 !== hashIp("190.45.12.35", "20261101", "secreto"));
check("hashIp no contiene la IP", !h1.includes("190"));

// ── Bots y UA
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const CHROME_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
const IPAD = "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const IG = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 Instagram 330.0.0.0.0";
check("bot Googlebot", isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"));
check("bot curl", isBot("curl/8.4.0"));
check("bot UA vacío", isBot("") && isBot(null));
check("bot facebookexternalhit", isBot("facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"));
check("bot Lighthouse", isBot(CHROME_WIN + " Chrome-Lighthouse"));
check("persona no es bot", !isBot(IPHONE) && !isBot(CHROME_WIN) && !isBot(ANDROID) && !isBot(IG));
check("ua iPhone", eq(parseUa(IPHONE), { device: "mobile", browser: "Safari", os: "iOS" }), parseUa(IPHONE));
check("ua Chrome Windows", eq(parseUa(CHROME_WIN), { device: "desktop", browser: "Chrome", os: "Windows" }), parseUa(CHROME_WIN));
check("ua Android", eq(parseUa(ANDROID), { device: "mobile", browser: "Chrome", os: "Android" }), parseUa(ANDROID));
check("ua iPad tablet", parseUa(IPAD).device === "tablet", parseUa(IPAD));
check("ua Instagram in-app", parseUa(IG).browser === "Instagram (app)", parseUa(IG));
check("ua Edge", parseUa(CHROME_WIN + " Edg/126.0.0.0").browser === "Edge");

// ── Fuentes
const src = (r: string | undefined, u?: Parameters<typeof classifySource>[1]) => classifySource(r, u);
check("directo", eq(src(undefined), { source: "Directo", medium: "none" }));
check("instagram l.", src("l.instagram.com").source === "Instagram");
check("instagram www", src("www.instagram.com").source === "Instagram");
check("facebook m.", src("m.facebook.com").source === "Facebook" && src("l.facebook.com").source === "Facebook");
check("fb.me", src("fb.me").source === "Facebook");
check("tiktok", src("www.tiktok.com").source === "TikTok" && src("vm.tiktok.com").source === "TikTok");
check("google cl", src("www.google.cl").source === "Google" && src("google.com").source === "Google");
check("bing", src("www.bing.com").source === "Bing");
check("whatsapp", src("web.whatsapp.com").source === "WhatsApp" && src("wa.me").source === "WhatsApp");
check("pinterest", src("cl.pinterest.com").source === "Pinterest");
check("youtube", src("m.youtube.com").source === "YouTube");
check("otros sitios", eq(src("blog.ejemplo.cl"), { source: "Otros sitios", medium: "referral" }));
check("no confunde dominios parecidos", src("notgoogle.example.com").source === "Otros sitios", src("notgoogle.example.com"));
check("utm gana al referrer", eq(src("www.google.cl", { source: "instagram", medium: "cpc", campaign: "navidad" }), { source: "Instagram", medium: "cpc", campaign: "navidad" }), src("www.google.cl", { source: "instagram", medium: "cpc", campaign: "navidad" }));
check("utm ig alias", src(undefined, { source: "ig" }).source === "Instagram");
check("utm desconocida se conserva", src(undefined, { source: "newsletter", medium: "email" }).source === "newsletter");
check("utm sin source usa referrer", src("l.instagram.com", { medium: "x" }).source === "Instagram");

// ── Fechas
const stamp = visitStamp(new Date("2026-11-01T15:30:45Z")); // verano en Chile: UTC-3
check("visitStamp Santiago", stamp.day === "20261101" && stamp.time === "123045", stamp);
check("visitDate ida y vuelta", visitDate(stamp.day, stamp.time).toISOString() === "2026-11-01T15:30:45.000Z", visitDate(stamp.day, stamp.time).toISOString());
check("rangeDays 7d", eq(rangeDays("7d", new Date("2026-11-01T15:00:00Z")), ["20261026", "20261027", "20261028", "20261029", "20261030", "20261031", "20261101"]));
check("rangeDays 30d tiene 30", rangeDays("30d").length === 30);

// ── Agregación
let n = 0;
const ev = (o: Partial<VisitEvent> & { visitorId: string; sessionId: string }): VisitEvent => ({
  day: "20261101",
  sk: `1000${String(10 + n++)}#x${n}`,
  path: "/",
  source: "Directo",
  medium: "none",
  ipHash: "h",
  ipMasked: "1.2.x.x",
  device: "desktop",
  ttl: 0,
  ...o,
});
const events: VisitEvent[] = [
  // Ana: sesión s1 desde Instagram (móvil), 3 páginas
  ev({ visitorId: "ana", sessionId: "s1", path: "/", source: "Instagram", medium: "social", device: "mobile", browser: "Instagram (app)", os: "iOS", country: "CL", region: "Santiago Metropolitan", city: "Santiago" }),
  ev({ visitorId: "ana", sessionId: "s1", path: "/joyas", source: "Directo", medium: "interno", device: "mobile", browser: "Instagram (app)", os: "iOS", country: "CL", region: "Santiago Metropolitan", city: "Santiago" }),
  ev({ visitorId: "ana", sessionId: "s1", path: "/joyas/aro", source: "Directo", medium: "interno", device: "mobile", browser: "Instagram (app)", os: "iOS", country: "CL", region: "Santiago Metropolitan", city: "Santiago" }),
  // Ana vuelve (otra sesión) directo, rebota
  ev({ visitorId: "ana", sessionId: "s2", path: "/", device: "mobile", country: "CL", region: "Santiago Metropolitan", city: "Santiago", browser: "Safari", os: "iOS" }),
  // Beto: Google, escritorio, Valparaíso, rebota
  ev({ visitorId: "beto", sessionId: "s3", path: "/", source: "Google", medium: "organic", country: "CL", region: "Valparaíso", city: "Viña del Mar", browser: "Chrome", os: "Windows" }),
  // Carla desde Argentina, día anterior
  ev({ visitorId: "carla", sessionId: "s4", day: "20261031", path: "/joyas", source: "Instagram", medium: "social", device: "tablet", country: "AR", city: "Mendoza", browser: "Safari", os: "iOS" }),
  ev({ visitorId: "carla", sessionId: "s4", day: "20261031", path: "/joyas/aro", medium: "interno", device: "tablet", country: "AR", city: "Mendoza", browser: "Safari", os: "iOS" }),
  // Bot que no debe contar
  ev({ visitorId: "bot", sessionId: "sb", device: "bot" }),
];
const a = aggregate(events, { days: ["20261030", "20261031", "20261101"] });
check("vistas", a.totals.views === 7, a.totals);
check("visitantes únicos", a.totals.visitors === 3, a.totals);
check("sesiones", a.totals.sessions === 4, a.totals);
check("rebote 2/4", a.totals.bounceRate === 0.5, a.totals.bounceRate);
check("móvil/tablet 3/4", a.totals.mobileShare === 0.75, a.totals.mobileShare);
check("páginas por sesión", Math.abs(a.totals.pagesPerSession - 7 / 4) < 1e-9);
check("serie diaria con ceros", eq(a.daily.map((d) => [d.day, d.views, d.visitors, d.sessions]), [["20261030", 0, 0, 0], ["20261031", 2, 1, 1], ["20261101", 5, 2, 3]]), a.daily);
const ig = a.sources.find((s) => s.label === "Instagram");
check("fuente Instagram: 2 sesiones, 5 vistas", ig?.sessions === 2 && ig?.views === 5 && ig?.visitors === 2, ig);
check("la navegación interna no crea fuente", !a.sources.some((s) => s.label === "Directo" && s.sessions > 1), a.sources);
check("fuente Directo 1 sesión", a.sources.find((s) => s.label === "Directo")?.sessions === 1, a.sources);
check("fuente Google", a.sources.find((s) => s.label === "Google")?.sessions === 1);
check("países: Chile primero", a.countries[0].label === "Chile" && a.countries[0].visitors === 2 && a.countries[1].label === "Argentina", a.countries);
check("regiones traducidas", a.regions.some((r) => r.label === "Región Metropolitana" && r.visitors === 1 && r.sub === "Chile"), a.regions);
check("ciudades", a.cities[0].label === "Santiago" && a.cities.some((c) => c.label === "Mendoza"), a.cities);
check("dispositivos", a.devices.find((d) => d.label === "Móvil")?.visitors === 1 && a.devices.find((d) => d.label === "Tablet")?.visitors === 1 && !a.devices.some((d) => d.label === "Bot"), a.devices);
check("navegadores", a.browsers.some((b) => b.label === "Instagram (app)"), a.browsers);
check("páginas top", a.pages[0].label === "/" && a.pages[0].views === 3, a.pages);
check("últimas visitas ordenadas (más nueva primero)", a.recent[0].day + a.recent[0].sk >= a.recent[1].day + a.recent[1].sk && a.recent.length === 7);
// Misma marca de tiempo: la fuente sigue siendo la de la vista con señal de entrada.
const tie = aggregate([
  ev({ visitorId: "z", sessionId: "t1", sk: "100000#a", source: "Directo", medium: "interno" }),
  ev({ visitorId: "z", sessionId: "t1", sk: "100000#b", source: "TikTok", medium: "social" }),
]);
check("fuente de sesión con empate de segundo", tie.sources.length === 1 && tie.sources[0].label === "TikTok", tie.sources);
check("aggregate vacío", aggregate([]).totals.sessions === 0 && aggregate([]).totals.bounceRate === 0);

const hs = hourlySeries([events[0], events[4]], visitDate("20261101", "103000"));
check("serie por hora: 24 cubos y vistas contadas", hs.length === 24 && hs.reduce((s, p) => s + p.views, 0) === 2, hs.length);

console.log(`\n${checks - failures}/${checks} comprobaciones correctas`);
process.exit(failures ? 1 : 0);
