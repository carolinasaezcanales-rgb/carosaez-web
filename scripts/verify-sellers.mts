/**
 * Verificación del programa de vendedoras.
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/verify-sellers.mts          # reglas puras
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/verify-sellers.mts --db     # + repos contra las tablas REALES
 * Las pruebas con base de datos usan datos marcados `__test__` y los limpian al final. Los correos no se envían.
 */
import { DeleteCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import {
  buildCommission,
  canWithdraw,
  commissionAmount,
  commissionBase,
  commissionStatusForOrder,
  deviceFromUa,
  hashIp,
  isSelfPurchase,
  isValidAccountNumber,
  maskIp,
  slugifyName,
  validateBankAccount,
  walletFrom,
} from "@/server/sellers/rules";
import type { Commission, Order, Withdrawal } from "@/server/types";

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

const line = (unitPrice: number, quantity = 1) => ({ slug: "x", name: "x", unitPrice, quantity, lineTotal: unitPrice * quantity });
const com = (amount: number, status: Commission["status"]) => ({ amount, status });
const wd = (amount: number, status: Withdrawal["status"]) => ({ amount, status });
const settings = { enabled: true, minWithdrawal: 5000 };

/* ——— Reglas puras ——— */

section("Comisión");
check("5 % de $39.990 = $1.999", commissionAmount(39990, 0.05) === 1999, commissionAmount(39990, 0.05));
check("piso, no redondeo (5 % de $10.019 = 500)", commissionAmount(10019, 0.05) === 500);
check("sin coma flotante (10 % de $30 = 3)", commissionAmount(30, 0.1) === 3);
check("base 0 o tasa 0 => 0", commissionAmount(0, 0.05) === 0 && commissionAmount(10000, 0) === 0);
check("tasa configurable (8 %)", commissionAmount(25000, 0.08) === 2000);

section("Base de comisión");
check("suma de líneas, sin envío", commissionBase({ lines: [line(24990, 2), line(39990)], subtotal: 89970, discount: undefined }) === 89970);
check(
  "descuento se resta de la base; el envío no cuenta",
  commissionBase({ lines: [line(24990, 2), line(39990)], subtotal: 89970, discount: { code: "X", percent: 10, amount: 8997 } }) === 80973,
);
check("nunca negativa", commissionBase({ lines: [line(1000)], subtotal: 1000, discount: { code: "X", amount: 5000 } }) === 0);
const order = {
  orderNumber: "CS-ABC123",
  lines: [line(39990)],
  subtotal: 39990,
  discount: undefined,
  shippingPrice: 3990,
  total: 43980,
} as unknown as Order;
check("el envío del pedido no entra en la base", commissionBase(order) === 39990);
const draft = buildCommission({
  order,
  sellerSlug: "maria-4f2",
  sellerEmail: "m@x.cl",
  rate: 0.05,
  attribution: { sellerSlug: "maria-4f2", matchedBy: "cookie" },
  now: "2026-11-01T00:00:00.000Z",
});
check("comisión nace pending con id COM-<pedido>", draft.status === "pending" && draft.id === "COM-CS-ABC123" && draft.amount === 1999 && draft.base === 39990, draft);
const selfDraft = buildCommission({ order, sellerSlug: "a", sellerEmail: "a@x.cl", rate: 0.05, attribution: { sellerSlug: "a", matchedBy: "cookie" }, selfPurchase: true, now: "2026-11-01T00:00:00.000Z" });
check("autoventa nace void con flag y monto 0", selfDraft.status === "void" && selfDraft.flag === "autoventa" && selfDraft.amount === 0);

section("Estados de pedido -> comisión");
check("paid/preparing/shipped => pending", (["paid", "preparing", "shipped"] as const).every((s) => commissionStatusForOrder(s) === "pending"));
check("delivered => available", commissionStatusForOrder("delivered") === "available");
check("cancelled/refunded => void", commissionStatusForOrder("cancelled") === "void" && commissionStatusForOrder("refunded") === "void");
check("sin pago => null", commissionStatusForOrder("pending_payment") === null && commissionStatusForOrder("payment_failed") === null);

section("Monedero");
let w = walletFrom([com(2000, "pending"), com(3000, "available"), com(1000, "paid"), com(500, "void")], []);
check("pendiente / disponible / ganado sin anuladas", w.pending === 2000 && w.available === 4000 && w.lifetime === 6000 && w.withdrawn === 0, w);
w = walletFrom([com(10000, "available")], [wd(4000, "requested")]);
check("el disponible descuenta los retiros solicitados", w.available === 6000 && w.requested === 4000, w);
w = walletFrom([com(10000, "available")], [wd(4000, "rejected")]);
check("un retiro rechazado devuelve el saldo", w.available === 10000 && w.requested === 0);
w = walletFrom([com(6000, "paid"), com(4000, "available")], [wd(6000, "paid")]);
check("retiro pagado: sale del disponible y suma a retirado", w.available === 4000 && w.withdrawn === 6000 && w.lifetime === 10000, w);
w = walletFrom([com(7000, "paid")], [wd(6000, "paid")]);
check("si el pago cubrió de más, no se pierde saldo", w.available === 1000, w);
w = walletFrom([], []);
check("monedero vacío", w.available === 0 && w.pending === 0 && !w.hasReleased);

section("Retiros");
const none = walletFrom([com(8000, "pending")], []);
const blocked = canWithdraw(none, 5000, settings);
check("bloqueado sin comisión disponible", !blocked.ok && blocked.code === "no_released_sale", blocked);
check("mensaje en español claro", !blocked.ok && /venta entregada/.test(blocked.message));
const funded = walletFrom([com(12000, "available")], [wd(3000, "requested")]);
check("monto válido", canWithdraw(funded, 9000, settings).ok);
const tooMuch = canWithdraw(funded, 9001, settings);
check("no puede superar el disponible (descuenta solicitados)", !tooMuch.ok && tooMuch.code === "above_available" && /\$9\.000/.test(tooMuch.message), tooMuch);
const low = canWithdraw(funded, 4999, settings);
check("respeta el mínimo", !low.ok && low.code === "below_minimum" && /\$5\.000/.test(low.message), low);
check("monto inválido (decimal / cero / negativo)", [1.5, 0, -10, Number.NaN].every((n) => { const r = canWithdraw(funded, n, settings); return !r.ok && r.code === "invalid_amount"; }));
const off = canWithdraw(funded, 6000, { enabled: false, minWithdrawal: 5000 });
check("programa en pausa", !off.ok && off.code === "disabled");
const paidOnly = walletFrom([com(9000, "paid")], [wd(2000, "paid")]);
check("con una comisión paid también se puede (si hay saldo)", paidOnly.hasReleased && paidOnly.available === 7000 && canWithdraw(paidOnly, 7000, settings).ok);

section("Autoventa");
check("mismo correo (sin importar mayúsculas)", isSelfPurchase({ buyerEmail: " Maria@Correo.cl ", sellerEmail: "maria@correo.cl" }));
check("misma IP que un clic propio", isSelfPurchase({ buyerEmail: "otra@x.cl", sellerEmail: "maria@correo.cl", buyerIpHash: "abc", sellerClickIpHashes: ["zzz", "abc"] }));
check("compradora distinta", !isSelfPurchase({ buyerEmail: "otra@x.cl", sellerEmail: "maria@correo.cl", buyerIpHash: "abc", sellerClickIpHashes: ["zzz"] }));
check("sin datos de IP no marca", !isSelfPurchase({ buyerEmail: "otra@x.cl", sellerEmail: "maria@correo.cl" }));

section("IP, dispositivo y nombres");
check("maskIp IPv4", maskIp("190.45.123.77") === "190.45.x.x");
check("maskIp IPv6", maskIp("2800:370:1234:5678::1") === "2800:370::x", maskIp("2800:370:1234:5678::1"));
check("maskIp IPv4 mapeada", maskIp("::ffff:200.1.2.3") === "200.1.x.x");
check("maskIp inválida", maskIp("") === "x.x.x.x" && maskIp("basura") === "x.x.x.x");
check("hashIp estable, con sal y sin la IP", hashIp("1.2.3.4", "s") === hashIp("1.2.3.4", "s") && hashIp("1.2.3.4", "s") !== hashIp("1.2.3.4", "t") && !hashIp("1.2.3.4", "s").includes("1.2.3.4") && hashIp("1.2.3.4", "s").length === 32);
check("device mobile", deviceFromUa("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148") === "mobile");
check("device android mobile", deviceFromUa("Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36") === "mobile");
check("device tablet", deviceFromUa("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15") === "tablet");
check("device desktop", deviceFromUa("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36") === "desktop");
check("device bot", deviceFromUa("Googlebot/2.1 (+http://www.google.com/bot.html)") === "bot" && deviceFromUa("") === "bot" && deviceFromUa("WhatsApp/2.23") === "bot");
check("slugifyName con tildes y ñ", slugifyName("María José Peñaloza") === "maria-jose-penaloza", slugifyName("María José Peñaloza"));
check("slugifyName limpia símbolos y vacío", slugifyName("  ¡¡Ana!!  ") === "ana" && slugifyName("???") === "vendedora");
check("slugifyName solo [a-z0-9-]", /^[a-z0-9-]+$/.test(slugifyName("Ñandú & Hijos S.A. 2026")));

section("Cuentas bancarias");
const okAccount = { bank: "Banco Estado", accountType: "vista" as const, accountNumber: "12345678901", holderName: "María González", holderRut: "12.345.678-5", email: "m@x.cl" };
check("cuenta válida", validateBankAccount(okAccount) === null, validateBankAccount(okAccount));
check("RUT con dígito verificador malo", /RUT/.test(validateBankAccount({ ...okAccount, holderRut: "12.345.678-9" }) ?? ""));
check("número con letras", validateBankAccount({ ...okAccount, accountNumber: "12ab56" }) !== null && !isValidAccountNumber("12ab56"));
check("número con puntos y guiones se limpia", isValidAccountNumber("123-456.789"));
check("tipo de cuenta inválido", validateBankAccount({ ...okAccount, accountType: "otra" as never }) !== null);

/* ——— Repos contra DynamoDB (opcional) ——— */

if (process.argv.includes("--db")) {
  const { addBankAccount, createSeller, generateSlug, getProgramSettings, getSellerByEmail, getSellerBySlug, getSellerBySub, isInviteTokenValid, listSellers, removeBankAccount, rotateInviteToken, saveProgramSettings, setDefaultBankAccount, updateSeller } = await import("@/server/repos/sellers");
  const ledger = await import("@/server/repos/seller-ledger");

  const EMAIL = "__test__seller@example.com";
  const created = { slugs: new Set<string>(), commissions: [] as string[], withdrawals: [] as string[], events: [] as { slug: string; sk: string }[] };

  const probes = {
    sellers: { IndexName: "byStatus", KeyConditionExpression: "#s = :s", ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":s": "__none__" } },
    "seller-events": { KeyConditionExpression: "slug = :s", ExpressionAttributeValues: { ":s": "__none__" } },
    "seller-commissions": { IndexName: "byStatus", KeyConditionExpression: "#s = :s", ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":s": "__none__" } },
    "seller-withdrawals": { IndexName: "byStatus", KeyConditionExpression: "#s = :s", ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":s": "__none__" } },
  } as const;
  const tablesReady = async () => {
    const missing: string[] = [];
    for (const [t, probe] of Object.entries(probes)) {
      try {
        await ddb().send(new QueryCommand({ TableName: table(t as keyof typeof probes), Limit: 1, ...probe }));
      } catch (error) {
        if ((error as { name?: string }).name === "ResourceNotFoundException") missing.push(t);
        else throw error;
      }
    }
    return missing;
  };

  const missing = await tablesReady();
  if (missing.length) {
    console.log(`\n# Repos (omitido): faltan tablas en AWS: ${missing.join(", ")}`);
  } else {
    section("Repos: vendedoras y ajustes");
    try {
      const s1 = await getProgramSettings();
      check("ajustes por defecto", s1.enabled === true && s1.rate === 0.05 && s1.minWithdrawal === 5000 && s1.cookieDays === 30, s1);
      check("token de 24 caracteres URL-safe", /^[A-Za-z0-9_-]{24}$/.test(s1.inviteToken));
      check("token persistido y estable", (await getProgramSettings()).inviteToken === s1.inviteToken);
      check("token válido se acepta, falso se rechaza", (await isInviteTokenValid(s1.inviteToken)) && !(await isInviteTokenValid("x".repeat(24))) && !(await isInviteTokenValid("corto")));
      const rotated = await rotateInviteToken("__test__");
      check("rotar cambia el token y el viejo deja de servir", rotated !== s1.inviteToken && (await isInviteTokenValid(rotated)) && !(await isInviteTokenValid(s1.inviteToken)));
      const saved = await saveProgramSettings({ minWithdrawal: 6000 }, "__test__");
      check("saveProgramSettings mezcla sin tocar el token", saved.minWithdrawal === 6000 && saved.inviteToken === rotated);
      await saveProgramSettings({ minWithdrawal: s1.minWithdrawal }, "__test__");
      let rejected = false;
      try { await saveProgramSettings({ rate: 0.9 }); } catch { rejected = true; }
      check("tasa fuera de rango rechazada", rejected);

      const slug = await generateSlug("María González");
      check("slug único con sufijo", /^maria-gonzalez-[a-z0-9]{3}$/.test(slug), slug);
      const seller = await createSeller({ email: EMAIL, name: "__test__ María González", phone: "+56 9 1234 5678", city: "Temuco", region: "AR", rut: "12.345.678-5", slug: `zz-test-${slug}` }, "__test__");
      created.slugs.add(seller.slug);
      check("createSeller pending", seller.status === "pending" && seller.bankAccounts.length === 0 && seller.slug.startsWith("zz-test-"));
      let dup = false;
      try { await createSeller({ email: EMAIL.toUpperCase(), name: "__test__ Otra", phone: "1", city: "x", region: "x" }); } catch (e) { dup = (e as { code?: string }).code === "seller_exists"; }
      check("correo duplicado rechazado", dup);
      check("getSellerBySlug / ByEmail", (await getSellerBySlug(seller.slug))?.email === EMAIL && (await getSellerByEmail(EMAIL.toUpperCase()))?.slug === seller.slug);
      const active = await updateSeller(EMAIL, { status: "active", activatedAt: new Date().toISOString(), cognitoSub: "sub-test-123" }, "__test__");
      check("updateSeller activa", active.status === "active" && Boolean(active.activatedAt));
      check("getSellerBySub", (await getSellerBySub("sub-test-123"))?.email === EMAIL);
      check("listSellers por estado", (await listSellers({ status: "active" })).some((s) => s.email === EMAIL) && !(await listSellers({ status: "pending" })).some((s) => s.email === EMAIL));

      let bad = "";
      try { await addBankAccount(EMAIL, { ...okAccount, holderRut: "11.111.111-2" }); } catch (e) { bad = (e as Error).message; }
      check("cuenta con RUT inválido rechazada", /RUT/.test(bad), bad);
      const a1 = await addBankAccount(EMAIL, okAccount, "__test__");
      const a2 = await addBankAccount(EMAIL, { ...okAccount, bank: "Banco de Chile", accountNumber: "99887766" }, "__test__");
      const a3 = await addBankAccount(EMAIL, { ...okAccount, bank: "Santander", accountNumber: "55443322" }, "__test__");
      let max = "";
      try { await addBankAccount(EMAIL, { ...okAccount, accountNumber: "11223344" }); } catch (e) { max = (e as Error).message; }
      check("máximo 3 cuentas", /hasta 3/.test(max), max);
      let acc = (await getSellerByEmail(EMAIL))!.bankAccounts;
      check("la primera queda predeterminada (una sola)", acc.length === 3 && acc.filter((a) => a.isDefault).length === 1 && acc[0].id === a1.id && acc[0].isDefault);
      await setDefaultBankAccount(EMAIL, a2.id, "__test__");
      acc = (await getSellerByEmail(EMAIL))!.bankAccounts;
      check("setDefaultBankAccount", acc.find((a) => a.isDefault)?.id === a2.id && acc.filter((a) => a.isDefault).length === 1);
      await removeBankAccount(EMAIL, a2.id, "__test__");
      acc = (await getSellerByEmail(EMAIL))!.bankAccounts;
      check("al quitar la predeterminada, otra la reemplaza", acc.length === 2 && acc.filter((a) => a.isDefault).length === 1);
      void a3;

      section("Repos: clics");
      const slugNow = seller.slug;
      const ev = await ledger.recordSellerEvent({ slug: slugNow, ipHash: "zz-test-iphash", ipMasked: "190.45.x.x", uaHash: "u", device: "mobile", visitorId: "v1", productSlug: "anillo-x", country: "CL" });
      created.events.push({ slug: ev.slug, sk: ev.sk });
      check("recordSellerEvent con sk y ttl a 400 días", /^\d{4}-.*#[0-9a-f]{6}$/.test(ev.sk) && ev.ttl > Date.now() / 1000 + 399 * 86400);
      check("listSellerEvents", (await ledger.listSellerEvents(slugNow, { limit: 10 })).length === 1);
      check("listSellerEvents con since futuro vacío", (await ledger.listSellerEvents(slugNow, { since: "2999-01-01" })).length === 0);
      check("eventsByIp", (await ledger.eventsByIp("zz-test-iphash")).some((e) => e.slug === slugNow));
      check("countSellerEvents", (await ledger.countSellerEvents(slugNow, "2000-01-01")) === 1);

      section("Repos: comisiones");
      const mk = (n: string, amount: number, status: Commission["status"], createdAt: string): Commission => ({
        id: `COM-ZZ-${n}`, orderNumber: `ZZ-${n}`, sellerSlug: slugNow, sellerEmail: EMAIL, base: amount * 20, rate: 0.05, amount, status, createdAt,
        ...(status === "available" ? { availableAt: createdAt } : {}), attribution: { sellerSlug: slugNow, matchedBy: "cookie" },
      });
      const c1 = mk("1", 3000, "available", "2026-01-01T00:00:00.000Z");
      const c2 = mk("2", 4000, "available", "2026-01-02T00:00:00.000Z");
      const c3 = mk("3", 2500, "pending", "2026-01-03T00:00:00.000Z");
      for (const c of [c1, c2, c3]) { created.commissions.push(c.id); await ledger.createCommission(c); }
      const again = await ledger.createCommission({ ...c1, amount: 999999 });
      check("createCommission idempotente (no pisa)", !again.created && again.commission.amount === 3000);
      check("listCommissions por vendedora y estado", (await ledger.listCommissions({ sellerSlug: slugNow })).length === 3 && (await ledger.listCommissions({ sellerSlug: slugNow, status: "available" })).length === 2);
      const toAvail = await ledger.setCommissionStatusForOrder("ZZ-3", "available");
      check("pending -> available con availableAt", toAvail?.status === "available" && Boolean(toAvail.availableAt));
      check("idempotente", (await ledger.setCommissionStatusForOrder("ZZ-3", "available"))?.status === "available");
      const toVoid = await ledger.setCommissionStatusForOrder("ZZ-3", "void", { voidReason: "Pedido reembolsado" });
      check("available -> void con motivo", toVoid?.status === "void" && toVoid.voidReason === "Pedido reembolsado");
      check("void es final", (await ledger.setCommissionStatusForOrder("ZZ-3", "available"))?.status === "void");
      check("pedido sin comisión => null", (await ledger.setCommissionStatusForOrder("ZZ-NO-EXISTE", "available")) === null);
      const w0 = await ledger.walletFor(slugNow);
      check("walletFor: 7000 disponibles", w0.available === 7000 && w0.pending === 0 && w0.hasReleased, w0);

      section("Repos: retiros");
      let blockedMsg = "";
      try { await ledger.requestWithdrawal({ sellerSlug: slugNow, amount: 4000 }); } catch (e) { blockedMsg = (e as Error).message; }
      check("bajo el mínimo rechazado", /mínimo/.test(blockedMsg), blockedMsg);
      let over = "";
      try { await ledger.requestWithdrawal({ sellerSlug: slugNow, amount: 8000 }); } catch (e) { over = (e as Error).message; }
      check("sobre el disponible rechazado", /saldo disponible/.test(over), over);
      const w1 = await ledger.requestWithdrawal({ sellerSlug: slugNow, amount: 5000 }, "__test__");
      created.withdrawals.push(w1.id);
      check("retiro solicitado con cuenta predeterminada", w1.status === "requested" && /^WD-\d{6}-[0-9A-F]{6}$/.test(w1.id) && w1.account.isDefault, w1);
      check("el disponible baja", (await ledger.walletFor(slugNow)).available === 2000);
      // Carrera: dos solicitudes simultáneas de $2.000 con saldo para una sola (mínimo bajado temporalmente).
      const original = await getProgramSettings();
      await saveProgramSettings({ minWithdrawal: 1000 }, "__test__");
      const race2 = await Promise.allSettled([
        ledger.requestWithdrawal({ sellerSlug: slugNow, amount: 2000 }),
        ledger.requestWithdrawal({ sellerSlug: slugNow, amount: 2000 }),
      ]);
      for (const r of race2) if (r.status === "fulfilled") created.withdrawals.push(r.value.id);
      await saveProgramSettings({ minWithdrawal: original.minWithdrawal }, "__test__");
      check("dos retiros simultáneos: solo uno pasa", race2.filter((r) => r.status === "fulfilled").length === 1, race2.map((r) => r.status));
      check("el saldo nunca queda negativo ni sobregirado", (await ledger.walletFor(slugNow)).available === 0);

      const paid = await ledger.resolveWithdrawal(w1.id, "paid", "__test__admin", "TRX-123", undefined, { notify: false });
      check("retiro pagado con referencia", paid.status === "paid" && paid.transferRef === "TRX-123" && paid.resolvedBy === "__test__admin");
      const commissions = await ledger.listCommissions({ sellerSlug: slugNow });
      const byId = Object.fromEntries(commissions.map((c) => [c.id, c]));
      check("FIFO: marca pagada la comisión más antigua y cubre $5.000", byId["COM-ZZ-1"].status === "paid" && byId["COM-ZZ-1"].withdrawalId === w1.id && byId["COM-ZZ-2"].status === "paid", commissions.map((c) => `${c.id}:${c.status}`));
      let twice = false;
      try { await ledger.resolveWithdrawal(w1.id, "paid", "x", undefined, undefined, { notify: false }); } catch { twice = true; }
      check("no se puede resolver dos veces", twice);
      const wallet = await ledger.walletFor(slugNow);
      check("monedero tras pagar: retirado $5.000, nada disponible", wallet.withdrawn === 5000 && wallet.available === 0 && wallet.lifetime === 7000, wallet);

      const stats = await ledger.sellerStats(slugNow);
      check("sellerStats", stats.sales.count === 2 && stats.commissions.paid.count === 2 && stats.clicks30 === 1 && stats.wallet.withdrawn === 5000, stats);
      const program = await ledger.programStats();
      check("programStats", program.sellers.total >= 1 && program.commissions.paid.count >= 2, program.sellers);
    } finally {
      for (const id of created.commissions) await ddb().send(new DeleteCommand({ TableName: table("seller-commissions"), Key: { id } }));
      for (const id of created.withdrawals) await ddb().send(new DeleteCommand({ TableName: table("seller-withdrawals"), Key: { id } }));
      for (const e of created.events) await ddb().send(new DeleteCommand({ TableName: table("seller-events"), Key: e }));
      await ddb().send(new DeleteCommand({ TableName: table("sellers"), Key: { email: EMAIL } }));
      // Quita las propias auditorías `__test__`? Se conservan (bitácora), son inocuas.
    }
  }
}

console.log(`\n${checks - failures}/${checks} comprobaciones correctas${failures ? `, ${failures} fallaron` : ""}.`);
process.exit(failures ? 1 : 0);
