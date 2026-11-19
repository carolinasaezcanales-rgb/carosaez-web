/**
 * Reglas puras del programa de vendedoras (sin AWS, sin Next): comisiones, monedero, retiros, autoventa
 * y utilidades de privacidad (IP, dispositivo). Testeable con `node` solo: scripts/verify-sellers.mts.
 * Contrato: docs/contrato-revendedoras-luma-analitica.md §2.1.
 */
import { createHash } from "node:crypto";
import { cleanRut, isValidRut } from "@/lib/chile";
import { formatPrice } from "@/lib/format";
import type {
  Attribution,
  Commission,
  CommissionStatus,
  Order,
  OrderStatus,
  SellerBankAccount,
  SellerEvent,
  SellerProgramSettings,
  Withdrawal,
} from "../types";

/* ——— Valores por defecto ——— */

export const DEFAULT_RATE = 0.05;
export const DEFAULT_MIN_WITHDRAWAL = 5000;
export const DEFAULT_COOKIE_DAYS = 30;
export const MAX_BANK_ACCOUNTS = 3;
/** Ventana de respaldo por IP y de detección de autoventa (días). */
export const IP_MATCH_DAYS = 7;
/** Vigencia de un clic guardado (días); coincide con el TTL de la tabla `seller-events`. */
export const EVENT_TTL_DAYS = 400;

/* ——— Comisión ——— */

/** Monto = `Math.floor(base * rate)`. Tolera el error de coma flotante (39990 * 0.05 = 1999.5000000000002). */
export function commissionAmount(base: number, rate: number): number {
  if (!Number.isFinite(base) || !Number.isFinite(rate) || base <= 0 || rate <= 0) return 0;
  // Redondea a 6 decimales antes del floor para que 0.1 * 3 o similares no pierdan un peso.
  return Math.floor(Math.round(base * rate * 1e6) / 1e6);
}

/**
 * Base de la comisión: suma de las líneas de productos DESPUÉS de descuentos y SIN envío.
 * Si el pedido trae descuento, se resta del subtotal de líneas (nunca queda bajo cero).
 */
export function commissionBase(order: Pick<Order, "lines" | "subtotal" | "discount">): number {
  const linesTotal = (order.lines ?? []).reduce((sum, line) => sum + (Number.isFinite(line.lineTotal) ? line.lineTotal : line.unitPrice * line.quantity), 0);
  const gross = linesTotal > 0 ? linesTotal : order.subtotal ?? 0;
  const discount = order.discount?.amount ?? 0;
  return Math.max(0, Math.round(gross - (Number.isFinite(discount) ? discount : 0)));
}

/** Estado de la comisión según el estado del pedido (contrato §2.1). `null` = todavía no hay venta válida. */
export function commissionStatusForOrder(status: OrderStatus): CommissionStatus | null {
  switch (status) {
    case "paid":
    case "preparing":
    case "shipped":
      return "pending";
    case "delivered":
      return "available";
    case "cancelled":
    case "refunded":
      return "void";
    default:
      return null; // pending_payment, payment_failed
  }
}

export const commissionId = (orderNumber: string) => `COM-${orderNumber}`;

export type CommissionDraftInput = {
  order: Pick<Order, "orderNumber" | "lines" | "subtotal" | "discount" | "attribution">;
  sellerSlug: string;
  sellerEmail: string;
  rate: number;
  attribution: Attribution;
  /** Si la venta es autoventa, la comisión nace `void` con `flag: "autoventa"`. */
  selfPurchase?: boolean;
  /** ISO de creación (inyectado para poder probar sin reloj). */
  now: string;
};

/** Arma el registro de comisión para un pedido pagado. Nace `pending` (o `void` si es autoventa). */
export function buildCommission(input: CommissionDraftInput): Commission {
  const base = commissionBase(input.order);
  const self = Boolean(input.selfPurchase);
  return {
    id: commissionId(input.order.orderNumber),
    orderNumber: input.order.orderNumber,
    sellerSlug: input.sellerSlug,
    sellerEmail: input.sellerEmail,
    base,
    rate: input.rate,
    amount: self ? 0 : commissionAmount(base, input.rate),
    status: self ? "void" : "pending",
    ...(self ? { flag: "autoventa" as const, voidReason: "Autoventa: la compradora es la misma vendedora." } : {}),
    attribution: input.attribution,
    createdAt: input.now,
  };
}

