/**
 * Qué medios de pago se ofrecen HOY. Lo decide el SERVIDOR a partir de su entorno; el cliente lo recibe por el
 * `CatalogProvider` (ver `CatalogBoundary`) y `placeOrder` rechaza cualquier medio que no esté en esta lista.
 *
 *  - Webpay Plus: solo si puede cobrar de verdad. En producción (`APP_ENV=production`) exige `TBK_ENV=production`
 *    con código de comercio y llave; en local basta el ambiente de integración (tarjetas de prueba).
 *  - Mercado Pago: solo con `MP_ACCESS_TOKEN`.
 *  - Transferencia: sigue en el código y los tipos, apagada.
 *
 * Solo servidor: nunca importar desde componentes cliente.
 */
import { serverEnv } from "@/server/env";

export type OfferedPaymentId = "webpay" | "mercadopago";

export type PaymentEnvironment = {
  isProduction: boolean;
  webpay: { environment: string; commerceCode: string; apiKeySecret: string };
  mercadoPagoAccessToken: string;
};

/** Decisión pura (se prueba sin entorno). El orden es el de la lista del checkout: el primero queda elegido por defecto. */
export function decideOfferedPayments(env: PaymentEnvironment): OfferedPaymentId[] {
  const offered: OfferedPaymentId[] = [];
  const live = env.webpay.environment === "production";
  const credentials = Boolean(env.webpay.commerceCode.trim() && env.webpay.apiKeySecret.trim());
  // Producción real: jamás el ambiente de integración (aprobaría compras con tarjetas de prueba, sin cobrar).
  if (live ? credentials : !env.isProduction) offered.push("webpay");
  if (env.mercadoPagoAccessToken.trim()) offered.push("mercadopago");
  return offered;
}

export function offeredPaymentIds(): OfferedPaymentId[] {
  return decideOfferedPayments({
    isProduction: serverEnv.isProduction,
    webpay: serverEnv.webpay,
    mercadoPagoAccessToken: serverEnv.mercadopago.accessToken,
  });
}

export const isPaymentOffered = (id: string): id is OfferedPaymentId => (offeredPaymentIds() as string[]).includes(id);
