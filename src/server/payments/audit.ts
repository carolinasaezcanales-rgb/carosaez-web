import { audit } from "@/server/repos/audit";

/** Auditoría de pagos. Nunca lanza ni registra secretos / PAN: `meta` solo con datos operativos. */
export async function auditPayment(action: string, orderNumber: string, meta?: Record<string, unknown>) {
  try {
    console.info(`[pagos] ${action} ${orderNumber}`);
    await audit.log("system:webpay", action, "order", orderNumber, meta);
  } catch (error) {
    console.error("[pagos] no se pudo registrar auditoría", action, orderNumber, error instanceof Error ? error.message : "");
  }
}
