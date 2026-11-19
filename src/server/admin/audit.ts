/** Auditoría de acciones sensibles del admin (adaptador fino sobre `repos/audit`). Nunca lanza. */
import { audit } from "@/server/repos/audit";

export async function auditLog(actor: string, action: string, entity: string, id: string, meta?: unknown) {
  await audit.log(actor, action, entity, id, meta);
}
