import { z } from "zod";
import { adminGuard, errorResponse, isResponse, json } from "@/server/shipping/api";
import { ensureShipment } from "@/server/shipping/fulfillment";

const body = z.object({ orderNumber: z.string().regex(/^CS-[0-9A-Z]{4,12}$/), force: z.boolean().optional() });

/**
 * POST /api/admin/envios/etiqueta { orderNumber, force? } → `ensureShipment` (manual).
 * 200 `{ ok:true, created, simulated?, shipment, warnings? }` · error `{ ok:false, code, error }` (ver `api.ts` para los códigos).
 * Idempotente: si el pedido ya tiene OT real devuelve `created:false`. `force:true` crea otra OT (la anterior no se anula).
 */
export async function POST(req: Request) {
  const admin = await adminGuard(req, { mutating: true });
  if (isResponse(admin)) return admin;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errorResponse("INVALID_REQUEST", "Indica el número de pedido (CS-XXXXXX).");
  const result = await ensureShipment(parsed.data.orderNumber, { actor: admin.email, reason: "manual", force: parsed.data.force });
  return result.ok ? json(result) : errorResponse(result.code, result.error, { retryable: result.retryable ?? false });
}
