/**
 * Cliente de Mercado Pago (Checkout Pro) por REST con `fetch`, sin SDK.
 *
 * - `MP_ACCESS_TOKEN` es la credencial de PRODUCCIÓN de la cuenta: cada pago aprobado es dinero real.
 * - Nunca se registran el token ni las cabeceras; los mensajes de error solo llevan el estado HTTP y el texto de la API.
 * - Del medio de pago solo se leen los últimos 4 dígitos que entrega Mercado Pago.
 *
 * Contrato verificado contra la API real el 29-nov-2026 (ver docs/mercado-pago.md): crear y caducar preferencias,
 * consultar pagos inexistentes (404), buscar por referencia y la forma de un pago (campos y tipos). Un pago aprobado
 * de la tienda y una devolución no se pudieron probar sin cobrar: están cubiertos con respuestas simuladas.
 */
import { serverEnv } from "@/server/env";
import { isOrderReference, isNumericId, itemsTotal, normalizePayment, type MpPayment, type PreferenceBody } from "@/server/payments/mercadopago-rules";

const API = "https://api.mercadopago.com";
const TIMEOUT_MS = 15_000;

/** Error de la pasarela con mensaje apto para registrar (nunca incluye credenciales). */
export class MercadoPagoError extends Error {
  readonly code: "config" | "gateway" | "invalid";
  readonly status?: number;
  constructor(message: string, code: "config" | "gateway" | "invalid", status?: number) {
    super(message);
    this.name = "MercadoPagoError";
    this.code = code;
    this.status = status;
  }
}

type RequestOptions = { body?: unknown; idempotencyKey?: string; allowNotFound?: boolean };

async function request(method: "GET" | "POST" | "PUT", path: string, action: string, options: RequestOptions = {}): Promise<unknown> {
  const token = serverEnv.mercadopago.accessToken;
  if (!token) throw new MercadoPagoError("Mercado Pago requiere MP_ACCESS_TOKEN.", "config");

  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(options.idempotencyKey ? { "X-Idempotency-Key": options.idempotencyKey } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    // Error de red o tiempo agotado: el nombre del error basta (el mensaje de fetch no trae cabeceras).
    throw new MercadoPagoError(`Mercado Pago no respondió (${action}): ${error instanceof Error ? error.name : "error de red"}.`, "gateway");
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    /* cuerpo vacío o no JSON */
  }
  if (response.status === 404 && options.allowNotFound) return null;
  if (!response.ok) {
    const body = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
    const detail = [body.error, body.message].filter((part) => typeof part === "string" && part).join(": ").slice(0, 200);
    const transient = response.status >= 500 || response.status === 429;
    throw new MercadoPagoError(`Mercado Pago rechazó la operación (${action}, HTTP ${response.status})${detail ? `: ${detail}` : ""}.`, transient ? "gateway" : "invalid", response.status);
  }
  return data;
}

const record = (value: unknown) => (value && typeof value === "object" ? (value as Record<string, unknown>) : {});

let cachedAccountId: string | undefined;

/** Id de nuestra cuenta (el cobrador, `collector.id`, que deben traer los pagos). Se consulta una vez por proceso. */
export async function getAccountId(): Promise<string> {
  if (cachedAccountId) return cachedAccountId;
  const id = record(await request("GET", "/users/me", "cuenta")).id;
  const value = typeof id === "number" ? String(id) : id;
  if (!isNumericId(value)) throw new MercadoPagoError("Mercado Pago no informó el id de la cuenta.", "gateway");
  cachedAccountId = value;
  return value;
}

export type CreatedPreference = { id: string; initPoint: string };

/**
 * Crea la preferencia de pago. Comprueba que lo que Mercado Pago registró suma exactamente lo que enviamos.
 * Ojo: la API de preferencias NO deduplica por `X-Idempotency-Key` (verificado: repetir la llave crea otra preferencia).
 */
export async function createPreference(body: PreferenceBody, idempotencyKey: string): Promise<CreatedPreference> {
  const expected = itemsTotal(body.items);
  const data = record(await request("POST", "/checkout/preferences", "crear preferencia", { body, idempotencyKey }));
  const id = typeof data.id === "string" ? data.id : "";
  const initPoint = typeof data.init_point === "string" ? data.init_point : "";
  if (!id || !/^https:\/\//.test(initPoint)) throw new MercadoPagoError("Mercado Pago no devolvió la preferencia.", "gateway");

  const items = Array.isArray(data.items) ? data.items.map(record) : [];
  const echoed = items.reduce((sum, item) => sum + Number(item.unit_price) * Number(item.quantity), 0);
  const currencyOk = items.length > 0 && items.every((item) => item.currency_id === body.items[0].currency_id);
  if (echoed !== expected || !currencyOk) {
    // Nunca se envía a la clienta a pagar un monto distinto al del pedido.
    await expirePreference(id).catch(() => undefined);
    throw new MercadoPagoError("La preferencia de Mercado Pago no coincide con el monto del pedido.", "invalid");
  }
  return { id, initPoint };
}

/** Deja la preferencia vencida: su página de pago ya no acepta pagos. */
export async function expirePreference(preferenceId: string): Promise<void> {
  if (!/^[A-Za-z0-9-]{8,100}$/.test(preferenceId)) throw new MercadoPagoError("Preferencia inválida.", "invalid");
  await request("PUT", `/checkout/preferences/${preferenceId}`, "caducar preferencia", {
    body: { expires: true, expiration_date_to: new Date(Date.now() - 60_000).toISOString() },
  });
}

/** Pago por id, leído de Mercado Pago con nuestra credencial. `null` si no existe (o no es visible para la cuenta). */
export async function getPayment(paymentId: string): Promise<MpPayment | null> {
  if (!isNumericId(paymentId)) return null;
  const data = await request("GET", `/v1/payments/${paymentId}`, "consultar pago", { allowNotFound: true });
  return data === null ? null : normalizePayment(data);
}

/** Pagos de un pedido (`external_reference` = número de pedido), del más nuevo al más antiguo. */
export async function searchPaymentsByReference(orderNumber: string): Promise<MpPayment[]> {
  if (!isOrderReference(orderNumber)) throw new MercadoPagoError("Referencia de pedido inválida.", "invalid");
  const query = new URLSearchParams({ external_reference: orderNumber, sort: "date_created", criteria: "desc", limit: "50" });
  const data = record(await request("GET", `/v1/payments/search?${query}`, "buscar pagos"));
  if (!Array.isArray(data.results)) throw new MercadoPagoError("Mercado Pago no devolvió la búsqueda de pagos.", "gateway");
  return data.results.map(normalizePayment).filter((payment): payment is MpPayment => payment !== null);
}

export type Refund = { id: string; amount: number; status: string };

/** Devolución TOTAL del pago (sin cuerpo = todo lo que queda por devolver). La API exige `X-Idempotency-Key`. */
export async function refundPayment(paymentId: string, idempotencyKey: string): Promise<Refund> {
  if (!isNumericId(paymentId)) throw new MercadoPagoError("Pago inválido.", "invalid");
  const data = record(await request("POST", `/v1/payments/${paymentId}/refunds`, "devolver pago", { idempotencyKey }));
  const id = typeof data.id === "number" || typeof data.id === "string" ? String(data.id) : "";
  if (!id) throw new MercadoPagoError("Mercado Pago no confirmó la devolución.", "gateway");
  return { id, amount: typeof data.amount === "number" ? data.amount : Number.NaN, status: typeof data.status === "string" ? data.status : "unknown" };
}
