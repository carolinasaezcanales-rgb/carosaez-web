/**
 * Cotización AUTORITATIVA del pedido en el servidor. Los precios, el stock, el descuento y el envío
 * se resuelven aquí contra el repositorio; del cliente solo se aceptan slug, opción y cantidad.
 */
import { activeCampaign, CHARGE_GRACE_MS } from "@/lib/campaign";
import { commerce } from "@/lib/site";
import { chargePrice } from "@/server/campaign";
import { lineId, MAX_QUANTITY } from "@/stores/cart";
import { getProduct } from "@/server/repos/products";
import { getSettings } from "@/server/repos/settings";
import { getCustomer } from "@/server/repos/customers";
import { validateDiscount } from "@/server/repos/discounts";
import { DEFAULT_UNIT_GRAMS, verifyRate } from "@/server/shipping";
import { COLLECT_CARRIER, collectFieldErrors, collectServiceName, isCollectCourier, type ShippingCollect } from "@/lib/shipping-collect";
import type { CheckoutData } from "@/components/checkout/schema";
import type { CarrierRate, Order, OrderLine, Shipment } from "@/server/types";

export type ServerQuote = {
  lines: OrderLine[];
  subtotal: number;
  discount?: Order["discount"];
  shipment: Shipment;
  shippingPrice: number;
  total: number;
};

export type QuoteFailure = { message: string; field?: "items" | "discountCode" | "shipping" | "payment" };

type Fail = { ok: false } & QuoteFailure;

/** Líneas con precio y stock vigentes del repositorio (se fusionan duplicados). */
export async function priceLines(
  items: { slug: string; option?: string; quantity: number }[],
): Promise<{ ok: true; lines: OrderLine[]; subtotal: number; weightGrams: number } | Fail> {
  const merged = new Map<string, { slug: string; option?: string; quantity: number }>();
  for (const item of items) {
    const id = lineId(item.slug, item.option);
    const prev = merged.get(id);
    merged.set(id, { slug: item.slug, option: item.option, quantity: (prev?.quantity ?? 0) + item.quantity });
  }

  const lines: OrderLine[] = [];
  let weightGrams = 0;
  for (const item of merged.values()) {
    const product = await getProduct(item.slug);
    if (!product || product.status !== "active") {
      return { ok: false, field: "items", message: "Una de las joyas de tu bolsa ya no está disponible. Revisa tu bolsa e inténtalo de nuevo." };
    }
    const opt = product.option;
    if (opt ? !item.option || !opt.values.includes(item.option) : item.option) {
      return { ok: false, field: "items", message: `Elige nuevamente la opción de ${product.name}.` };
    }
    const stock = product.stockByOption[opt ? item.option! : "_"] ?? 0;
    const limit = Math.min(MAX_QUANTITY, stock);
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > limit) {
      return {
        ok: false,
        field: "items",
        message: limit <= 0 ? `${product.name} está agotada por ahora.` : `Puedes llevar hasta ${limit} unidades de ${product.name}.`,
      };
    }
    if (!Number.isSafeInteger(product.price) || product.price < 0) {
      return { ok: false, field: "items", message: "No pudimos cotizar tu pedido. Inténtalo de nuevo." };
    }
    weightGrams += (product.weightGrams > 0 ? product.weightGrams : DEFAULT_UNIT_GRAMS) * item.quantity;
    // Con campaña vigente se cobra el precio rebajado (la misma regla que muestra la vitrina).
    const { unitPrice, promo } = chargePrice(product);
    lines.push({
      slug: product.slug,
      name: product.name,
      option: opt ? item.option : undefined,
      unitPrice,
      quantity: item.quantity,
      lineTotal: unitPrice * item.quantity,
      image: product.images[0],
      ...(promo ? { listPrice: promo.listPrice, promo: { campaign: promo.campaign, percent: promo.percent } } : {}),
    });
  }
  if (lines.length === 0) return { ok: false, field: "items", message: "Tu bolsa está vacía." };
  return { ok: true, lines, subtotal: lines.reduce((total, line) => total + line.lineTotal, 0), weightGrams };
}

/**
 * Parte del subtotal sobre la que puede actuar un código: con una campaña que no se combina con códigos,
 * solo las líneas que la campaña no rebajó.
 */
export function codeEligibleSubtotal(lines: OrderLine[]): { amount: number; campaign: string | null } {
  const campaign = activeCampaign(Date.now(), CHARGE_GRACE_MS);
  if (!campaign || campaign.combinableWithCodes) {
    return { amount: lines.reduce((total, line) => total + line.lineTotal, 0), campaign: null };
  }
  const hasPromo = lines.some((line) => line.promo);
  return {
    amount: lines.reduce((total, line) => total + (line.promo ? 0 : line.lineTotal), 0),
    campaign: hasPromo ? campaign.name : null,
  };
}

/**
 * Descuento validado contra la tabla de descuentos (vigencia, usos, mínimo). `subtotal` es la parte del pedido
 * sobre la que actúa el código (ver `codeEligibleSubtotal`); `campaignName` va cuando hay líneas rebajadas por
 * una campaña que no se combina con códigos.
 */
