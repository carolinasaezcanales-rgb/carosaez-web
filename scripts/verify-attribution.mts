/**
 * Verificación del motor de atribución y comisiones de Vendedoras.
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/verify-attribution.mts          # casos puros (dobles en memoria)
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/verify-attribution.mts --e2e    # + punta a punta contra las tablas REALES
 * La prueba --e2e necesita el servidor dev en http://localhost:3000. Crea una vendedora de prueba (notes "TEST",
 * slug test-<aleatorio>) y un pedido de prueba (sin reservar stock, sin tocar productos); al final intenta borrarlos.
 */
import { randomBytes } from "node:crypto";
import {
  createAttributionEngine,
  decodeGeoHeader,
  normalizeRegion,
  parseRefCookie,
  safeProductSlug,
  type AttributionDeps,
} from "@/server/sellers/attribution";
import { commissionBase, commissionAmount, commissionId, hashIp } from "@/server/sellers/rules";
import type { Commission, CommissionStatus, Order, OrderStatus, Seller, SellerEvent, SellerProgramSettings } from "@/server/types";

let failures = 0;
let checks = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  checks++;
  if (ok) console.log(`  ok   ${name}`);
  else {
    failures++;
    console.log(`  FAIL ${name}`, detail ?? "");
  }
}
const section = (name: string) => console.log(`\n# ${name}`);

/* ——— Dobles en memoria ——— */

const DAY = 86_400_000;
const T0 = Date.parse("2026-11-01T12:00:00.000Z");

const TRANSITIONS: Record<CommissionStatus, CommissionStatus[]> = { pending: ["available", "void"], available: ["void", "paid"], paid: [], void: [] };

function world(opts: { settings?: Partial<SellerProgramSettings> } = {}) {
  const clock = { now: T0 };
  const sellers = new Map<string, Seller>();
  const events: SellerEvent[] = [];
  const commissions = new Map<string, Commission>();
  const auditLog: { action: string; id: string; meta?: unknown }[] = [];
  const mails: { kind: string; to: string; data: Record<string, unknown> }[] = [];
  const settings: SellerProgramSettings = { enabled: true, rate: 0.05, minWithdrawal: 5000, cookieDays: 30, inviteToken: "x", ...opts.settings };
  let counter = 0;
  const wallets = new Map<string, { available: number; requested: number }>();

  const deps: AttributionDeps = {
    now: () => clock.now,
    salt: "test-salt",
    newVisitorId: () => `vid-${String(++counter).padStart(8, "0")}`,
    getSellerBySlug: async (slug) => sellers.get(slug) ?? null,
    getProgramSettings: async () => settings,
    recordSellerEvent: async (e) => {
      const sk = `${new Date(clock.now).toISOString()}#${String(++counter).padStart(6, "0")}`;
      const ev: SellerEvent = { ...e, kind: "click", sk, ttl: 0 };
      events.push(ev);
      return ev;
    },
    listSellerEvents: async (slug, o) =>
      events.filter((e) => e.slug === slug && (!o.since || e.sk >= o.since)).sort((a, b) => b.sk.localeCompare(a.sk)).slice(0, o.limit ?? 100),
    eventsByIp: async (ipHash, o) =>
      events.filter((e) => e.ipHash === ipHash && (!o.since || e.sk >= o.since)).sort((a, b) => b.sk.localeCompare(a.sk)).slice(0, o.limit ?? 50),
    getCommission: async (id) => commissions.get(id) ?? null,
    createCommission: async (c) => {
      const existing = commissions.get(c.id);
      if (existing) return { commission: existing, created: false };
      commissions.set(c.id, c);
      return { commission: c, created: true };
    },
    setCommissionStatusForOrder: async (orderNumber, status, patch = {}) => {
      const cur = commissions.get(commissionId(orderNumber));
      if (!cur) return null;
      if (cur.status === status) return cur;
      if (!TRANSITIONS[cur.status].includes(status)) return cur;
      const next: Commission = { ...cur, status, ...(status === "available" ? { availableAt: new Date(clock.now).toISOString() } : {}), ...(status === "void" ? { voidReason: patch.voidReason } : {}) };
      commissions.set(cur.id, next);
      return next;
    },
    walletFor: async (slug) => wallets.get(slug) ?? { available: 0, requested: 0 },
    audit: async (_actor, action, _entity, id, meta) => void auditLog.push({ action, id, meta }),
    sendMail: async (kind, to, data) => void mails.push({ kind, to, data: data as Record<string, unknown> }),
  };
  const addSeller = (slug: string, over: Partial<Seller> = {}) => {
    const s: Seller = { email: `${slug}@correo.cl`, slug, name: `Vendedora ${slug}`, phone: "+56911111111", city: "Santiago", region: "Región Metropolitana", status: "active", bankAccounts: [], createdAt: "2026-01-01T00:00:00.000Z", ...over };
    sellers.set(slug, s);
    return s;
  };
  return { clock, sellers, events, commissions, auditLog, mails, settings, deps, engine: createAttributionEngine(deps), addSeller, wallets };
}

