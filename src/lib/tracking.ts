/**
 * Medición de terceros (Google Analytics 4 y Meta Pixel). Se activa solo si hay IDs configurados y la persona aceptó
 * las cookies de medición; sin IDs no se carga nada ni se muestra el aviso.
 * Los IDs se leen en el build (variables NEXT_PUBLIC_* del entorno / SSM /carosaez/prod).
 */
/**
 * GA4 de la tienda (propiedad G-8TBSHMFJF2, la misma del hosting antiguo). Kilby no entrega variables propias a la
 * construcción (solo las del plan de build), así que va por defecto en los builds de producción; `NEXT_PUBLIC_GA_ID=`
 * vacío la apaga. En desarrollo no se carga.
 */
const GA_DEFAULT = process.env.NODE_ENV === "production" ? "G-8TBSHMFJF2" : "";

export const tracking = {
  gaId: (process.env.NEXT_PUBLIC_GA_ID ?? GA_DEFAULT).trim(),
  pixelId: process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "",
  googleVerification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ?? "",
  bingVerification: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ?? "",
} as const;

export const trackingEnabled = Boolean(tracking.gaId || tracking.pixelId);

export const CONSENT_KEY = "cs-consent-v1";
export type Consent = "all" | "essential" | null;

/** `id` = identificador del catálogo (el mismo del feed de Google/Meta); si falta se usa el slug. */
export type TrackItem = { slug: string; id?: string; name: string; price: number; quantity?: number; option?: string; category?: string };

/**
 * Identificador de la joya en el feed de Merchant Center / Catálogo de Meta (`item_group_id`: sirve para todas sus
 * variantes). Debe ser el mismo que reciben GA4 y el Pixel para que los anuncios dinámicos reconozcan el producto.
 */
export const merchantId = (product: { id: string; sku?: string }) => product.sku ?? product.id.toUpperCase();
export type TrackEvent = "view_item" | "add_to_cart" | "begin_checkout" | "purchase";

type Win = Window & {
  gtag?: (...args: unknown[]) => void;
  fbq?: (...args: unknown[]) => void;
};

const META_EVENT: Record<TrackEvent, string> = {
  view_item: "ViewContent",
  add_to_cart: "AddToCart",
  begin_checkout: "InitiateCheckout",
  purchase: "Purchase",
};

/**
 * Envía un evento de comercio a GA4 y a Meta (los que estén cargados). Si no hay consentimiento, no pasa nada.
 * `orderNumber` solo en `purchase`: sirve de transaction_id (GA4) y de eventID (deduplicación con la API de Conversiones).
 */
export function track(event: TrackEvent, items: TrackItem[], extra: { value?: number; orderNumber?: string } = {}) {
  if (typeof window === "undefined" || !items.length) return;
  const w = window as Win;
  const value = extra.value ?? items.reduce((sum, item) => sum + item.price * (item.quantity ?? 1), 0);
  try {
    w.gtag?.("event", event, {
      currency: "CLP",
      value,
      ...(extra.orderNumber ? { transaction_id: extra.orderNumber } : {}),
      items: items.map((item) => ({
        item_id: item.id ?? item.slug,
        item_name: item.name,
        price: item.price,
        quantity: item.quantity ?? 1,
        ...(item.option ? { item_variant: item.option } : {}),
        ...(item.category ? { item_category: item.category } : {}),
      })),
    });
    w.fbq?.(
      "track",
      META_EVENT[event],
      {
        currency: "CLP",
        value,
        // "product_group": los ids son los de `item_group_id` del feed (cubren todas las variantes de la joya).
        content_type: "product_group",
        content_ids: items.map((item) => item.id ?? item.slug),
        contents: items.map((item) => ({ id: item.id ?? item.slug, quantity: item.quantity ?? 1, item_price: item.price })),
        num_items: items.reduce((sum, item) => sum + (item.quantity ?? 1), 0),
      },
      extra.orderNumber ? { eventID: extra.orderNumber } : undefined,
    );
  } catch {
    /* la medición nunca debe romper la tienda */
  }
}
