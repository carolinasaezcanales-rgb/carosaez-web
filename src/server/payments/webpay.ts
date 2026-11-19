/**
 * Integración con Webpay Plus (Transbank SDK v6).
 *
 * - `TBK_ENV=integration`: credenciales de prueba oficiales que trae el SDK (no se leen de .env).
 * - `TBK_ENV=production`: TBK_COMMERCE_CODE + TBK_API_KEY_SECRET (SSM /carosaez/prod/*); si faltan, falla con error claro.
 *
 * Nunca se registran secretos, tokens completos ni el número de tarjeta: del PAN solo viaja `card_detail.card_number`
 * (los últimos 4 dígitos que entrega Transbank).
 */
import { IntegrationApiKeys, IntegrationCommerceCodes, WebpayPlus } from "transbank-sdk";
import { serverEnv } from "@/server/env";

/** Error de pasarela con mensaje apto para registrar (nunca incluye secretos). */
export class WebpayError extends Error {
  constructor(
    message: string,
    readonly code: "config" | "gateway" | "invalid",
  ) {
    super(message);
    this.name = "WebpayError";
  }
}

/** Respuesta de `commit` / `status` normalizada (solo lo que usamos; sin PAN). */
export type WebpayResult = {
  vci?: string;
  amount: number;
  status: string; // INITIALIZED | AUTHORIZED | REVERSED | FAILED | NULLIFIED | PARTIALLY_NULLIFIED | CAPTURED
  buyOrder: string;
  sessionId: string;
  cardLast4?: string;
  accountingDate?: string;
  transactionDate?: string;
  authorizationCode?: string;
  paymentTypeCode?: string; // VD | VN | VC | VP | SI | S2 | NC
  responseCode: number;
  installmentsAmount?: number;
  installmentsNumber: number;
  balance?: number;
};

type RawTransactionResponse = Record<string, unknown> & {
  card_detail?: { card_number?: unknown };
};

let cached: { key: string; tx: InstanceType<typeof WebpayPlus.Transaction> } | undefined;

/** True cuando el entorno apunta a cobros reales. */
export const isWebpayProduction = () => serverEnv.webpay.environment === "production";

function client() {
  const { environment, commerceCode, apiKeySecret } = serverEnv.webpay;
  const key = `${environment}:${commerceCode}`;
  if (cached?.key === key) return cached.tx;

  let tx: InstanceType<typeof WebpayPlus.Transaction>;
  if (environment === "production") {
    if (!commerceCode || !apiKeySecret) {
      throw new WebpayError(
        "Webpay en producción requiere TBK_COMMERCE_CODE y TBK_API_KEY_SECRET (SSM /carosaez/prod/*).",
        "config",
      );
    }
    tx = WebpayPlus.Transaction.buildForProduction(commerceCode, apiKeySecret);
  } else {
    tx = WebpayPlus.Transaction.buildForIntegration(IntegrationCommerceCodes.WEBPAY_PLUS, IntegrationApiKeys.WEBPAY);
  }
  cached = { key, tx };
  return tx;
}

const num = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const str = (value: unknown) => (typeof value === "string" && value ? value : undefined);

function normalize(raw: RawTransactionResponse): WebpayResult {
  const pan = str(raw.card_detail?.card_number);
  return {
    vci: str(raw.vci),
    amount: num(raw.amount),
    status: str(raw.status) ?? "UNKNOWN",
    buyOrder: str(raw.buy_order) ?? "",
    sessionId: str(raw.session_id) ?? "",
    // Transbank ya entrega solo los últimos 4; recortamos por si acaso.
    cardLast4: pan ? pan.replace(/\D/g, "").slice(-4) || undefined : undefined,
    accountingDate: str(raw.accounting_date),
    transactionDate: str(raw.transaction_date),
    authorizationCode: str(raw.authorization_code),
    paymentTypeCode: str(raw.payment_type_code),
    responseCode: num(raw.response_code, -99),
    installmentsAmount: typeof raw.installments_amount === "number" ? raw.installments_amount : undefined,
    installmentsNumber: num(raw.installments_number),
    balance: typeof raw.balance === "number" ? raw.balance : undefined,
  };
}

/** Los errores del SDK traen mensajes del API de Transbank, sin credenciales. */
function gatewayError(action: string, error: unknown): WebpayError {
  if (error instanceof WebpayError) return error;
  const detail = error instanceof Error ? error.message : "error desconocido";
  return new WebpayError(`Webpay ${action} falló: ${detail}`, "gateway");
}

/** Crea la transacción. `buyOrder` ≤ 26 caracteres, `amount` entero en CLP. */
export async function createTransaction(input: {
  buyOrder: string;
  sessionId: string;
  amount: number;
  returnUrl: string;
}): Promise<{ token: string; url: string }> {
  if (!Number.isSafeInteger(input.amount) || input.amount < 50) {
    throw new WebpayError("Monto inválido para Webpay.", "invalid");
  }
  if (input.buyOrder.length > 26) throw new WebpayError("buyOrder excede 26 caracteres.", "invalid");
  const tx = client();
  try {
    const response = await tx.create(input.buyOrder, input.sessionId, input.amount, input.returnUrl);
    const token = str(response?.token);
    const url = str(response?.url);
    if (!token || !url) throw new WebpayError("Webpay no devolvió token/url.", "gateway");
    return { token, url };
  } catch (error) {
    throw gatewayError("create", error);
  }
}

/** Confirma la transacción tras el retorno del usuario. Solo se puede llamar una vez por token. */
export async function commitTransaction(token: string): Promise<WebpayResult> {
  const tx = client();
  try {
    return normalize(await tx.commit(token));
  } catch (error) {
    throw gatewayError("commit", error);
  }
}

/** Consulta el estado (válido hasta 7 días después). Sirve para reintentos y reconciliación. */
export async function getTransactionStatus(token: string): Promise<WebpayResult> {
  const tx = client();
  try {
    return normalize(await tx.status(token));
  } catch (error) {
    throw gatewayError("status", error);
  }
}

export type RefundResult = {
  type: "REVERSED" | "NULLIFIED" | string;
  authorizationCode?: string;
  authorizationDate?: string;
  nullifiedAmount: number;
  balance: number;
  responseCode: number;
};

/**
 * Anula/reembolsa. Si es por el monto total y está dentro de la ventana, Transbank la REVERSA;
 * pasada la ventana o por monto parcial queda ANULADA (NULLIFIED).
 */
export async function refund(token: string, amount: number): Promise<RefundResult> {
  if (!Number.isSafeInteger(amount) || amount < 1) throw new WebpayError("Monto de anulación inválido.", "invalid");
  const tx = client();
  try {
    const r = (await tx.refund(token, amount)) as Record<string, unknown>;
    return {
      type: str(r.type) ?? "UNKNOWN",
      authorizationCode: str(r.authorization_code),
      authorizationDate: str(r.authorization_date),
      nullifiedAmount: num(r.nullified_amount),
      balance: num(r.balance),
      responseCode: num(r.response_code, -99),
    };
  } catch (error) {
    throw gatewayError("refund", error);
  }
}

/** Autorizada de verdad: código 0 y estado AUTHORIZED. */
export const isApproved = (result: WebpayResult) => result.responseCode === 0 && result.status === "AUTHORIZED";