const line = (unitPrice: number, quantity = 1) => ({ slug: "collar", name: "Collar", unitPrice, quantity, lineTotal: unitPrice * quantity });
function order(over: Partial<Order> & { orderNumber: string }): Order {
  return {
    status: "paid",
    createdAt: "2026-11-01T12:00:00.000Z",
    updatedAt: "2026-11-01T12:00:00.000Z",
    customer: { email: "clienta@correo.cl", firstName: "Clienta", lastName: "Prueba", phone: "+56922222222" },
    address: { region: "Región Metropolitana", comuna: "Providencia", address: "Calle 1" },
    lines: [line(19990, 2)],
    subtotal: 39980,
    shippingPrice: 3990,
    total: 43970,
    shipment: { carrier: "chilexpress", serviceCode: "x", serviceName: "x", price: 3990 },
    payment: { provider: "webpay" },
    stockReserved: false,
    newsletterOptIn: false,
    timeline: [],
    ...over,
  } as Order;
}

const UA_PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const UA_OTHER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36";
const IP_A = "190.45.12.34";
const IP_B = "181.10.20.30";

async function pure() {
  /* — utilidades — */
  section("Utilidades");
  check("parseRefCookie válido", JSON.stringify(parseRefCookie("maria-4f2.abcDEF12_-x")) === JSON.stringify({ slug: "maria-4f2", visitorId: "abcDEF12_-x" }));
  check("parseRefCookie rechaza basura", parseRefCookie("../etc") === null && parseRefCookie("") === null && parseRefCookie("A B.x") === null);
  check("safeProductSlug", safeProductSlug("collar-corazon-de-miel") === "collar-corazon-de-miel" && safeProductSlug("../x") === undefined && safeProductSlug("a b") === undefined && safeProductSlug("A") === undefined);
  check("decodifica URL-encoding", decodeGeoHeader("Valpara%C3%ADso") === "Valparaíso" && decodeGeoHeader("San%20Antonio") === "San Antonio");
  check("Santiago Metropolitan → Región Metropolitana", normalizeRegion("Santiago%20Metropolitan") === "Región Metropolitana" && normalizeRegion("Biob%C3%ADo") === "Biobío");

  /* — clic — */
  section("recordClick");
  {
    const w = world();
    w.addSeller("ana-1a2");
    const headers = new Headers({ "cloudfront-viewer-country": "CL", "cloudfront-viewer-country-region-name": "Santiago%20Metropolitan", "cloudfront-viewer-city": "Santiago" });
    const r = await w.engine.recordClick({ slug: "ana-1a2", ip: IP_A, ua: UA_PHONE, headers, productSlug: "collar-corazon-de-miel", referer: "https://l.instagram.com/?u=secreto#x" });
    check("devuelve cookie <slug>.<visitorId>", r.cookieValue === `ana-1a2.${r.visitorId}`, r);
    check("redirige al producto", r.redirectTo === "/joyas/collar-corazon-de-miel");
    const ev = w.events[0];
    check("guarda un evento", w.events.length === 1 && ev.slug === "ana-1a2");
    check("geo normalizada y decodificada", ev?.country === "CL" && ev?.region === "Región Metropolitana" && ev?.city === "Santiago", ev);
    check("IP enmascarada y hash (no la IP)", ev?.ipMasked === "190.45.x.x" && ev?.ipHash === hashIp(IP_A, "test-salt") && !JSON.stringify(ev).includes(IP_A));
    check("dispositivo móvil, referer sin consulta", ev?.device === "mobile" && ev?.referer === "https://l.instagram.com/", ev);
    const again = await w.engine.recordClick({ slug: "ana-1a2", ip: IP_A, ua: UA_PHONE, visitorId: r.visitorId, productSlug: "../../x" });
    check("reutiliza cs_vid existente y descarta producto inseguro", again.visitorId === r.visitorId && again.redirectTo === "/" && w.events[1].productSlug === undefined);
    const bot = await w.engine.recordClick({ slug: "ana-1a2", ip: IP_A, ua: "WhatsApp/2.23 A", productSlug: "x" });
    check("los bots no se cuentan ni reciben cookie", bot.cookieValue === null && w.events.length === 2);
    check("UA vacío = bot", (await w.engine.recordClick({ slug: "ana-1a2", ip: IP_A, ua: "" })).cookieValue === null);

    const ghost = await w.engine.recordClick({ slug: "no-existe", ip: IP_A, ua: UA_PHONE, productSlug: "collar-corazon-de-miel" });
    check("vendedora inexistente: sin cookie, mismo destino", ghost.cookieValue === null && ghost.redirectTo === "/joyas/collar-corazon-de-miel");
    w.addSeller("susp-9z9", { status: "suspended" });
    w.addSeller("pend-8y8", { status: "pending" });
    check("suspendida / pendiente: sin cookie", (await w.engine.recordClick({ slug: "susp-9z9", ip: IP_A, ua: UA_PHONE })).cookieValue === null && (await w.engine.recordClick({ slug: "pend-8y8", ip: IP_A, ua: UA_PHONE })).cookieValue === null);
    w.settings.enabled = false;
    check("programa deshabilitado: sin cookie", (await w.engine.recordClick({ slug: "ana-1a2", ip: IP_A, ua: UA_PHONE })).cookieValue === null);
    check("slug malformado: sin cookie", (await w.engine.recordClick({ slug: "A/../b", ip: IP_A, ua: UA_PHONE })).cookieValue === null);
  }

  /* — resolución — */
  section("resolveAttribution: cookie vs IP");
  {
    const w = world();
    w.addSeller("ana-1a2");
    w.addSeller("bea-3c4");
    const click = await w.engine.recordClick({ slug: "ana-1a2", ip: IP_A, ua: UA_PHONE });
    const byCookie = await w.engine.resolveAttribution({ cookieValue: click.cookieValue, ip: IP_B, ua: UA_OTHER });
    check("con cookie → matchedBy cookie (aunque cambie la IP)", byCookie?.matchedBy === "cookie" && byCookie.sellerSlug === "ana-1a2" && byCookie.visitorId === click.visitorId, byCookie);
    check("incluye datos del clic", byCookie?.clickAt === new Date(T0).toISOString() && byCookie?.ipMasked === "190.45.x.x", byCookie);
    check("guarda buyerIpHash de la compradora", byCookie?.buyerIpHash === hashIp(IP_B, "test-salt"));

    const byIp = await w.engine.resolveAttribution({ cookieValue: null, ip: IP_A, ua: UA_PHONE });
    check("sin cookie: respaldo por IP+UA → matchedBy ip", byIp?.matchedBy === "ip" && byIp.sellerSlug === "ana-1a2" && byIp.visitorId === click.visitorId, byIp);
    check("misma IP, distinto navegador → sin atribución", (await w.engine.resolveAttribution({ ip: IP_A, ua: UA_OTHER })) === null);
    check("otra IP, sin cookie → sin atribución", (await w.engine.resolveAttribution({ ip: IP_B, ua: UA_PHONE })) === null);
    check("cookie basura se ignora", (await w.engine.resolveAttribution({ cookieValue: "xx yy", ip: IP_B, ua: UA_PHONE })) === null);

    w.clock.now = T0 + 6.9 * DAY;
    check("a los 6,9 días el respaldo por IP aún vale", (await w.engine.resolveAttribution({ ip: IP_A, ua: UA_PHONE }))?.matchedBy === "ip");
    w.clock.now = T0 + 7.1 * DAY;
    check("a los 7,1 días el respaldo por IP ya no vale", (await w.engine.resolveAttribution({ ip: IP_A, ua: UA_PHONE })) === null);
    check("pero la cookie sigue valiendo (la vigencia la impone el navegador)", (await w.engine.resolveAttribution({ cookieValue: click.cookieValue, ip: IP_B, ua: UA_OTHER }))?.sellerSlug === "ana-1a2");

    w.sellers.get("ana-1a2")!.status = "suspended";
    check("vendedora suspendida: cookie sin efecto", (await w.engine.resolveAttribution({ cookieValue: click.cookieValue, ip: IP_B, ua: UA_OTHER })) === null);
    w.sellers.get("ana-1a2")!.status = "active";
    w.settings.enabled = false;
    check("programa deshabilitado: sin atribución", (await w.engine.resolveAttribution({ cookieValue: click.cookieValue, ip: IP_B, ua: UA_OTHER })) === null);
  }
  {
    const w = world();
    w.addSeller("ana-1a2");
    w.addSeller("bea-3c4");
    const a = await w.engine.recordClick({ slug: "ana-1a2", ip: IP_A, ua: UA_PHONE });
    w.clock.now += 2 * DAY;
    await w.engine.recordClick({ slug: "bea-3c4", ip: IP_A, ua: UA_PHONE }); // cookie bloqueada: no reemplaza cs_ref
    const r = await w.engine.resolveAttribution({ cookieValue: a.cookieValue, ip: IP_A, ua: UA_PHONE });
    check("última atribución gana (clic más reciente por IP supera a la cookie vieja)", r?.sellerSlug === "bea-3c4" && r.matchedBy === "ip", r);
    const same = await w.engine.resolveAttribution({ cookieValue: a.cookieValue, ip: IP_B, ua: UA_PHONE });
    check("si la IP no coincide, gana la cookie", same?.sellerSlug === "ana-1a2" && same.matchedBy === "cookie");
  }

  /* — comisión — */
  section("Base y monto");
  {
    const o = order({ orderNumber: "CS-AAAAAA", discount: { code: "X", percent: 10, amount: 3998 } });
    check("base = líneas − descuento, sin envío", commissionBase(o) === 35982, commissionBase(o));
    check("monto = floor(base * 5 %)", commissionAmount(35982, 0.05) === 1799);
    check("39.990 * 5 % = 1.999 (no 2.000)", commissionAmount(39990, 0.05) === 1999);
  }

  section("onOrderPaid");
  {
    const w = world();
    w.addSeller("ana-1a2");
    const click = await w.engine.recordClick({ slug: "ana-1a2", ip: IP_A, ua: UA_PHONE });
    const attribution = (await w.engine.resolveAttribution({ cookieValue: click.cookieValue, ip: IP_B, ua: UA_OTHER }))!;
    const o = order({ orderNumber: "CS-BBBBBB", attribution, discount: { code: "X", percent: 10, amount: 3998 } });
    const c = await w.engine.onOrderPaid(o);
    check("crea comisión COM-<pedido> pending", c?.id === "COM-CS-BBBBBB" && c.status === "pending" && !c.flag, c);
    check("base sin envío y tras descuento; monto 5 %", c?.base === 35982 && c?.amount === 1799 && c?.rate === 0.05, c);
    check("la comisión no guarda buyerIpHash", c !== null && !("buyerIpHash" in c.attribution));
    check("correo «¡Tuviste una venta!» a la vendedora", w.mails.length === 1 && w.mails[0].kind === "seller_sale" && w.mails[0].to === "ana-1a2@correo.cl" && w.mails[0].data.amount === 1799, w.mails);
    check("el correo no incluye datos de la clienta", !JSON.stringify(w.mails[0]).includes("clienta@correo.cl"));

    const again = await w.engine.onOrderPaid(o);
    check("idempotente: segunda llamada no duplica comisión ni correo", w.commissions.size === 1 && w.mails.length === 1 && again?.id === c?.id);
    const concurrent = await Promise.all([w.engine.onOrderPaid(o), w.engine.onOrderPaid(o)]);
    check("idempotente en llamadas simultáneas", w.commissions.size === 1 && w.mails.length === 1 && concurrent.every((x) => x?.id === c?.id));
    check("pedido sin atribución → nada", (await w.engine.onOrderPaid(order({ orderNumber: "CS-CCCCCC" }))) === null && w.commissions.size === 1);
    check("vendedora inexistente → nada, con aviso en auditoría", (await w.engine.onOrderPaid(order({ orderNumber: "CS-DDDDDD", attribution: { sellerSlug: "fantasma", matchedBy: "cookie" } }))) === null && w.auditLog.some((a) => a.action === "seller.attribution.orphan"));
  }

  section("Autoventa");
  {
    const w = world();
    w.addSeller("ana-1a2");
    const click = await w.engine.recordClick({ slug: "ana-1a2", ip: IP_A, ua: UA_PHONE });
    const att = (await w.engine.resolveAttribution({ cookieValue: click.cookieValue, ip: IP_B, ua: UA_OTHER }))!;

    const byEmail = await w.engine.onOrderPaid(order({ orderNumber: "CS-EEEEEE", attribution: att, customer: { email: " ANA-1a2@Correo.cl ", firstName: "Ana", lastName: "X", phone: "1" } }));
    check("mismo correo → void + flag autoventa + monto 0", byEmail?.status === "void" && byEmail.flag === "autoventa" && byEmail.amount === 0 && !!byEmail.voidReason, byEmail);
    check("la autoventa no envía correo de venta", w.mails.length === 0);

    // La vendedora hace clic en su propio enlace desde su casa (IP_B, otro visitante) y luego su familia compra desde esa IP.
    w.clock.now += DAY;
    await w.engine.recordClick({ slug: "ana-1a2", ip: IP_B, ua: UA_OTHER, visitorId: "ana-propia-1" });
    const attSame = (await w.engine.resolveAttribution({ cookieValue: click.cookieValue, ip: IP_B, ua: UA_OTHER }))!;
    const byIp = await w.engine.onOrderPaid(order({ orderNumber: "CS-FFFFFF", attribution: attSame }));
    check("misma IP que un clic propio reciente (otro visitante) → autoventa", byIp?.status === "void" && byIp.flag === "autoventa", byIp);

    // Compradora normal: solo existe su propio clic (mismo visitante) desde su IP.
    const w2 = world();
    w2.addSeller("ana-1a2");
    const c2 = await w2.engine.recordClick({ slug: "ana-1a2", ip: IP_B, ua: UA_OTHER });
    const att2 = (await w2.engine.resolveAttribution({ cookieValue: c2.cookieValue, ip: IP_B, ua: UA_OTHER }))!;
    const normal = await w2.engine.onOrderPaid(order({ orderNumber: "CS-GGGGGG", attribution: att2 }));
    check("su propio clic de compradora NO cuenta como autoventa", normal?.status === "pending" && !normal.flag, normal);

    // Clic propio de hace más de 30 días no cuenta.
    const w3 = world();
    w3.addSeller("ana-1a2");
    await w3.engine.recordClick({ slug: "ana-1a2", ip: IP_B, ua: UA_OTHER, visitorId: "ana-propia-2" });
    w3.clock.now += 31 * DAY;
    const c3 = await w3.engine.recordClick({ slug: "ana-1a2", ip: IP_A, ua: UA_PHONE });
    const att3 = (await w3.engine.resolveAttribution({ cookieValue: c3.cookieValue, ip: IP_B, ua: UA_OTHER }))!;
    const old = await w3.engine.onOrderPaid(order({ orderNumber: "CS-HHHHHH", attribution: att3 }));
    check("clic propio de hace 31 días → no es autoventa", old?.status === "pending", old);
  }

  section("onOrderStatus");
  {
    const w = world();
    w.addSeller("ana-1a2");
    const click = await w.engine.recordClick({ slug: "ana-1a2", ip: IP_A, ua: UA_PHONE });
    const attribution = (await w.engine.resolveAttribution({ cookieValue: click.cookieValue, ip: IP_B, ua: UA_OTHER }))!;
    const make = (n: string, status: OrderStatus = "paid") => order({ orderNumber: n, attribution, status });

    // entregado
    await w.engine.onOrderPaid(make("CS-DEL001"));
    w.mails.length = 0;
    w.wallets.set("ana-1a2", { available: 1999, requested: 0 });
    for (const s of ["preparing", "shipped"] as OrderStatus[]) await w.engine.onOrderStatus(make("CS-DEL001", s), s);
    check("preparing/shipped no cambian la comisión", w.commissions.get("COM-CS-DEL001")?.status === "pending" && w.mails.length === 0);
    const delivered = await w.engine.onOrderStatus(make("CS-DEL001", "delivered"), "delivered");
    check("delivered → available con availableAt", delivered?.status === "available" && !!delivered.availableAt, delivered);
    check("correo «Tu comisión ya está disponible»", w.mails.length === 1 && w.mails[0].kind === "seller_commission_available" && w.mails[0].data.amount === 1999 && w.mails[0].data.available === 1999, w.mails);
    await w.engine.onOrderStatus(make("CS-DEL001", "delivered"), "delivered");
    check("delivered repetido: idempotente, sin segundo correo", w.mails.length === 1 && w.commissions.get("COM-CS-DEL001")?.status === "available");

    // cancelado antes de entregar
    await w.engine.onOrderPaid(make("CS-CAN001"));
    const cancelled = await w.engine.onOrderStatus(make("CS-CAN001", "cancelled"), "cancelled");
    check("cancelled → void con motivo", cancelled?.status === "void" && !!cancelled.voidReason, cancelled);
    await w.engine.onOrderPaid(make("CS-REF001"));
    check("refunded → void", (await w.engine.onOrderStatus(make("CS-REF001", "refunded"), "refunded"))?.status === "void");
    await w.engine.onOrderPaid(make("CS-FAI001"));
    check("payment_failed → void", (await w.engine.onOrderStatus(make("CS-FAI001", "payment_failed"), "payment_failed"))?.status === "void");

    // reembolso después de entregar (available → void) con retiro solicitado
    w.wallets.set("ana-1a2", { available: 0, requested: 1999 });
    const refundedAfter = await w.engine.onOrderStatus(make("CS-DEL001", "refunded"), "refunded");
    check("refunded tras entregar: available → void", refundedAfter?.status === "void");
    check("avisa si queda un retiro solicitado sin respaldo", w.auditLog.some((a) => a.action === "seller.withdrawal.over_committed"));

    // ya retirada
    await w.engine.onOrderPaid(make("CS-PAID01"));
    await w.engine.onOrderStatus(make("CS-PAID01", "delivered"), "delivered");
    w.commissions.set("COM-CS-PAID01", { ...w.commissions.get("COM-CS-PAID01")!, status: "paid", withdrawalId: "WD-1" });
    const kept = await w.engine.onOrderStatus(make("CS-PAID01", "refunded"), "refunded");
    check("comisión ya paid: se deja intacta y se avisa en auditoría", kept?.status === "paid" && w.auditLog.some((a) => a.action === "seller.commission.void_after_payout" && a.id === "COM-CS-PAID01"), kept);

    // autoventa nunca se libera
    const self = await w.engine.onOrderPaid(order({ orderNumber: "CS-SELF01", attribution, customer: { email: "ana-1a2@correo.cl", firstName: "A", lastName: "B", phone: "1" } }));
    const selfDelivered = await w.engine.onOrderStatus(order({ orderNumber: "CS-SELF01", attribution, status: "delivered" }), "delivered");
    check("autoventa no pasa a available al entregar", self?.status === "void" && selfDelivered?.status === "void");

    // recuperación: entregado sin comisión previa (el gancho de pago falló)
    const late = await w.engine.onOrderStatus(make("CS-LATE01", "delivered"), "delivered");
    check("entregado sin comisión previa: se crea y queda available", late?.status === "available" && late.amount === 1999, late);
    check("pedido sin atribución: onOrderStatus no hace nada", (await w.engine.onOrderStatus(order({ orderNumber: "CS-NOATT1" }), "delivered")) === null);
  }

  section("Comisión de ejemplo del contrato");
  {
    // 2 collares de $19.990 + envío $3.990 → base $39.980 → $1.999
    check("2 × $19.990 + envío → $1.999", commissionAmount(commissionBase(order({ orderNumber: "CS-X" })), 0.05) === 1999);
  }
}