/* ——— Monedero ——— */

export type Wallet = {
  /** Comisiones de ventas pagadas pero aún no entregadas ("saldo por abonar"). */
  pending: number;
  /** Lo que puede retirar hoy: comisiones liberadas menos retiros ya solicitados o pagados. */
  available: number;
  /** Retiros solicitados, en espera de transferencia. */
  requested: number;
  /** Retiros ya transferidos. */
  withdrawn: number;
  /** Total ganado en el programa (pendiente + disponible + pagado), sin anuladas. */
  lifetime: number;
  /** true si tiene al menos una comisión `available` o `paid` (una venta real entregada). */
  hasReleased: boolean;
};

const sum = (values: number[]) => values.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);

/**
 * Calcula el monedero. Disponible = comisiones liberadas (`available` + `paid`) − retiros (`requested` + `paid`).
 * Es equivalente a "Σ available − Σ requested" del contrato, pero no se desfasa si al pagar un retiro las
 * comisiones marcadas como pagadas cubren un poco más que el monto transferido.
 */
export function walletFrom(commissions: Pick<Commission, "amount" | "status">[], withdrawals: Pick<Withdrawal, "amount" | "status">[]): Wallet {
  const by = (status: CommissionStatus) => sum(commissions.filter((c) => c.status === status).map((c) => c.amount));
  const pending = by("pending");
  const availableC = by("available");
  const paidC = by("paid");
  const requested = sum(withdrawals.filter((w) => w.status === "requested").map((w) => w.amount));
  const withdrawn = sum(withdrawals.filter((w) => w.status === "paid").map((w) => w.amount));
  return {
    pending,
    available: Math.max(0, availableC + paidC - requested - withdrawn),
    requested,
    withdrawn,
    lifetime: pending + availableC + paidC,
    hasReleased: commissions.some((c) => (c.status === "available" || c.status === "paid") && c.amount > 0),
  };
}

export type WithdrawalCheck =
  | { ok: true }
  | { ok: false; code: "disabled" | "invalid_amount" | "no_released_sale" | "below_minimum" | "above_available"; message: string };

/** Valida un retiro. Los mensajes están pensados para mostrarse tal cual a la vendedora. */
export function canWithdraw(wallet: Wallet, amount: number, settings: Pick<SellerProgramSettings, "enabled" | "minWithdrawal">): WithdrawalCheck {
  if (!settings.enabled) {
    return { ok: false, code: "disabled", message: "Los retiros están en pausa por ahora. Escríbenos por WhatsApp y te ayudamos." };
  }
  if (!Number.isInteger(amount) || amount <= 0) {
    return { ok: false, code: "invalid_amount", message: "Escribe cuánto quieres retirar, solo con números. Por ejemplo: 5000." };
  }
  if (!wallet.hasReleased) {
    return {
      ok: false,
      code: "no_released_sale",
      message: "Aún no puedes retirar. Necesitas al menos una venta entregada: cuando tu clienta reciba su joya, tu comisión pasa a saldo disponible.",
    };
  }
  if (amount < settings.minWithdrawal) {
    return { ok: false, code: "below_minimum", message: `El monto mínimo para retirar es ${formatPrice(settings.minWithdrawal)}.` };
  }
  if (amount > wallet.available) {
    return {
      ok: false,
      code: "above_available",
      message: wallet.available > 0
        ? `Tu saldo disponible es ${formatPrice(wallet.available)}. Elige un monto igual o menor.`
        : "Hoy no tienes saldo disponible para retirar.",
    };
  }
  return { ok: true };
}

/* ——— Autoventa ——— */

export const normalizeEmail = (email: string | undefined | null) => String(email ?? "").trim().toLowerCase();

/**
 * Autoventa: el correo de la compradora es el de la vendedora, o la IP de la compradora coincide con la de un
 * clic propio reciente de la vendedora (`sellerClickIpHashes`: ipHash de sus clics de los últimos días).
 */
