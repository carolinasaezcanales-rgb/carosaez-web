import { getCertificatePdf, getOpenCertificate } from "@/server/shipping/certificates";
import { adminGuard, errorResponse, isResponse, json, pdfResponse } from "@/server/shipping/api";

/**
 * GET /api/admin/envios/certificado?n=<número> → PDF del certificado de retiro (cerrado).
 * GET /api/admin/envios/certificado           → JSON con el certificado abierto del día (`{ open: { certificateNumber, pieces, orders[] } | null }`).
 */
export async function GET(req: Request) {
  const admin = await adminGuard(req);
  if (isResponse(admin)) return admin;
  const n = new URL(req.url).searchParams.get("n");
  if (!n) {
    const open = await getOpenCertificate().catch(() => null);
    return json({ ok: true, open: open?.certificateNumber ? { certificateNumber: open.certificateNumber, openedAt: open.openedAt, pieces: open.pieces, orders: open.orders } : null });
  }
  const pdf = await getCertificatePdf(n);
  return pdf.ok ? pdfResponse(pdf.body, `certificado-chilexpress-${n}.pdf`) : errorResponse(pdf.code, pdf.error);
}
