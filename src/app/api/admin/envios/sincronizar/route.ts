import { adminGuard, isResponse, json } from "@/server/shipping/api";
import { retryPendingLabels, syncTracking } from "@/server/shipping/fulfillment";

/**
 * POST /api/admin/envios/sincronizar { limit?, labels? } → consulta el seguimiento en Chilexpress y avanza los estados.
 * 200 `{ ok:true, tracking:{ checked, updated, shipped[], delivered[], incidents[], unavailable, errors[] }, labels? }`.
 * Con `labels:true` reintenta además las etiquetas pendientes (lo mismo que hace el cron).
 */
export async function POST(req: Request) {
  const admin = await adminGuard(req, { mutating: true });
  if (isResponse(admin)) return admin;
  const body = (await req.json().catch(() => ({}))) as { limit?: number; labels?: boolean };
  const limit = Number.isFinite(body.limit) ? Math.min(Math.max(Number(body.limit), 1), 200) : 40;
  const tracking = await syncTracking({ limit });
  const labels = body.labels ? await retryPendingLabels({ limit: 10 }) : undefined;
  return json({ ok: true, tracking, labels });
}