export function isSelfPurchase(input: {
  buyerEmail: string;
  sellerEmail: string;
  buyerIpHash?: string;
  sellerClickIpHashes?: readonly string[];
}): boolean {
  const buyer = normalizeEmail(input.buyerEmail);
  if (buyer && buyer === normalizeEmail(input.sellerEmail)) return true;
  if (input.buyerIpHash && input.sellerClickIpHashes?.includes(input.buyerIpHash)) return true;
  return false;
}

/* ——— Privacidad: IP, dispositivo ——— */

/** IPv4 "a.b.x.x"; IPv6 "xxxx:xxxx::x". Cualquier otra cosa devuelve "x.x.x.x". */
export function maskIp(ip: string | undefined | null): string {
  const value = String(ip ?? "").trim();
  const v4 = value.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (v4) return `${v4[1]}.${v4[2]}.x.x`;
  if (value.includes(":")) {
    const mapped = value.match(/::ffff:(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/i);
    if (mapped) return `${mapped[1]}.${mapped[2]}.x.x`;
    const groups = value.split(":").filter(Boolean);
    if (groups.length >= 2) return `${groups[0]}:${groups[1]}::x`;
  }
  return "x.x.x.x";
}

/** SHA-256 (hex, 32 caracteres) de `salt:ip`. No reversible sin la sal; nunca se guarda la IP completa. */
export function hashIp(ip: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${String(ip ?? "").trim()}`).digest("hex").slice(0, 32);
}

/** Huella corta del user agent (para el respaldo por IP + UA). */
export function hashUa(ua: string, salt = ""): string {
  return createHash("sha256").update(`${salt}:${String(ua ?? "").trim()}`).digest("hex").slice(0, 16);
}

/** Clasificación simple del dispositivo a partir del User-Agent. */
export function deviceFromUa(ua: string | undefined | null): SellerEvent["device"] {
  const value = String(ua ?? "");
  if (!value.trim()) return "bot";
  if (/bot|crawler|spider|slurp|facebookexternalhit|whatsapp|telegram|preview|headless|lighthouse|curl\/|wget|python-requests|go-http-client|monitor|uptime/i.test(value)) return "bot";
  if (/ipad|tablet|kindle|silk|playbook|(android(?!.*mobile))/i.test(value)) return "tablet";
  if (/mobi|iphone|ipod|android|windows phone|blackberry|opera mini/i.test(value)) return "mobile";
  return "desktop";
}

/* ——— Nombres y slugs ——— */

/** "María José González" → "maria-jose-gonzalez" (solo [a-z0-9-], máx. 36). Vacío → "vendedora". */
export function slugifyName(name: string): string {
  const slug = String(name ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ñ/g, "n")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36)
    .replace(/-+$/g, "");
  return slug || "vendedora";
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/* ——— Cuentas bancarias ——— */

export const BANK_ACCOUNT_TYPES = ["corriente", "vista", "ahorro", "rut"] as const;

export const cleanAccountNumber = (value: string) => String(value ?? "").replace(/[\s.-]/g, "");

/** Número de cuenta chileno: solo dígitos, 6 a 20. (La cuenta RUT usa el RUT sin DV.) */
export function isValidAccountNumber(value: string): boolean {
  return /^\d{6,20}$/.test(cleanAccountNumber(value));
}

export type BankAccountInput = Omit<SellerBankAccount, "id" | "isDefault"> & { isDefault?: boolean };

/** Devuelve el primer mensaje de error en español claro, o null si la cuenta es válida. */
export function validateBankAccount(input: BankAccountInput): string | null {
  if (!String(input.bank ?? "").trim()) return "Elige tu banco.";
  if (!BANK_ACCOUNT_TYPES.includes(input.accountType)) return "Elige el tipo de cuenta.";
  if (!isValidAccountNumber(input.accountNumber)) return "Revisa el número de cuenta: son solo números, entre 6 y 20.";
  if (String(input.holderName ?? "").trim().length < 3) return "Escribe el nombre completo de la titular de la cuenta.";
  if (!isValidRut(String(input.holderRut ?? ""))) return "Este RUT no es válido. ¿Lo revisas?";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(input.email ?? "").trim())) return "Revisa el correo: parece incompleto.";
  return null;
}

export { cleanRut, isValidRut };
