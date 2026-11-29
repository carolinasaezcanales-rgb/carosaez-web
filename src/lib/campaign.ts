/**
 * Campañas de precio con fecha (Black Friday…). Módulo isomórfico y puro: no lee el reloj, la hora
 * siempre llega como parámetro (`at`, milisegundos) para respetar las reglas de Cache Components.
 *
 * Cómo funciona:
 *  - Mientras la campaña está vigente, cada joya se vende a `campaignPrice(precio de lista, %)` y su precio
 *    de lista pasa a ser el precio «antes» (`compareAtPrice`). La rebaja se aplica sola: sin códigos.
 *  - La vitrina la aplica en `toProduct` (`@/lib/catalog-adapter`) y el servidor al cobrar en
 *    `chargePrice` (`@/server/campaign`). Ambos usan `priceInCampaign`, así nunca difieren.
 *  - Al terminar, la tienda vuelve sola a los precios de lista: no hay que tocar productos ni desplegar.
 *
 * Para cambiar una rebaja basta editar `percentBySlug`; para una campaña nueva, agregar otra entrada a
 * `campaigns` (no deben traslaparse: gana la primera vigente).
 */

export type Campaign = {
  id: string;
  /** Nombre visible («Black Friday»). */
  name: string;
  /** Vigencia [startsAt, endsAt) en ISO 8601 con la zona horaria de Chile. */
  startsAt: string;
  endsAt: string;
  /** Último día de la campaña tal como se le dice a la clienta. */
  endsLabel: string;
  /** Fechas para la letra chica. */
  periodLabel: string;
  /** Rebaja (%) por producto. */
  percentBySlug: Readonly<Record<string, number>>;
  /** Rebaja (%) de las joyas que no están en la lista (p. ej. una creada durante la campaña). */
  defaultPercent: number;
  /** false = los códigos de descuento no se suman a las joyas rebajadas por la campaña. */
  combinableWithCodes: boolean;
};

/** Lo que necesitan la barra superior, el banner y la bolsa (viaja al cliente). */
export type PublicCampaign = Pick<Campaign, "id" | "name" | "startsAt" | "endsAt" | "endsLabel" | "periodLabel" | "combinableWithCodes"> & {
  /** Mayor y menor rebaja de la campaña, para «hasta 30 %» y la letra chica. */
  maxPercent: number;
  minPercent: number;
};

/** Rebaja ya resuelta de una joya. */
export type CampaignPricing = {
  campaign: string;
  name: string;
  percent: number;
  /** Precio de venta durante la campaña. */
  price: number;
  /** Precio de lista (el «antes»). */
  listPrice: number;
  /** Vigencia de la campaña (ISO 8601), para decirle a Google hasta cuándo rige el precio rebajado. */
  startsAt: string;
  endsAt: string;
};

/** Marca de campaña que lleva cada producto de la vitrina. */
export type ProductPromo = { campaign: string; name: string; percent: number; startsAt: string; endsAt: string };

