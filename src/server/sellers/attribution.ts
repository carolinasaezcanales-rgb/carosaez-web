/**
 * Motor de seguimiento, atribución y comisiones del programa de Vendedoras.
 * Contrato: docs/contrato-revendedoras-luma-analitica.md §2.1 (reglas) y §2.4 (módulos).
 *
 *  - `recordClick`          guarda el clic de `/r/<slug>` y devuelve el valor de la cookie `cs_ref`.
 *  - `resolveAttribution`   cookie `cs_ref` → respaldo por IP+UA (7 días); gana la atribución más reciente.
 *  - `onOrderPaid`          crea la comisión `pending` (idempotente), aplica la regla de autoventa y avisa a la vendedora.
 *  - `onOrderStatus`        `delivered` → `available`; `cancelled`/`refunded`/`payment_failed` → `void`.
 *
 * Toda la lógica vive en `createAttributionEngine(deps)`, que no conoce AWS ni Next: las pruebas la ejecutan con
 * dobles en memoria (scripts/verify-attribution.mts). Las funciones exportadas usan las dependencias reales.
 * Los ganchos en pedidos (`repos/orders.ts`) llaman a estas funciones dentro de try/catch: un fallo aquí nunca
 * rompe un pago ni un cambio de estado.
 */
import { randomBytes } from "node:crypto";
import { cleanIp } from "@/server/analytics/ip";
import { serverEnv } from "@/server/env";
import {
  IP_MATCH_DAYS,
  buildCommission,
  commissionBase,
  commissionId,
  commissionStatusForOrder,
  deviceFromUa,
  hashIp,
  hashUa,
  isSelfPurchase,
  maskIp,
} from "./rules";
import type { Attribution, Commission, CommissionStatus, Order, OrderStatus, Seller, SellerEvent, SellerProgramSettings } from "../types";

const DAY_MS = 86_400_000;
/** Ventana para considerar un clic "propio" en la regla de autoventa (días). */
export const SELF_CLICK_DAYS = 30;

export const REF_COOKIE = "cs_ref";
export const VISITOR_COOKIE = "cs_vid";

/* ——— Utilidades puras ——— */

const VISITOR_ID = /^[A-Za-z0-9_-]{8,40}$/;
const SELLER_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PRODUCT_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const validVisitorId = (value: string | undefined | null) => (value && VISITOR_ID.test(value) ? value : undefined);
export const validSellerSlug = (value: string | undefined | null) => (value && value.length <= 60 && SELLER_SLUG.test(value) ? value : undefined);
export const safeProductSlug = (value: string | undefined | null) => (value && value.length <= 100 && PRODUCT_SLUG.test(value) ? value : undefined);

/** `<slug>.<visitorId>` → partes, o `null` si el valor no tiene la forma esperada. */
export function parseRefCookie(value: string | undefined | null): { slug: string; visitorId?: string } | null {
  if (!value) return null;
  const dot = value.indexOf(".");
  const slug = validSellerSlug(dot === -1 ? value : value.slice(0, dot));
  if (!slug) return null;
  return { slug, visitorId: dot === -1 ? undefined : validVisitorId(value.slice(dot + 1)) };
}

export const refCookieValue = (slug: string, visitorId: string) => `${slug}.${visitorId}`;

/** Decodifica una cabecera de CloudFront (puede venir con URL-encoding: `Valpara%C3%ADso`). */
export function decodeGeoHeader(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  let out = value;
  try {
    out = decodeURIComponent(value.replace(/\+/g, " "));
  } catch {
    // dejar el valor tal cual
  }
  out = out.trim().slice(0, 80);
  return out || undefined;
}

/** Nombres de región (ISO 3166-2:CL en inglés, como los entrega CloudFront) → nombre usual en Chile. */
const REGION_NAMES: Record<string, string> = {
  "santiago metropolitan": "Región Metropolitana",
  "santiago metropolitan region": "Región Metropolitana",
  "metropolitan region": "Región Metropolitana",
  "region metropolitana de santiago": "Región Metropolitana",
  "región metropolitana de santiago": "Región Metropolitana",
  "libertador general bernardo o'higgins": "O'Higgins",
  "libertador general bernardo ohiggins": "O'Higgins",
  "aisen del general carlos ibanez del campo": "Aysén",
  "aysén del general carlos ibáñez del campo": "Aysén",
  "magallanes y antartica chilena": "Magallanes",
  "magallanes y de la antártica chilena": "Magallanes",
  "arica y parinacota": "Arica y Parinacota",
};

