/**
 * Envío POR PAGAR (pago en destino): la clienta no paga el despacho en la tienda; lo paga al recibir, directamente al
 * courier y según su tarifa. Isomórfico (checkout, servidor, correos, admin). El monto nunca se muestra: no lo
 * conocemos (depende del courier y del destino).
 *
 *  - A domicilio: se despacha a la dirección del paso «Entrega»; el courier lo elige la tienda.
 *  - Retiro en sucursal: la clienta elige el courier y escribe la sucursal donde lo retira.
 */

/**
 * Couriers que ofrecen envío por pagar con retiro en sucursal (revisado el 29-nov-2026). Chilexpress y Starken lo
 * ofrecen en todas sus sucursales; Blue Express (de Copec) lo ofrece como «servicio por pagar». Correos de Chile no
 * figura: su «pago en destino» no está claro para quien recibe.
 */
export const COLLECT_COURIERS = [
  { id: "chilexpress", name: "Chilexpress" },
  { id: "starken", name: "Starken" },
  { id: "bluex", name: "Blue Express" },
] as const;

export type CollectCourier = (typeof COLLECT_COURIERS)[number]["id"];
export type CollectMode = "domicilio" | "sucursal";
export type ShippingCollect = { mode: CollectMode; courier?: CollectCourier; branch?: string };

export const collectCourierIds = COLLECT_COURIERS.map((courier) => courier.id) as [CollectCourier, ...CollectCourier[]];
export const isCollectCourier = (value: unknown): value is CollectCourier => collectCourierIds.includes(value as CollectCourier);
export const collectCourierName = (id: CollectCourier | undefined) => COLLECT_COURIERS.find((courier) => courier.id === id)?.name ?? "";

/** Lo que se muestra en lugar del monto del envío. */
export const COLLECT_LABEL = "Por pagar (pago en destino)";
/** `carrier` del envío de un pedido por pagar: ninguna etiqueta automática ni cobro de transportista lo toca. */
export const COLLECT_CARRIER = "por_pagar";
export const BRANCH_MAX_LENGTH = 160;

/** «Por pagar (pago en destino) · Retiro en sucursal Starken: Providencia» / «… · A domicilio». */
export function collectServiceName(collect: ShippingCollect): string {
  if (collect.mode === "sucursal") {
    const courier = collectCourierName(collect.courier);
    const branch = collect.branch?.trim();
    return `${COLLECT_LABEL} · Retiro en sucursal${courier ? ` ${courier}` : ""}${branch ? `: ${branch}` : ""}`;
  }
  return `${COLLECT_LABEL} · A domicilio`;
}

/** ¿Este envío es por pagar? (acepta un `Shipment` del pedido o una opción del checkout). */
export const isCollectShipment = (shipment: { carrier?: string } | null | undefined) => shipment?.carrier === COLLECT_CARRIER;

/** Monto del envío para mostrar: «Por pagar (pago en destino)», «Gratis» o el precio ya formateado. */
export function shippingAmountLabel(shipment: { carrier?: string } | null | undefined, price: number, format: (value: number) => string): string {
  if (isCollectShipment(shipment)) return COLLECT_LABEL;
  return price > 0 ? format(price) : "Gratis";
}

const MIN_BRANCH_LENGTH = 3;

/**
 * Errores de los campos del envío por pagar (los mismos en el formulario y en el servidor). Vacío = está completo.
 * A domicilio no pide más; en sucursal, un courier de la lista y la sucursal escrita (3 a 160 caracteres).
 */
export function collectFieldErrors(raw: { collectMode?: unknown; collectCourier?: unknown; collectBranch?: unknown }) {
  const errors: Partial<Record<"collectMode" | "collectCourier" | "collectBranch", string>> = {};
  if (raw.collectMode !== "domicilio" && raw.collectMode !== "sucursal") {
    errors.collectMode = "Elige si lo recibes en tu domicilio o lo retiras en una sucursal.";
    return errors;
  }
  if (raw.collectMode === "sucursal") {
    if (!isCollectCourier(raw.collectCourier)) errors.collectCourier = "Elige el courier.";
    const branch = typeof raw.collectBranch === "string" ? raw.collectBranch.trim() : "";
    if (branch.length < MIN_BRANCH_LENGTH) errors.collectBranch = "Escribe la sucursal donde quieres retirarlo.";
    else if (branch.length > BRANCH_MAX_LENGTH) errors.collectBranch = `Máximo ${BRANCH_MAX_LENGTH} caracteres.`;
  }
  return errors;
}

