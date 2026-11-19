/** Utilidades de los Route Handlers de /api/admin/envios/*: sesión de admin, Origin y respuestas JSON con códigos estables. */
import { NextResponse } from "next/server";
import { getAdminSession, type AdminSession } from "@/server/auth/admin";
import { hasValidOrigin } from "./guard";

const NO_STORE = { "Cache-Control": "no-store" };

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

/** Código de error estable → HTTP. H2 muestra `error` (español) y puede ramificar por `code`. */
const STATUS_BY_CODE: Record<string, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN_ORIGIN: 403,
  INVALID_REQUEST: 400,
  ORDER_NOT_FOUND: 404,
  NOT_FOUND: 404,
  NO_LABEL: 404,
  LABEL_NOT_FOUND: 404,
  NO_LABELS: 404,
  NO_OPEN_CERTIFICATE: 404,
  CERTIFICATE_NOT_FOUND: 404,
  INVALID_STATUS: 409,
  NOT_CHILEXPRESS: 409,
  LOCKED: 409,
  SIMULATED_MODE: 409,
  AUTO_DISABLED: 409,
  SENDER_INCOMPLETE: 422,
  NO_COVERAGE: 422,
  ORIGIN_NO_COVERAGE: 422,
  ADDRESS_NOT_FOUND: 422,
  INVALID_PHONE: 422,
  INVALID_PACKAGE: 422,
  INVALID_DECLARED_VALUE: 422,
  SERVICE_UNAVAILABLE: 422,
  INVALID_TCC: 422,
  CARRIER_AUTH: 502,
  CARRIER_UNAVAILABLE: 503,
  CARRIER_TIMEOUT: 504,
};

export const errorResponse = (code: string, error: string, extra: Record<string, unknown> = {}) =>
  json({ ok: false, code, error, ...extra }, STATUS_BY_CODE[code] ?? 500);

/** Exige sesión de admin (y Origin propio si la petición muta). Devuelve la sesión o la respuesta de error. */
export async function adminGuard(req: Request, opts: { mutating?: boolean } = {}): Promise<AdminSession | NextResponse> {
  if (opts.mutating && !hasValidOrigin(req)) return errorResponse("FORBIDDEN_ORIGIN", "Origen no permitido.");
  const session = await getAdminSession();
  if (!session) return errorResponse("UNAUTHORIZED", "Tu sesión de administrador venció: vuelve a entrar.");
  return session;
}

export const isResponse = (v: unknown): v is NextResponse => v instanceof NextResponse;

export function pdfResponse(body: Uint8Array, filename: string) {
  return new NextResponse(Buffer.from(body), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${filename}"`, "Cache-Control": "private, no-store" },
  });
}