export function normalizeRegion(value: string | undefined | null): string | undefined {
  const raw = decodeGeoHeader(value);
  if (!raw) return undefined;
  return REGION_NAMES[raw.toLowerCase()] ?? raw;
}

export type HeaderReader = { get(name: string): string | null };

export function geoFromHeaders(headers: HeaderReader | undefined | null): { country?: string; region?: string; city?: string } {
  if (!headers) return {};
  return {
    country: decodeGeoHeader(headers.get("cloudfront-viewer-country")),
    region: normalizeRegion(headers.get("cloudfront-viewer-country-region-name")),
    city: decodeGeoHeader(headers.get("cloudfront-viewer-city")),
  };
}

/** Referer sin consulta ni fragmento, máx. 200 caracteres. */
export function cleanReferer(value: string | undefined | null): string | undefined {
  if (!value) return undefined;
  try {
    const u = new URL(value);
    if (u.protocol !== "http:" && u.protocol !== "https:") return undefined;
    return `${u.origin}${u.pathname}`.slice(0, 200);
  } catch {
    return undefined;
  }
}

/** Destino tras el clic: `/joyas/<producto>` si el slug es seguro, si no la portada. */
export const clickDestination = (productSlug: string | undefined | null) => {
  const safe = safeProductSlug(productSlug);
  return safe ? `/joyas/${safe}` : "/";
};

const clickTime = (sk: string) => sk.split("#")[0];

/* ——— Dependencias ——— */

export type AttributionDeps = {
  now: () => number;
  /** Sal estable (no diaria) para `ipHash`/`uaHash`: el respaldo por IP necesita comparar entre días. */
  salt: string;
  newVisitorId: () => string;
  getSellerBySlug: (slug: string) => Promise<Seller | null>;
  getProgramSettings: () => Promise<SellerProgramSettings>;
  recordSellerEvent: (event: Omit<SellerEvent, "sk" | "ttl" | "kind">) => Promise<SellerEvent>;
  listSellerEvents: (slug: string, opts: { since?: string; limit?: number }) => Promise<SellerEvent[]>;
  eventsByIp: (ipHash: string, opts: { since?: string; limit?: number }) => Promise<SellerEvent[]>;
  getCommission: (id: string) => Promise<Commission | null>;
  createCommission: (commission: Commission) => Promise<{ commission: Commission; created: boolean }>;
  setCommissionStatusForOrder: (
    orderNumber: string,
    status: CommissionStatus,
    patch?: { voidReason?: string; availableAt?: string },
    actor?: string,
  ) => Promise<Commission | null>;
  walletFor: (slug: string) => Promise<{ available: number; requested: number }>;
  audit: (actor: string, action: string, entity: string, id: string, meta?: unknown) => Promise<void>;
  sendMail: (kind: "seller_sale" | "seller_commission_available", to: string, data: unknown) => Promise<unknown>;
};

export type ClickInput = {
  slug: string;
  ip: string;
  ua: string;
  headers?: HeaderReader | null;
  productSlug?: string | null;
  referer?: string | null;
  /** Valor actual de la cookie `cs_vid`, si la hay. */
  visitorId?: string | null;
};

export type ClickResult = {
  /** Valor de la cookie `cs_ref` (`<slug>.<visitorId>`); `null` = no fijar cookie. */
  cookieValue: string | null;
  redirectTo: string;
  /** Identificador de visitante a guardar en `cs_vid` (el existente o uno nuevo). */
  visitorId: string;
  /** Si el clic quedó guardado en la tabla de eventos. */
  recorded: boolean;
  /** Vigencia de la cookie `cs_ref` en días (ajuste del programa). */
  cookieDays: number;
};

export type ResolveInput = { cookieValue?: string | null; ip: string; ua: string };

export type AttributionEngine = ReturnType<typeof createAttributionEngine>;

/* ——— Motor ——— */

