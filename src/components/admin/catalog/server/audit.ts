import { audit } from "@/server/repos/audit";

/** Registra una acción de administración. Nunca rompe la operación si la auditoría falla. */
export async function logAudit(actor: string, action: string, entity: string, id: string, meta?: unknown) {
  try {
    await audit.log(actor, action, entity, id, meta);
  } catch (error) {
    console.error("[audit] no se pudo registrar", action, entity, id, error instanceof Error ? error.message : error);
  }
}
