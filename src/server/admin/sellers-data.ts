/**
 * Lectura y agregación de datos del programa de vendedoras para la sección /admin/revendedoras.
 * Solo servidor; cada llamada se hace después de `requireAdmin()`. Los instantes de referencia se calculan
 * aquí (tras leer datos dinámicos), nunca en el render de un componente de servidor.
 */
import { santiagoDay } from "@/components/admin/ui/format";
import type {
  AuditView,
  Bucket,
  ClickView,
  CommissionView,
  GeoRow,
  OverviewData,
  RankRow,
  SellerRow,
  SeriesDay,
  WithdrawalCard,
  WithdrawalView,
} from "@/components/admin/sellers/types";
import { auditLabels } from "@/components/admin/sellers/labels";
import { table } from "@/server/aws";
import { countryName, regionLabel } from "@/server/analytics/visits";
import { audit } from "@/server/repos/audit";
import { guardTables } from "@/server/repos/seller-db";
import { countSellerEvents, listCommissions, listSellerEvents, listWithdrawals } from "@/server/repos/seller-ledger";
import { getSellerBySlug, listSellers, sellerLink } from "@/server/repos/sellers";
import { queryAll } from "@/server/repos/util";
import { walletFrom } from "@/server/sellers/rules";
import type { AuditEntry, Commission, CommissionStatus, Seller, SellerEvent, Withdrawal, WithdrawalStatus } from "@/server/types";

const DAY_MS = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();

type EventLite = Pick<SellerEvent, "slug" | "sk" | "visitorId" | "city" | "region" | "country" | "device" | "productSlug">;

/** Clics de los últimos 30 días de todas las vendedoras (hasta 5.000 por vendedora). */
async function fetchEvents(slugs: string[], since: string): Promise<EventLite[]> {
  const out: EventLite[] = [];
  for (let i = 0; i < slugs.length; i += 8) {
    const batch = await Promise.all(
      slugs.slice(i, i + 8).map((slug) =>
        guardTables(() =>
          queryAll<EventLite>(
            {
              TableName: table("seller-events"),
              KeyConditionExpression: "#s = :s AND sk >= :since",
              ProjectionExpression: "#s, sk, visitorId, city, #r, country, device, productSlug",
              ExpressionAttributeNames: { "#s": "slug", "#r": "region" },
              ExpressionAttributeValues: { ":s": slug, ":since": since },
              ScanIndexForward: false,
            },
            5000,
          ),
        ),
      ),
    );
    for (const b of batch) out.push(...b);
  }
  return out;
}

const emptyBucket = (): Bucket => ({ count: 0, amount: 0 });
function bucketOf<T extends { amount: number }, K extends string>(items: T[], keys: readonly K[], pick: (i: T) => K) {
  const o = Object.fromEntries(keys.map((k) => [k, emptyBucket()])) as Record<K, Bucket>;
  for (const it of items) {
    const b = o[pick(it)];
    if (b) {
      b.count += 1;
      b.amount += it.amount;
    }
  }
  return o;
}

const group = <T,>(items: T[], key: (t: T) => string) => {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    const arr = m.get(k);
    if (arr) arr.push(it);
    else m.set(k, [it]);
  }
  return m;
};

const dayShort = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", day: "numeric", month: "short" });
const dayLong = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", weekday: "short", day: "numeric", month: "long" });
const atNoon = (d: string) => new Date(`${d}T12:00:00Z`);

async function core(withEvents: boolean) {
  const now = Date.now();
  const since7 = iso(now - 7 * DAY_MS);
  const since30 = iso(now - 30 * DAY_MS);
  const [sellers, commissions, withdrawals] = await Promise.all([listSellers(), listCommissions(), listWithdrawals()]);
  const events = withEvents ? await fetchEvents(sellers.map((s) => s.slug), since30) : [];
  return { now, since7, since30, sellers, commissions, withdrawals, events };
}

const isTest = (s: Seller) => /^\s*TEST/i.test(s.notes ?? "");

/* ——— Vendedoras (tabla) ——— */

export async function loadSellerRows(): Promise<SellerRow[]> {
  const { sellers, commissions, withdrawals, events } = await core(true);
  const comsBy = group(commissions, (c) => c.sellerSlug);
  const wdBy = group(withdrawals, (w) => w.sellerSlug);
  const evBy = group(events, (e) => e.slug);
  return sellers.map((s) => {
    const coms = comsBy.get(s.slug) ?? [];
    const ev = evBy.get(s.slug) ?? [];
    const wallet = walletFrom(coms, wdBy.get(s.slug) ?? []);
    const lastClick = ev.reduce((m, e) => (e.sk > m ? e.sk : m), "").split("#")[0];
    const lastActivityAt = [s.lastLoginAt, lastClick || undefined].filter(Boolean).sort().at(-1);
    return {
      slug: s.slug,
      email: s.email,
      name: s.name,
      phone: s.phone,
      city: s.city,
      region: s.region,
      status: s.status,
      link: sellerLink(s.slug),
      clicks30: ev.length,
      sales: coms.filter((c) => c.status !== "void").length,
      available: wallet.available,
      pending: wallet.pending,
      createdAt: s.createdAt,
      lastActivityAt,
      hasBank: s.bankAccounts.length > 0,
      isTest: isTest(s),
    };
  });
}