export function createAttributionEngine(deps: AttributionDeps) {
  const isoDaysAgo = (days: number) => new Date(deps.now() - days * DAY_MS).toISOString();
  const ipHashOf = (ip: string) => {
    const clean = cleanIp(ip);
    return clean ? hashIp(clean, deps.salt) : "";
  };

  async function recordClick(input: ClickInput): Promise<ClickResult> {
    const redirectTo = clickDestination(input.productSlug);
    const visitorId = validVisitorId(input.visitorId) ?? deps.newVisitorId();
    const none: ClickResult = { cookieValue: null, redirectTo, visitorId, recorded: false, cookieDays: 30 };

    // Misma respuesta exista o no la vendedora: solo cambia si se fija la cookie.
    const slug = validSellerSlug(input.slug);
    if (!slug) return none;
    const [seller, settings] = await Promise.all([deps.getSellerBySlug(slug), deps.getProgramSettings()]);
    if (!seller || seller.status !== "active" || !settings.enabled) return none;

    // Las vistas previas de WhatsApp, rastreadores y curl no son clientas: no se cuentan ni atribuyen.
    const cookieDays = settings.cookieDays;
    const device = deviceFromUa(input.ua);
    if (device === "bot") return none;

    const ip = cleanIp(input.ip);
    const cookieValue = refCookieValue(seller.slug, visitorId);
    try {
      await deps.recordSellerEvent({
        slug: seller.slug,
        ipHash: ip ? hashIp(ip, deps.salt) : "",
        ipMasked: maskIp(ip),
        uaHash: hashUa(input.ua, deps.salt),
        ...geoFromHeaders(input.headers),
        device,
        referer: cleanReferer(input.referer),
        productSlug: safeProductSlug(input.productSlug),
        visitorId,
      });
      return { cookieValue, redirectTo, visitorId, recorded: true, cookieDays };
    } catch (error) {
      // Si no se pudo guardar el clic igualmente se fija la cookie: la venta futura sí debe quedar atribuida.
      console.error("[sellers] no se pudo guardar el clic:", error instanceof Error ? error.message : error);
      return { cookieValue, redirectTo, visitorId, recorded: false, cookieDays };
    }
  }

  async function activeSeller(slug: string): Promise<Seller | null> {
    const seller = await deps.getSellerBySlug(slug);
    return seller && seller.status === "active" ? seller : null;
  }

  const fromClick = (sellerSlug: string, matchedBy: Attribution["matchedBy"], click: SellerEvent | undefined, visitorId: string | undefined, buyerIpHash: string): Attribution => ({
    sellerSlug,
    visitorId: visitorId ?? click?.visitorId,
    matchedBy,
    clickAt: click ? clickTime(click.sk) : undefined,
    ipMasked: click?.ipMasked,
    city: click?.city,
    region: click?.region,
    country: click?.country,
    buyerIpHash: buyerIpHash || undefined,
  });

  /**
   * Atribución de una compra. 1) cookie `cs_ref` válida (vendedora activa); 2) respaldo: último clic de los últimos
   * 7 días con la misma IP y el mismo user agent. Si ambas existen y son de vendedoras distintas, gana el clic más
   * reciente ("última atribución gana"). `null` = venta sin vendedora.
   */
  async function resolveAttribution(input: ResolveInput): Promise<Attribution | null> {
    const settings = await deps.getProgramSettings();
    if (!settings.enabled) return null;
    const buyerIpHash = ipHashOf(input.ip);

    let byCookie: Attribution | null = null;
    const parsed = parseRefCookie(input.cookieValue);
    if (parsed) {
      const seller = await activeSeller(parsed.slug);
      if (seller) {
        let click: SellerEvent | undefined;
        if (parsed.visitorId) {
          try {
            const recent = await deps.listSellerEvents(seller.slug, { since: isoDaysAgo(settings.cookieDays), limit: 300 });
            click = recent.find((e) => e.visitorId === parsed.visitorId);
          } catch {
            click = undefined;
          }
        }
        byCookie = fromClick(seller.slug, "cookie", click, parsed.visitorId, buyerIpHash);
      }
    }

    let byIp: Attribution | null = null;
    if (buyerIpHash && input.ua.trim()) {
      const uaHash = hashUa(input.ua, deps.salt);
      const events = await deps.eventsByIp(buyerIpHash, { since: isoDaysAgo(IP_MATCH_DAYS), limit: 50 });
      // `events` viene del más reciente al más antiguo.
      for (const event of events) {
        if (event.uaHash !== uaHash || event.device === "bot") continue;
        const seller = await activeSeller(event.slug);
        if (!seller) continue;
        byIp = fromClick(seller.slug, "ip", event, undefined, buyerIpHash);
        break;
      }
    }

    if (byCookie && byIp && byIp.sellerSlug !== byCookie.sellerSlug && byIp.clickAt && byCookie.clickAt && byIp.clickAt > byCookie.clickAt) {
      return byIp;
    }
    return byCookie ?? byIp;
  }

  /** Quita datos internos antes de copiar la atribución a la comisión. */
  const publicAttribution = (a: Attribution): Attribution => {
    const { buyerIpHash: _hash, ...rest } = a;
    return rest;
  };

  async function sendSafely(kind: "seller_sale" | "seller_commission_available", to: string, data: unknown) {
    try {
      await deps.sendMail(kind, to, data);
    } catch (error) {
      console.error(`[sellers] no se pudo enviar el correo ${kind}:`, error instanceof Error ? error.message : error);
    }
  }

  /**
   * Pedido pagado: crea la comisión (id `COM-<orderNumber>`, idempotente) y avisa a la vendedora una sola vez.
   * Autoventa: el correo de quien compra es el de la vendedora, o la IP de quien compra coincide con la de un
   * clic de ella (de otro visitante) en los últimos 30 días → comisión `void` con `flag: "autoventa"`.
   */
  async function onOrderPaid(order: Order): Promise<Commission | null> {
    const attribution = order.attribution;
    if (!attribution?.sellerSlug) return null;
    const id = commissionId(order.orderNumber);
    const existing = await deps.getCommission(id);
    if (existing) return existing;

    const seller = await deps.getSellerBySlug(attribution.sellerSlug);
    if (!seller) {
      await deps.audit("system", "seller.attribution.orphan", "order", order.orderNumber, { sellerSlug: attribution.sellerSlug });
      return null;
    }
    const base = commissionBase(order);
    if (base <= 0) return null;

    const settings = await deps.getProgramSettings();
    let ownClickIps: string[] = [];
    if (attribution.buyerIpHash) {
      try {
        const clicks = await deps.eventsByIp(attribution.buyerIpHash, { since: isoDaysAgo(SELF_CLICK_DAYS), limit: 100 });
        // El clic que originó la atribución (mismo visitante) no cuenta: es el de la compradora.
        ownClickIps = clicks.filter((e) => e.slug === seller.slug && e.visitorId !== attribution.visitorId).map((e) => e.ipHash);
      } catch (error) {
        console.error("[sellers] no se pudo revisar la autoventa por IP:", error instanceof Error ? error.message : error);
      }
    }
    const selfPurchase = isSelfPurchase({
      buyerEmail: order.customer.email,
      sellerEmail: seller.email,
      buyerIpHash: attribution.buyerIpHash,
      sellerClickIpHashes: ownClickIps,
    });

    const draft = buildCommission({
      order,
      sellerSlug: seller.slug,
      sellerEmail: seller.email,
      rate: settings.rate,
      attribution: publicAttribution(attribution),
      selfPurchase,
      now: new Date(deps.now()).toISOString(),
    });
    const { commission, created } = await deps.createCommission(draft);
    if (!created) return commission; // otro proceso (reintento de Transbank) ya la creó y avisó
    if (commission.status === "void" || commission.amount <= 0) return commission;

    // Si el pedido ya está más adelante (creación tardía), alinear el estado.
    const target = commissionStatusForOrder(order.status);
    if (target === "available") {
      const updated = (await deps.setCommissionStatusForOrder(order.orderNumber, "available", {}, "system")) ?? commission;
      await sendSafely("seller_commission_available", seller.email, { name: seller.name, amount: updated.amount });
      return updated;
    }
    if (target === "void") {
      return (await deps.setCommissionStatusForOrder(order.orderNumber, "void", { voidReason: "Pedido anulado o devuelto." }, "system")) ?? commission;
    }
    await sendSafely("seller_sale", seller.email, {
      name: seller.name,
      amount: commission.amount,
      base: commission.base,
      ratePercent: Math.round(commission.rate * 10_000) / 100,
      items: order.lines.reduce((n, l) => n + l.quantity, 0),
    });
    return commission;
  }

  /**
   * Cambio de estado del pedido. `delivered`: la comisión `pending` pasa a `available` y la vendedora recibe el aviso.
   * `cancelled`/`refunded`/`payment_failed`: pasa a `void`; si ya estaba `paid` (retirada) no se toca y queda un
   * aviso en la auditoría para que el equipo lo revise.
   */
  async function onOrderStatus(order: Order, status: OrderStatus = order.status): Promise<Commission | null> {
    if (!order.attribution?.sellerSlug) return null;
    const current = await deps.getCommission(commissionId(order.orderNumber));
    if (!current) {
      // Pedido entregado cuyo pago nunca generó comisión (p. ej. falló el gancho): se crea ahora.
      if (status === "delivered") return onOrderPaid({ ...order, status });
      return null;
    }

    if (status === "delivered") {
      if (current.status !== "pending") return current;
      const updated = await deps.setCommissionStatusForOrder(order.orderNumber, "available", {}, "system");
      if (updated && updated.status === "available" && updated.amount > 0) {
        const wallet = await deps.walletFor(updated.sellerSlug).catch(() => undefined);
        const seller = await deps.getSellerBySlug(updated.sellerSlug);
        await sendSafely("seller_commission_available", updated.sellerEmail, {
          name: seller?.name,
          amount: updated.amount,
          available: wallet?.available,
        });
      }
      return updated;
    }

    if (status === "cancelled" || status === "refunded" || status === "payment_failed") {
      if (current.status === "void") return current;
      if (current.status === "paid") {
        await deps.audit("system", "seller.commission.void_after_payout", "commission", current.id, {
          orderNumber: order.orderNumber,
          orderStatus: status,
          amount: current.amount,
          withdrawalId: current.withdrawalId,
          note: "La comisión ya se pagó en un retiro; no se modificó. Revisar con la vendedora.",
        });
        return current;
      }
      const wasAvailable = current.status === "available";
      const reason = status === "refunded" ? "Pedido reembolsado." : status === "cancelled" ? "Pedido cancelado." : "El pago del pedido falló.";
      const updated = await deps.setCommissionStatusForOrder(order.orderNumber, "void", { voidReason: reason }, "system");
      if (wasAvailable) {
        // Un retiro ya solicitado puede haber quedado por encima del saldo real.
        const wallet = await deps.walletFor(current.sellerSlug).catch(() => undefined);
        if (wallet && wallet.requested > 0 && wallet.available === 0) {
          await deps.audit("system", "seller.withdrawal.over_committed", "commission", current.id, {
            orderNumber: order.orderNumber,
            requested: wallet.requested,
            note: "Se anuló una comisión disponible mientras hay un retiro solicitado. Revisar antes de transferir.",
          });
        }
      }
      return updated;
    }
    return current;
  }

  return { recordClick, resolveAttribution, onOrderPaid, onOrderStatus };
}

