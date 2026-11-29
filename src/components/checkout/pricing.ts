/**
 * Cotización del pedido: precios, descuento y envío.
 *
 * Isomórfico y sin estado: el resumen del checkout lo usa en el cliente para
 * mostrar totales al instante y la Server Action `placeOrder` lo vuelve a
 * ejecutar en el servidor con los precios del catálogo (nunca los del cliente).
 */
import { COLLECT_CARRIER, COLLECT_LABEL } from "@/lib/shipping-collect";
import type { ProductPromo, PublicCampaign } from "@/lib/campaign";
import { getMaterial, getProductBySlug, optionStock, type Product } from "@/lib/catalog";
import { METROPOLITAN_REGION } from "@/lib/chile";
import { commerce } from "@/lib/site";
import { rateDescription } from "@/components/checkout/shipping-copy";
import type { CarrierRate } from "@/server/types";
import { lineId, MAX_QUANTITY } from "@/stores/cart";

export type ShippingMethodId = (typeof commerce.shippingMethods)[number]["id"];
export type PaymentMethodId = (typeof commerce.paymentMethods)[number]["id"];

export const shippingMethodIds = commerce.shippingMethods.map((method) => method.id) as [
  ShippingMethodId,
  ...ShippingMethodId[],
];
export const paymentMethodIds = commerce.paymentMethods.map((method) => method.id) as [
  PaymentMethodId,
  ...PaymentMethodId[],
];

/**
 * Qué medios de pago se ofrecen NO se decide aquí: lo decide el servidor según su entorno
 * (`@/server/payments/offered`: Mercado Pago solo con credenciales, Webpay solo si puede cobrar de verdad), llega al
 * cliente por el `CatalogProvider` (`useOfferedPayments`) y `placeOrder` rechaza cualquier medio que no esté ofrecido.
 */
export type PaymentMethod = (typeof commerce.paymentMethods)[number];

/** Los medios de `ids` con su nombre y descripción, en el orden en que los entrega el servidor. */
export function paymentMethodsFor(ids: readonly string[]): PaymentMethod[] {
  return ids.flatMap((id) => commerce.paymentMethods.find((method) => method.id === id) ?? []);
}

export type OrderItemInput = { slug: string; option?: string; quantity: number };

export type PricedLine = {
  id: string;
  slug: string;
  name: string;
  material: string;
  option?: string;
  optionName?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** Precio de lista por unidad cuando una campaña rebaja la línea (`unitPrice` ya es el rebajado). */
  listPrice?: number;
  promo?: ProductPromo;
};

export type ShippingQuote = {
  /** Id del método fijo de respaldo o `carrier:serviceCode` de una tarifa de transportista. */
  id: string;
  name: string;
  description: string;
  /** Precio de lista del método. */
  basePrice: number;
  /** Precio final para este pedido (0 si aplica envío gratis). */
  price: number;
  free: boolean;
  available: boolean;
  hint?: string;
  /** Envío por pagar: no tiene monto, lo paga al recibir. */
  carrier?: "por_pagar";
};

export type AppliedDiscount = { code: string; /** 0 si es de monto fijo. */ percent: number; label: string; amount: number };

export type OrderQuote = {
  lines: PricedLine[];
  /** Mensajes para líneas que no se pudieron cotizar (producto u opción inexistente, sin stock). */
  problems: string[];
  count: number;
  subtotal: number;
  /** Ahorro de la campaña vigente, ya incluido en `subtotal` (lista − rebajado, por todas las unidades). */
  savings: number;
  /** Nombre de la campaña que produjo el ahorro («Black Friday»). */
  savingsLabel?: string;
  /** Parte del subtotal sobre la que puede actuar un código de descuento (0 si toda la bolsa va rebajada por una campaña que no se combina con códigos). */
  codeSubtotal: number;
  discount: AppliedDiscount | null;
  shippingOptions: ShippingQuote[];
  shipping: ShippingQuote | null;
  total: number;
};

/** Pedido confirmado, tal como lo devuelve el servidor y se guarda en la sesión. */
export type PlacedOrder = {
  number: string;
  createdAt: string;
  customer: { firstName: string; lastName: string; email: string; phone: string; rut?: string };
  delivery: { region: string; comuna: string; address: string; apartment?: string; notes?: string };
  shipping: { id: ShippingMethodId; name: string; description: string; price: number };
  payment: { id: PaymentMethodId; name: string; description: string };
  lines: PricedLine[];
  count: number;
  subtotal: number;
  discount: AppliedDiscount | null;
  total: number;
  giftMessage?: string;
  newsletter: boolean;
};

/** Normaliza y busca un código de descuento. `null` si no existe. */
export type DiscountInfo = { code: string; kind: "percent" | "fixed"; value: number; label: string };

export function findDiscount(code: string | undefined, info?: DiscountInfo | null) {
  const normalized = code?.trim().toUpperCase() ?? "";
  if (!normalized) return null;
  if (Object.hasOwn(commerce.discountCodes, normalized)) {
    const entry = commerce.discountCodes[normalized];
    return { code: normalized, kind: "percent" as const, value: entry.percent, percent: entry.percent, label: entry.label };
  }
  // Código creado en el admin: ya lo validó el servidor al aplicarlo.
  if (info && info.code === normalized) {
    return { code: normalized, kind: info.kind, value: info.value, percent: info.kind === "percent" ? info.value : 0, label: info.label };
  }
  return null;
}