/** Último día en que rige el precio rebajado (AAAA-MM-DD, hora de Chile): el cierre es la medianoche siguiente. */
export function lastSaleDay(promo: Pick<ProductPromo, "endsAt">): string {
  const end = Date.parse(promo.endsAt);
  // Un milisegundo antes del cierre, llevado a la hora de Chile continental en verano (UTC−3).
  return new Date(end - 1 - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * Black Friday 2026: toda la tienda con hasta 30 % de descuento, una semana completa.
 *
 * Cada porcentaje es el mayor tramo (30/25/20/15/10) que deja al menos 10 % de margen con la política
 * de precios de la tienda (IVA, comisión de pago, devoluciones y embalaje); ninguna joya baja de 10 %.
 * Collar Gota Aurora queda en 10 % porque su costo no permite más sin vender a pérdida.
 */
const blackFriday2026: Campaign = {
  id: "black-friday-2026",
  name: "Black Friday",
  startsAt: "2026-11-29T00:00:00-03:00",
  endsAt: "2026-12-07T00:00:00-03:00",
  endsLabel: "domingo 6 de diciembre",
  periodLabel: "del 29 de noviembre al 6 de diciembre de 2026",
  defaultPercent: 10,
  combinableWithCodes: false,
  percentBySlug: {
    // 30 %
    "kit-jardin-de-cristal": 30,
    "kit-tres-auroras": 30,
    "kit-aleteo": 30,
    "aros-hilo-de-estrellas": 30,
    "collar-inicial-a-cristales": 30,
    "collar-latido-libre": 30,
    // 25 %
    "collar-querencias": 25,
    "collar-doble-estrella-polar": 25,
    "collar-lluvia-de-estrellas": 25,
    "collar-cruz-luminosa": 25,
    "collar-brillo-sereno": 25,
    "collar-huellita": 25,
    "collar-inicial": 25,
    "aros-flor-de-rocio": 25,
    "aros-gota-de-miel": 25,
    "aros-doble-corazon": 25,
    "aros-vuelo-de-escarcha": 25,
    "aros-estrella-de-mar": 25,
    "aros-estrella-de-mar-plata": 25,
    "aros-pradera": 25,
    // 20 %
    "collar-luz-solitaria": 20,
    "collar-luz-solitaria-dorado": 20,
    "aros-trebol-noche": 20,
    "aros-primera-luz": 20,
    "aros-estrella-centelleo": 20,
    "aros-estrella-polar": 20,
    "aros-corazon-de-mar": 20,
    "aros-claro-de-luna": 20,
    // 15 % y 10 % (costo alto)
    "collar-corazon-de-miel": 15,
    "collar-gota-aurora": 10,
  },
};

export const campaigns: readonly Campaign[] = [blackFriday2026];

/** Bajo este precio de lista no se rebaja (deja fuera el producto de prueba de $50 de Webpay). */
const MIN_LIST_PRICE = 1000;

/**
 * Margen a favor de la clienta al COBRAR: una bolsa abierta antes del cierre puede mostrar todavía el precio
 * rebajado, así que el servidor lo respeta dos horas más. La vitrina deja de mostrarlo a la hora exacta.
 */
export const CHARGE_GRACE_MS = 2 * 60 * 60 * 1000;

const starts = (campaign: Campaign) => Date.parse(campaign.startsAt);
const ends = (campaign: Campaign) => Date.parse(campaign.endsAt);

/** Campaña vigente en el instante `at` (ms). `graceMs` alarga el cierre (solo para cobrar). */
export function activeCampaign(at: number, graceMs = 0): Campaign | null {
  return campaigns.find((campaign) => at >= starts(campaign) && at < ends(campaign) + graceMs) ?? null;
}

/** Rebaja (%) de un producto en una campaña, acotada a 0–90. */
export function campaignPercent(campaign: Campaign, slug: string): number {
  const percent = Object.hasOwn(campaign.percentBySlug, slug) ? campaign.percentBySlug[slug] : campaign.defaultPercent;
  return Number.isFinite(percent) ? Math.min(90, Math.max(0, percent)) : 0;
}

/**
 * Precio rebajado: se redondea HACIA ABAJO a la decena, así la rebaja real nunca es menor que la anunciada
 * (24.990 con 30 % → 17.490).
 */
export function campaignPrice(listPrice: number, percent: number): number {
  return Math.floor((listPrice * (100 - percent)) / 100 / 10) * 10;
}

/** Rebaja de una joya en el instante `at`, o `null` si no hay campaña vigente o no le aplica. */
export function priceInCampaign(slug: string, listPrice: number, at: number, graceMs = 0): CampaignPricing | null {
  const campaign = activeCampaign(at, graceMs);
  if (!campaign || !Number.isSafeInteger(listPrice) || listPrice < MIN_LIST_PRICE) return null;
  const percent = campaignPercent(campaign, slug);
  if (percent <= 0) return null;
  const price = campaignPrice(listPrice, percent);
  if (price <= 0 || price >= listPrice) return null;
  return { campaign: campaign.id, name: campaign.name, percent, price, listPrice, startsAt: campaign.startsAt, endsAt: campaign.endsAt };
}

/** Datos públicos de una campaña (no mira el reloj: sirve también para las bases en Términos). */
export function describeCampaign(campaign: Campaign): PublicCampaign {
  const percents = [...Object.values(campaign.percentBySlug), campaign.defaultPercent].filter((percent) => percent > 0);
  return {
    id: campaign.id,
    name: campaign.name,
    startsAt: campaign.startsAt,
    endsAt: campaign.endsAt,
    endsLabel: campaign.endsLabel,
    periodLabel: campaign.periodLabel,
    combinableWithCodes: campaign.combinableWithCodes,
    maxPercent: Math.max(...percents),
    minPercent: Math.min(...percents),
  };
}

/** Datos públicos de la campaña vigente (barra superior, banner, bolsa), o `null`. */
export function publicCampaign(at: number): PublicCampaign | null {
  const campaign = activeCampaign(at);
  return campaign ? describeCampaign(campaign) : null;
}

/** Próximo inicio o cierre de campaña después de `at` (ms), o `null`. Sirve para que la caché no lo cruce. */
export function nextCampaignBoundary(at: number): number | null {
  const upcoming = campaigns.flatMap((campaign) => [starts(campaign), ends(campaign)]).filter((time) => time > at);
  return upcoming.length > 0 ? Math.min(...upcoming) : null;
}

/** Mensaje cuando se intenta usar un código sobre joyas ya rebajadas por la campaña. */
export function codesNotCombinableMessage(name: string) {
  return `Los códigos de descuento no se suman a los precios de ${name}: tu rebaja ya está aplicada.`;
}