/* ——— Dependencias reales ——— */

let realEngine: AttributionEngine | undefined;

async function engine(): Promise<AttributionEngine> {
  if (realEngine) return realEngine;
  const [sellers, ledger, auditMod] = await Promise.all([import("../repos/sellers"), import("../repos/seller-ledger"), import("../repos/audit")]);
  realEngine = createAttributionEngine({
    now: () => Date.now(),
    salt: `cs-sellers:${serverEnv.sessionSecret || "dev"}`,
    newVisitorId: () => randomBytes(12).toString("base64url"),
    getSellerBySlug: sellers.getSellerBySlug,
    getProgramSettings: sellers.getProgramSettings,
    recordSellerEvent: ledger.recordSellerEvent,
    listSellerEvents: ledger.listSellerEvents,
    eventsByIp: ledger.eventsByIp,
    getCommission: ledger.getCommission,
    createCommission: ledger.createCommission,
    setCommissionStatusForOrder: ledger.setCommissionStatusForOrder,
    walletFor: ledger.walletFor,
    audit: (actor, action, entity, id, meta) => auditMod.audit.log(actor, action, entity, id, meta),
    sendMail: async (kind, to, data) => {
      const { sendMail } = await import("@/server/mail");
      return sendMail(kind, to, data);
    },
  });
  return realEngine;
}

export async function recordClick(input: ClickInput): Promise<ClickResult> {
  return (await engine()).recordClick(input);
}

export async function resolveAttribution(input: ResolveInput): Promise<Attribution | null> {
  return (await engine()).resolveAttribution(input);
}

export async function onOrderPaid(order: Order): Promise<Commission | null> {
  return (await engine()).onOrderPaid(order);
}

export async function onOrderStatus(order: Order, status?: OrderStatus): Promise<Commission | null> {
  return (await engine()).onOrderStatus(order, status);
}

/** Huella de una IP con la sal del módulo (para pruebas y diagnóstico). */
export const sellerIpHash = (ip: string) => hashIp(cleanIp(ip), `cs-sellers:${serverEnv.sessionSecret || "dev"}`);
