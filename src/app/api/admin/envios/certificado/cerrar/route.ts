import { z } from "zod";
import { closeCertificate } from "@/server/shipping/certificates";
import { adminGuard, errorResponse, isResponse, json } from "@/server/shipping/api";

const body = z.object({ certificateNumber: z.string().regex(/^\d{6,15}$/).optional() });

/**
 * POST /api/admin/envios/certificado/cerrar { certificateNumber? } → cierra el retiro abierto del día en Chilexpress,
 * guarda el PDF (S3 `private/certificates/`) y lo envía por correo al admin. Idempotente.
 * 200 `{ ok:true, certificateNumber, pieces, alreadyClosed, downloadUrl }` · error `{ ok:false, code, error }`.
 */
export async function POST(req: Request) {
  const admin = await adminGuard(req, { mutating: true });
  if (isResponse(admin)) return admin;
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return errorResponse("INVALID_REQUEST", "Número de certificado inválido.");
  const result = await closeCertificate(parsed.data.certificateNumber, { actor: admin.email });
  if (!result.ok) return errorResponse(result.code, result.error);
  return json({ ok: true, certificateNumber: result.certificateNumber, pieces: result.pieces, alreadyClosed: result.alreadyClosed, downloadUrl: `/api/admin/envios/certificado?n=${result.certificateNumber}` });
}