/* ——— Punta a punta (tablas reales + servidor dev) ——— */

async function e2e() {
  section("Punta a punta contra las tablas reales");
  const { DeleteCommand, PutCommand, QueryCommand } = await import("@aws-sdk/lib-dynamodb");
  const { ddb, table } = await import("@/server/aws");
  const sellersRepo = await import("@/server/repos/sellers");
  const ledger = await import("@/server/repos/seller-ledger");
  const ordersRepo = await import("@/server/repos/orders");
  const attribution = await import("@/server/sellers/attribution");

  const rand = randomBytes(3).toString("hex");
  const slug = `test-${rand}`;
  const email = `test-${rand}@example.invalid`;
  const buyerEmail = `comprador-${rand}@example.invalid`;
  const orderNumber = `CS-T${rand.toUpperCase()}`.slice(0, 9); // CS-T + 5 hex
  const created: string[] = [];
  let sellerCreated = false;
  let orderCreated = false;

  try {
    const seller = await sellersRepo.createSeller({ email, name: "Vendedora de Prueba", phone: "+56900000000", city: "Santiago", region: "Región Metropolitana", status: "active", slug, notes: "TEST" }, "verify-attribution");
    sellerCreated = true;
    check("vendedora de prueba creada (TEST)", seller.slug === slug && seller.notes === "TEST");

    // 1) clic real contra el servidor dev
    const ip = "190.45.12.34";
    const res = await fetch(`http://localhost:3000/r/${slug}?p=collar-corazon-de-miel&utm_source=ignorado`, {
      redirect: "manual",
      headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1", "x-forwarded-for": `${ip}, 10.0.0.1`, "cloudfront-viewer-city": "Santiago", "cloudfront-viewer-country": "CL", "cloudfront-viewer-country-region-name": "Santiago%20Metropolitan", referer: "https://l.instagram.com/" },
    });
    check("GET /r/<slug> → 302", res.status === 302, res.status);
    check("Location /joyas/collar-corazon-de-miel", res.headers.get("location") === "/joyas/collar-corazon-de-miel", res.headers.get("location"));
    check("Cache-Control no-store", res.headers.get("cache-control") === "no-store");
    const cookies = res.headers.getSetCookie();
    const ref = cookies.find((c) => c.startsWith("cs_ref="));
    const vid = cookies.find((c) => c.startsWith("cs_vid="));
    check("cookie cs_ref httpOnly, Lax, 30 días", !!ref && /HttpOnly/i.test(ref) && /SameSite=lax/i.test(ref) && /Max-Age=2592000/i.test(ref), ref);
    check("cookie cs_vid fijada", !!vid && /Max-Age=31536000/i.test(vid), vid);
    const cookieValue = decodeURIComponent(ref?.split(";")[0].split("=").slice(1).join("=") ?? "");
    check("cs_ref = <slug>.<visitorId>", cookieValue.startsWith(`${slug}.`), cookieValue);

    const events = await ledger.listSellerEvents(slug, { limit: 10 });
    const ev = events[0];
    check("evento guardado en carosaez-seller-events", events.length === 1 && !!ev, events.length);
    check("evento con geo, IP enmascarada y producto", ev?.city === "Santiago" && ev?.country === "CL" && ev?.region === "Región Metropolitana" && ev?.ipMasked === "190.45.x.x" && ev?.productSlug === "collar-corazon-de-miel" && ev?.device === "mobile" && ev?.referer === "https://l.instagram.com/", ev);
    check("el evento no contiene la IP completa", !JSON.stringify(ev).includes(ip));
    check("evento con ttl ≈ 400 días", ev?.ttl > Date.now() / 1000 + 399 * 86_400);

    // enlace inexistente: mismo destino, sin cookie
    const ghost = await fetch(`http://localhost:3000/r/no-existe-${rand}?p=collar-corazon-de-miel`, { redirect: "manual", headers: { "user-agent": "Mozilla/5.0 (iPhone) Mobile" } });
    check("enlace inexistente: 302 sin cookie, mismo destino", ghost.status === 302 && ghost.headers.getSetCookie().length === 0 && ghost.headers.get("location") === "/joyas/collar-corazon-de-miel");
    const evil = await fetch(`http://localhost:3000/r/${slug}?p=//evil.com`, { redirect: "manual", headers: { "user-agent": "Mozilla/5.0 (iPhone) Mobile", "x-forwarded-for": "190.45.99.1" } });
    check("parámetro p inseguro → portada", evil.headers.get("location") === "/");

    // 2) atribución real
    const byCookie = await attribution.resolveAttribution({ cookieValue, ip: "181.1.1.1", ua: "otro" });
    check("resolveAttribution por cookie", byCookie?.sellerSlug === slug && byCookie.matchedBy === "cookie" && byCookie.city === "Santiago", byCookie);
    const byIp = await attribution.resolveAttribution({ ip, ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1" });
    check("resolveAttribution por IP+UA (sin cookie)", byIp?.sellerSlug === slug && byIp.matchedBy === "ip", byIp);

    // 3) pedido simulado (sin pasarela, sin reservar stock, sin tocar productos)
    const now = new Date().toISOString();
    const lines = [{ slug: "producto-de-prueba", name: "Producto de prueba", unitPrice: 19990, quantity: 2, lineTotal: 39980 }];
    const order: Order = {
      orderNumber,
      status: "pending_payment",
      createdAt: now,
      updatedAt: now,
      customer: { email: buyerEmail, firstName: "Compradora", lastName: "Prueba", phone: "+56900000001" },
      address: { region: "Región Metropolitana", comuna: "Providencia", address: "Calle de Prueba 1" },
      lines,
      subtotal: 39980,
      shippingPrice: 3990,
      total: 43970,
      shipment: { carrier: "propio", serviceCode: "test", serviceName: "Prueba", price: 3990 },
      payment: { provider: "transferencia" },
      stockReserved: false,
      newsletterOptIn: false,
      timeline: [{ at: now, status: "pending_payment", note: "Pedido de prueba (verify-attribution)", by: "system" }],
      internalNotes: "TEST verify-attribution",
      attribution: byCookie ?? undefined,
    };
    await ddb().send(new PutCommand({ TableName: table("orders"), Item: { ...order, customerEmail: buyerEmail } }));
    orderCreated = true;
    const w0 = await ledger.walletFor(slug);
    check("billetera inicial en cero", w0.pending === 0 && w0.available === 0 && w0.lifetime === 0, w0);

    await ordersRepo.markPaidDetailed(orderNumber, { provider: "transferencia", transactionDate: now, authorizationCode: "TEST" });
    const c1 = await ledger.getCommissionByOrder(orderNumber);
    created.push(`COM-${orderNumber}`);
    check("pedido pagado → comisión pending", c1?.status === "pending" && c1.base === 39980 && c1.amount === 1999 && c1.sellerSlug === slug, c1);
    const w1 = await ledger.walletFor(slug);
    check("billetera: $1.999 por abonar", w1.pending === 1999 && w1.available === 0 && w1.lifetime === 1999, w1);

    await ordersRepo.markPaidDetailed(orderNumber, { provider: "transferencia" }); // reintento
    check("reintento de markPaid: idempotente", (await ledger.listCommissions({ sellerSlug: slug })).length === 1 && (await ledger.walletFor(slug)).pending === 1999);

    await ordersRepo.setOrderStatus(orderNumber, "shipped", "TEST", "verify-attribution");
    check("shipped: sigue pending", (await ledger.walletFor(slug)).pending === 1999);
    await ordersRepo.setOrderStatus(orderNumber, "delivered", "TEST", "verify-attribution");
    const c2 = await ledger.getCommissionByOrder(orderNumber);
    const w2 = await ledger.walletFor(slug);
    check("delivered → comisión available", c2?.status === "available" && !!c2.availableAt, c2);
    check("billetera: $1.999 disponibles, hasReleased", w2.pending === 0 && w2.available === 1999 && w2.hasReleased, w2);

    await ordersRepo.setOrderStatus(orderNumber, "refunded", "TEST", "verify-attribution");
    const c3 = await ledger.getCommissionByOrder(orderNumber);
    const w3 = await ledger.walletFor(slug);
    check("refunded → comisión void y billetera en cero", c3?.status === "void" && w3.available === 0 && w3.lifetime === 0, { c3, w3 });
  } finally {
    section("Limpieza");
    const del = async (name: string, table_: Parameters<typeof table>[0], key: Record<string, unknown>) => {
      try {
        await ddb().send(new DeleteCommand({ TableName: table(table_), Key: key }));
        console.log(`  borrado ${name}`);
      } catch (error) {
        console.log(`  NO se pudo borrar ${name} (${(error as Error).name}): queda marcado TEST`);
      }
    };
    if (orderCreated) {
      await del(`pedido ${orderNumber}`, "orders", { orderNumber });
      await del(`cliente ${buyerEmail}`, "customers", { email: buyerEmail });
    }
    for (const id of created) await del(`comisión ${id}`, "seller-commissions", { id });
    try {
      const evs = await ddb().send(new QueryCommand({ TableName: table("seller-events"), KeyConditionExpression: "#s = :s", ExpressionAttributeNames: { "#s": "slug" }, ExpressionAttributeValues: { ":s": slug } }));
      for (const e of evs.Items ?? []) await del(`evento ${e.sk}`, "seller-events", { slug, sk: e.sk });
    } catch (error) {
      console.log(`  no se pudieron listar eventos (${(error as Error).name})`);
    }
    if (sellerCreated) await del(`vendedora ${email}`, "sellers", { email });
  }
}

await pure();
if (process.argv.includes("--e2e")) await e2e();

console.log(`\n${checks - failures}/${checks} comprobaciones correctas${failures ? `, ${failures} FALLAN` : ""}.`);
process.exit(failures ? 1 : 0);
