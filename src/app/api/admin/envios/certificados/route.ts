import { adminGuard, isResponse, json } from "@/server/shipping/api";
import { getOpenCertificate } from "@/server/shipping/certificates";
import { listClosedCertificates } from "@/server/shipping/certificate-history";

/**
 * GET /api/admin/envios/certificados → `{ ok, open: { certificateNumber, openedAt, pieces, orders[] } | null, history: [{ certificateNumber, closedAt, pieces, hasPdf }] }`.
 * Alimenta la tarjeta «Retiro de hoy» de /admin/envios (retiro abierto + retiros cerrados).
 */
export async function GET(req: Request) {
  const admin = await adminGuard(req);
  if (isResponse(admin)) return admin;
  const [open, history] = await Promise.all([getOpenCertificate().catch(() => null), listClosedCertificates().catch(() => [])]);
  return json({
    ok: true,
    open: open?.certificateNumber ? { certificateNumber: open.certificateNumber, openedAt: open.openedAt, pieces: open.pieces ?? 0, orders: open.orders ?? [] } : null,
    history,
  });
}