/* ——— Resumen ——— */

function topGeo(map: Map<string, { value: number; sub?: string }>, limit = 8): GeoRow[] {
  return [...map.entries()]
    .map(([label, v]) => ({ label, value: v.value, ...(v.sub ? { sub: v.sub } : {}) }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
    .slice(0, limit);
}

export async function loadOverview(): Promise<OverviewData> {
  const { now, since7, since30, sellers, commissions, withdrawals, events } = await core(true);

  // Clics totales históricos (COUNT por vendedora).
  let total = 0;
  for (let i = 0; i < sellers.length; i += 10) {
    const counts = await Promise.all(sellers.slice(i, i + 10).map((s) => countSellerEvents(s.slug, "0")));
    total += counts.reduce((a, b) => a + b, 0);
  }

  const valid = commissions.filter((c) => c.status !== "void");
  const sales30 = valid.filter((c) => c.createdAt >= since30).length;
  const clicks30 = events.length;

  // Serie diaria de 30 días (hora de Santiago).
  const days: string[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = santiagoDay(new Date(now - i * DAY_MS));
    if (!days.includes(d)) days.push(d);
  }
  const clicksByDay = new Map<string, number>();
  for (const e of events) {
    const d = santiagoDay(e.sk.split("#")[0]);
    clicksByDay.set(d, (clicksByDay.get(d) ?? 0) + 1);
  }
  const salesByDay = new Map<string, number>();
  for (const c of valid) {
    const d = santiagoDay(c.createdAt);
    salesByDay.set(d, (salesByDay.get(d) ?? 0) + 1);
  }
  const series: SeriesDay[] = days.map((day) => ({
    day,
    label: dayShort.format(atNoon(day)).replace(".", ""),
    detail: dayLong.format(atNoon(day)).replace(".", ""),
    clicks: clicksByDay.get(day) ?? 0,
    sales: salesByDay.get(day) ?? 0,
  }));

  // Top vendedoras.
  const nameOf = new Map(sellers.map((s) => [s.slug, s.name]));
  const delivered = group(
    commissions.filter((c) => c.status === "available" || c.status === "paid"),
    (c) => c.sellerSlug,
  );
  const topBySales: RankRow[] = [...delivered.entries()]
    .map(([slug, list]) => ({
      slug,
      name: nameOf.get(slug) ?? slug,
      value: list.length,
      sub: `Comisión $${new Intl.NumberFormat("es-CL").format(list.reduce((s, c) => s + c.amount, 0))}`,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
  const clicksBy = group(events, (e) => e.slug);
  const topByClicks: RankRow[] = [...clicksBy.entries()]
    .map(([slug, list]) => ({
      slug,
      name: nameOf.get(slug) ?? slug,
      value: list.length,
      sub: `${new Set(list.map((e) => e.visitorId)).size} visitantes`,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  // De dónde abren los enlaces.
  const cities = new Map<string, { value: number; sub?: string }>();
  const regions = new Map<string, { value: number; sub?: string }>();
  const countries = new Map<string, { value: number; sub?: string }>();
  for (const e of events) {
    const region = regionLabel(e.region);
    const city = e.city?.trim() || "Sin ciudad";
    const ck = `${city}|${region}`;
    const c = cities.get(ck) ?? { value: 0, sub: e.region ? region : undefined };
    c.value += 1;
    cities.set(ck, c);
    const r = regions.get(region) ?? { value: 0 };
    r.value += 1;
    regions.set(region, r);
    const cn = countryName(e.country);
    const k = countries.get(cn) ?? { value: 0 };
    k.value += 1;
    countries.set(cn, k);
  }
  const cityRows = topGeo(cities).map((r) => ({ ...r, label: r.label.split("|")[0] }));

  const COM: readonly CommissionStatus[] = ["pending", "available", "paid", "void"];
  const WD: readonly WithdrawalStatus[] = ["requested", "paid", "rejected"];
  const withdrawalsBy = bucketOf(withdrawals, WD, (w) => w.status);

  return {
    sellers: {
      active: sellers.filter((s) => s.status === "active").length,
      pending: sellers.filter((s) => s.status === "pending").length,
      suspended: sellers.filter((s) => s.status === "suspended").length,
      total: sellers.length,
    },
    clicks: { d7: events.filter((e) => e.sk >= since7).length, d30: clicks30, total: Math.max(total, clicks30), unique30: new Set(events.map((e) => e.visitorId)).size },
    sales30,
    conversion: clicks30 > 0 ? sales30 / clicks30 : null,
    salesValid: { count: valid.length, base: valid.reduce((s, c) => s + c.base, 0), commission: valid.reduce((s, c) => s + c.amount, 0) },
    commissions: bucketOf(commissions, COM, (c) => c.status),
    withdrawals: withdrawalsBy,
    series,
    topBySales,
    topByClicks,
    cities: cityRows,
    regions: topGeo(regions),
    countries: topGeo(countries, 5),
    alerts: {
      requested: withdrawalsBy.requested,
      activeWithoutBank: sellers.filter((s) => s.status === "active" && s.bankAccounts.length === 0).map((s) => ({ slug: s.slug, name: s.name })),
      selfSales: commissions.filter((c) => c.flag === "autoventa").length,
      pending: sellers.filter((s) => s.status === "pending").length,
    },
  };
}

/* ——— Retiros ——— */

const toView = (w: Withdrawal, nameOf: Map<string, string>): WithdrawalView => ({
  id: w.id,
  sellerSlug: w.sellerSlug,
  sellerName: nameOf.get(w.sellerSlug) ?? w.sellerSlug,
  amount: w.amount,
  status: w.status,
  requestedAt: w.requestedAt,
  resolvedAt: w.resolvedAt,
  resolvedBy: w.resolvedBy,
  transferRef: w.transferRef,
  note: w.note,
  account: w.account,
});

export async function loadWithdrawals(): Promise<{ queue: WithdrawalCard[]; history: WithdrawalView[] }> {
  const [sellers, commissions, withdrawals] = await Promise.all([listSellers(), listCommissions(), listWithdrawals()]);
  const nameOf = new Map(sellers.map((s) => [s.slug, s.name]));
  const statusOf = new Map(sellers.map((s) => [s.slug, s.status]));
  const comsBy = group(commissions, (c) => c.sellerSlug);
  const wdBy = group(withdrawals, (w) => w.sellerSlug);
  const queue: WithdrawalCard[] = withdrawals
    .filter((w) => w.status === "requested")
    .sort((a, b) => a.requestedAt.localeCompare(b.requestedAt))
    .map((w) => {
      const coms = comsBy.get(w.sellerSlug) ?? [];
      const wallet = walletFrom(coms, wdBy.get(w.sellerSlug) ?? []);
      // Ventas entregadas que respaldan el retiro: las más antiguas primero (mismo orden con que se marcan pagadas).
      const avail = coms.filter((c) => c.status === "available").sort((a, b) => (a.availableAt ?? a.createdAt).localeCompare(b.availableAt ?? b.createdAt));
      const backing: WithdrawalCard["backing"] = [];
      let covered = 0;
      for (const c of avail) {
        if (covered >= w.amount) break;
        backing.push({ orderNumber: c.orderNumber, amount: c.amount, availableAt: c.availableAt });
        covered += c.amount;
      }
      return {
        ...toView(w, nameOf),
        wallet: { available: wallet.available, pending: wallet.pending, requested: wallet.requested, withdrawn: wallet.withdrawn, lifetime: wallet.lifetime },
        backing,
        sellerStatus: statusOf.get(w.sellerSlug) ?? "active",
      };
    });
  const history = withdrawals
    .filter((w) => w.status !== "requested")
    .sort((a, b) => (b.resolvedAt ?? b.requestedAt).localeCompare(a.resolvedAt ?? a.requestedAt))
    .slice(0, 50)
    .map((w) => toView(w, nameOf));
  return { queue, history };
}

export async function countRequestedWithdrawals(): Promise<number> {
  try {
    return (await listWithdrawals({ status: "requested" })).length;
  } catch {
    return 0;
  }
}

/* ——— Detalle ——— */

const placeOf = (e: { city?: string; region?: string; country?: string }) =>
  [e.city?.trim(), e.region ? regionLabel(e.region) : undefined, e.country ? countryName(e.country) : undefined].filter(Boolean).join(", ") || "Sin datos";

function describeMeta(meta: unknown): string {
  if (!meta || typeof meta !== "object") return "";
  const m = meta as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof m.reason === "string" && m.reason) parts.push(`Motivo: ${m.reason}`);
  if (typeof m.from === "string" && typeof m.to === "string") parts.push(`${m.from} → ${m.to}`);
  if (typeof m.status === "string") parts.push(`Estado: ${m.status}`);
  if (typeof m.amount === "number") parts.push(`$${new Intl.NumberFormat("es-CL").format(m.amount)}`);
  if (typeof m.transferRef === "string" && m.transferRef) parts.push(`Ref. ${m.transferRef}`);
  if (typeof m.rate === "number") parts.push(`Comisión ${(m.rate * 100).toLocaleString("es-CL", { maximumFractionDigits: 2 })} %`);
  if (typeof m.minWithdrawal === "number") parts.push(`Mínimo $${new Intl.NumberFormat("es-CL").format(m.minWithdrawal)}`);
  if (typeof m.cookieDays === "number") parts.push(`Cookie ${m.cookieDays} d`);
  if (typeof m.enabled === "boolean") parts.push(m.enabled ? "Programa activo" : "Programa pausado");
  if (m.flag === "autoventa") parts.push("Autoventa");
  if (Array.isArray(m.fields)) parts.push(`Campos: ${m.fields.join(", ")}`);
  return parts.join(" · ");
}

export function auditToView(entries: AuditEntry[]): AuditView[] {
  return entries
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((e) => ({ id: e.id, at: e.at, actor: e.actor, label: auditLabels[e.action] ?? e.action, detail: describeMeta(e.meta) }));
}

/** Auditoría de una vendedora: sus propios eventos + los de sus comisiones y retiros. */
async function sellerAudit(seller: Seller, commissions: Commission[], withdrawals: Withdrawal[]): Promise<AuditView[]> {
  const commissionIds = new Set(commissions.map((c) => c.id));
  const withdrawalIds = new Set(withdrawals.map((w) => w.id));
  const [own, coms, wds] = await Promise.all([
    audit.listByEntity("seller", seller.email, { limit: 100 }).then((r) => r.items),
    commissionIds.size ? audit.listByEntity("commission", undefined, { limit: 200 }).then((r) => r.items.filter((e) => commissionIds.has(e.entityId))) : [],
    withdrawalIds.size ? audit.listByEntity("withdrawal", undefined, { limit: 200 }).then((r) => r.items.filter((e) => withdrawalIds.has(e.entityId))) : [],
  ]);
  return auditToView([...own, ...coms, ...wds]).slice(0, 100);
}

export async function loadSellerDetail(slug: string) {
  const seller = await getSellerBySlug(slug);
  if (!seller) return null;
  const now = Date.now();
  const [commissions, withdrawals, events, total] = await Promise.all([
    listCommissions({ sellerSlug: seller.slug }),
    listWithdrawals({ sellerSlug: seller.slug }),
    listSellerEvents(seller.slug, { limit: 300 }),
    countSellerEvents(seller.slug, "0"),
  ]);
  const since7 = iso(now - 7 * DAY_MS);
  const since30 = iso(now - 30 * DAY_MS);
  const wallet = walletFrom(commissions, withdrawals);
  const auditRows = await sellerAudit(seller, commissions, withdrawals);
  const nameOf = new Map([[seller.slug, seller.name]]);

  const commissionViews: CommissionView[] = commissions.map((c) => ({
    id: c.id,
    orderNumber: c.orderNumber,
    base: c.base,
    rate: c.rate,
    amount: c.amount,
    status: c.status,
    flag: c.flag,
    createdAt: c.createdAt,
    availableAt: c.availableAt,
    paidAt: c.paidAt,
    voidReason: c.voidReason,
    matchedBy: c.attribution.matchedBy,
    originCity: c.attribution.city?.trim() || "",
    originPlace: placeOf(c.attribution),
  }));
  const clicks: ClickView[] = events.map((e) => ({
    sk: e.sk,
    at: e.sk.split("#")[0],
    place: placeOf(e),
    device: e.device,
    product: e.productSlug ?? "",
    ipMasked: e.ipMasked,
    referer: e.referer ?? "",
  }));

  return {
    seller: { ...seller, link: sellerLink(seller.slug), isTest: isTest(seller) },
    wallet,
    stats: {
      clicks7: events.filter((e) => e.sk >= since7).length,
      clicks30: events.filter((e) => e.sk >= since30).length,
      total,
      unique30: new Set(events.filter((e) => e.sk >= since30).map((e) => e.visitorId)).size,
      sales: commissions.filter((c) => c.status !== "void").length,
      base: commissions.filter((c) => c.status !== "void").reduce((s, c) => s + c.base, 0),
    },
    commissions: commissionViews,
    clicks,
    withdrawals: withdrawals.map((w) => toView(w, nameOf)),
    audit: auditRows,
  };
}

/* ——— Panel principal ——— */

export async function sellersGlance(): Promise<{ active: number; pending: number; requested: number; requestedAmount: number } | null> {
  try {
    const [sellers, requested] = await Promise.all([listSellers(), listWithdrawals({ status: "requested" })]);
    return {
      active: sellers.filter((s) => s.status === "active").length,
      pending: sellers.filter((s) => s.status === "pending").length,
      requested: requested.length,
      requestedAmount: requested.reduce((s, w) => s + w.amount, 0),
    };
  } catch {
    return null;
  }
}
