import { audit } from "@/server/repos/audit";

/** Quién firma la entrada: la pasarela de la acción (`mercadopago.*` → Mercado Pago; el resto, Webpay como hasta ahora). */
const actorFor = (action: string) => (action.startsWith("mercadopago.") ? "system:mercadopago" : "system:webpay");

/** Auditoría de pagos. Nunca lanza ni registra secretos / PAN: `meta` solo con datos operativos. */
export async function auditPayment(action: string, orderNumber: string, meta?: Record<string, unknown>) {
  try {
    console.info(`[pagos] ${action} ${orderNumber}`);
    await audit.log(actorFor(action), action, "order", orderNumber, meta);
  } catch (error) {
    console.error("[pagos] no se pudo registrar auditoría", action, orderNumber, error instanceof Error ? error.message : "");
  }
}