// El monto del código se calcula sobre `subtotal` (la parte no rebajada), nunca sobre el pedido completo.
export async function priceDiscount(
  code: string | undefined,
  subtotal: number,
  email?: string,
  campaignName?: string | null,
): Promise<{ ok: true; discount?: Order["discount"] } | Fail> {
  if (!code) return { ok: true };
  // Todo el pedido ya va rebajado por la campaña: el código no tiene sobre qué actuar y se ignora (el resumen
  // del checkout tampoco lo muestra), en vez de frenar la compra con un error.
  if (campaignName && subtotal <= 0) return { ok: true };
  const result = await validateDiscount(code, subtotal);
  if (!result.ok) return { ok: false, field: "discountCode", message: result.message ?? "Este código no es válido." };
  // Códigos de bienvenida: solo para quien aún no ha comprado (se mira la ficha del correo del pedido).
  if (result.discount.firstPurchaseOnly && email) {
    const customer = await getCustomer(email).catch(() => null);
    if ((customer?.ordersCount ?? 0) > 0) {
      return { ok: false, field: "discountCode", message: "Este código es solo para tu primera compra." };
    }
  }
  return {
    ok: true,
    discount: {
      code: result.discount.code,
      percent: result.discount.kind === "percent" ? result.discount.value : undefined,
      amount: Math.min(subtotal, Math.round(result.amount)),
    },
  };
}

export async function priceOrder(data: CheckoutData): Promise<{ ok: true; quote: ServerQuote } | Fail> {
  const priced = await priceLines(data.items);
  if (!priced.ok) return priced;
  const { lines, subtotal, weightGrams } = priced;

  const eligible = codeEligibleSubtotal(lines);
  const disc = await priceDiscount(data.discountCode, eligible.amount, data.email, eligible.campaign);
  if (!disc.ok) return disc;
  const discount = disc.discount;

  // Envío: tarifa de transportista verificada (HMAC) o método fijo de respaldo.
  const settings = await getSettings();
  let shipment: Shipment;
  if (data.shippingPayment === "por_pagar") {
    // Por pagar: la clienta paga el despacho al recibir, al courier. No se cobra nada en la tienda.
    const problem = Object.values(collectFieldErrors(data))[0];
    const mode = data.collectMode;
    if (problem || (mode !== "domicilio" && mode !== "sucursal")) {
      return { ok: false, field: "shipping", message: problem ?? "Elige si lo recibes en tu domicilio o lo retiras en una sucursal." };
    }
    if (!isCollectCourier(data.collectCourier)) return { ok: false, field: "shipping", message: "Elige el courier." };
    let collect: ShippingCollect = { mode, courier: data.collectCourier };
    if (mode === "sucursal") {
      const located = typeof data.collectBranchLat === "number" && typeof data.collectBranchLng === "number";
      collect = {
        ...collect,
        branch: (data.collectBranch ?? "").trim(),
        ...(data.collectBranchId ? { branchId: data.collectBranchId } : {}),
        ...(located ? { lat: data.collectBranchLat as number, lng: data.collectBranchLng as number } : {}),
      };
    }
    shipment = {
      carrier: COLLECT_CARRIER,
      serviceCode: `por_pagar_${mode}_${collect.courier}`,
      serviceName: collectServiceName(collect),
      price: 0,
      collect,
    };
  } else if (typeof data.shipping === "object") {
    const rate: CarrierRate = {
      carrier: data.shipping.carrier,
      serviceCode: data.shipping.serviceCode,
      serviceName: data.shipping.serviceName ?? data.shipping.serviceCode,
      price: data.shipping.price,
      etaDays: data.shipping.etaDays,
      live: data.shipping.live ?? false,
      token: data.shipping.token,
    };
    const valid = await verifyRate(rate, { region: data.region, comuna: data.comuna, subtotal, weightGrams });
    if (!valid) {
      return { ok: false, field: "shipping", message: "La tarifa de envío ya no es válida. Elige nuevamente cómo recibir tu pedido." };
    }
    shipment = { carrier: rate.carrier, serviceCode: rate.serviceCode, serviceName: rate.serviceName, price: rate.price };
  } else {
    const method = commerce.shippingMethods.find((m) => m.id === data.shipping);
    if (!method) return { ok: false, field: "shipping", message: "Elige cómo quieres recibir tu pedido." };
    if (method.id === "express" && data.region !== "RM") {
      return { ok: false, field: "shipping", message: "El envío express solo está disponible en la Región Metropolitana." };
    }
    const free = method.freeEligible && subtotal >= settings.freeShippingThreshold;
    shipment = {
      carrier: "propio",
      serviceCode: method.id,
      serviceName: method.name,
      price: free ? 0 : method.price,
    };
  }

  const total = Math.max(0, subtotal - (discount?.amount ?? 0) + shipment.price);
  return { ok: true, quote: { lines, subtotal, discount, shipment, shippingPrice: shipment.price, total } };
}