/** Métodos de envío con su precio final y disponibilidad según subtotal y región. */
export function shippingOptions(subtotal: number, regionId: string | undefined): ShippingQuote[] {
  return commerce.shippingMethods.map((method) => {
    const free = method.freeEligible && subtotal >= commerce.freeShippingThreshold;
    const regional = method.id === "express";
    const available = !regional || !regionId || regionId === METROPOLITAN_REGION;
    return {
      id: method.id,
      name: method.name,
      description: method.description,
      basePrice: method.price,
      price: free ? 0 : method.price,
      free: free || (method.price as number) === 0,
      available,
      hint: regional && !available ? "Disponible solo en la Región Metropolitana" : undefined,
    };
  });
}

/** Tarifa de transportista (ya firmada por el servidor) como línea de envío del resumen. */
export function shippingFromRate(rate: CarrierRate): ShippingQuote {
  return {
    id: `${rate.carrier}:${rate.serviceCode}`,
    name: rate.serviceName,
    description: rateDescription(rate),
    basePrice: rate.basePrice ?? rate.price,
    price: rate.price,
    free: rate.price === 0,
    available: true,
  };
}

/** Cotiza el pedido contra el catálogo vigente. */
export function quoteOrder({
  products,
  items,
  discountCode,
  discountInfo,
  shippingId,
  shippingRate,
  regionId,
  campaign,
  collect = false,
}: {
  /** Envío por pagar: el despacho no se suma (lo paga al recibir, al courier). */
  collect?: boolean;
  /** Campaña de precios vigente (del `CatalogProvider`); decide si los códigos se suman a las líneas rebajadas. */
  campaign?: PublicCampaign | null;
  /** Catálogo vigente (del `CatalogProvider`). */
  products: readonly Product[];
  items: OrderItemInput[];
  discountCode?: string;
  discountInfo?: DiscountInfo | null;
  shippingId?: string;
  /** Tarifa de transportista elegida; tiene prioridad sobre `shippingId`. */
  shippingRate?: CarrierRate | null;
  regionId?: string;
}): OrderQuote {
  const merged = new Map<string, OrderItemInput>();
  for (const item of items) {
    const id = lineId(item.slug, item.option);
    const previous = merged.get(id);
    merged.set(id, { ...item, quantity: (previous?.quantity ?? 0) + item.quantity });
  }

  const lines: PricedLine[] = [];
  const problems: string[] = [];

  for (const [id, item] of merged) {
    const product = getProductBySlug(products, item.slug);
    if (!product) {
      problems.push("Una de las joyas de tu bolsa ya no está disponible. Revisa tu bolsa e inténtalo de nuevo.");
      continue;
    }
    const option = product.option;
    if (option ? !item.option || !option.values.includes(item.option) : item.option) {
      problems.push(`Elige nuevamente la opción de ${product.name}.`);
      continue;
    }
    const limit = Math.min(MAX_QUANTITY, optionStock(product, item.option));
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > limit) {
      problems.push(`Puedes llevar hasta ${limit} unidades de ${product.name}.`);
      continue;
    }
    lines.push({
      id,
      slug: product.slug,
      name: product.name,
      material: getMaterial(product.material)?.short ?? "",
      option: option ? item.option : undefined,
      optionName: option?.name,
      quantity: item.quantity,
      unitPrice: product.price,
      lineTotal: product.price * item.quantity,
      ...(product.promo && product.compareAtPrice && product.compareAtPrice > product.price
        ? { listPrice: product.compareAtPrice, promo: product.promo }
        : {}),
    });
  }

  const count = lines.reduce((total, line) => total + line.quantity, 0);
  const subtotal = lines.reduce((total, line) => total + line.lineTotal, 0);
  const savings = lines.reduce((total, line) => total + (line.listPrice ? (line.listPrice - line.unitPrice) * line.quantity : 0), 0);
  // Los códigos no se suman a las líneas que la campaña ya rebajó (misma regla que `codeEligibleSubtotal` en el servidor).
  const codeSubtotal =
    campaign && !campaign.combinableWithCodes
      ? lines.reduce((total, line) => total + (line.promo ? 0 : line.lineTotal), 0)
      : subtotal;

  const found = findDiscount(discountCode, discountInfo);
  const discount =
    found && codeSubtotal > 0
      ? {
          code: found.code,
          percent: found.percent,
          label: found.label,
          amount: Math.min(codeSubtotal, found.kind === "percent" ? Math.round((codeSubtotal * found.value) / 100) : found.value),
        }
      : null;

  const options = shippingOptions(subtotal, regionId);
  const shipping: ShippingQuote | null = collect
    ? { id: COLLECT_CARRIER, name: COLLECT_LABEL, description: "Lo pagas al recibir, directamente al courier.", basePrice: 0, price: 0, free: false, available: true, carrier: COLLECT_CARRIER }
    : shippingRate
      ? shippingFromRate(shippingRate)
      : (options.find((option) => option.id === shippingId) ?? null);
  const shippingCost = shipping?.available ? shipping.price : 0;

  return {
    lines,
    problems,
    count,
    subtotal,
    savings,
    ...(savings > 0 ? { savingsLabel: lines.find((line) => line.promo)?.promo?.name } : {}),
    codeSubtotal,
    discount,
    shippingOptions: options,
    shipping,
    total: Math.max(0, subtotal - (discount?.amount ?? 0) + shippingCost),
  };
}
