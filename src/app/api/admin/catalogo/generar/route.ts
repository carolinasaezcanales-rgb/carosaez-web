import { startGeneralCatalog } from "@/server/catalog/general-catalog";
import { adminGuard, errorResponse, isResponse, json } from "@/server/shipping/api";

/**
 * Pide generar el catálogo general ahora. Responde 202 de inmediato (la generación tarda 15 a 30 s y CloudFront
 * corta a los 30 s): el panel consulta GET /api/admin/catalogo hasta que termine.
 */
export async function POST(req: Request) {
  const admin = await adminGuard(req, { mutating: true });
  if (isResponse(admin)) return admin;
  try {
    const result = await startGeneralCatalog({ trigger: "manual", actor: admin.email });
    if (!result.started) return json({ ok: true, started: false, message: "Ya se está generando un catálogo. Espera un momento." }, 202);
    return json({ ok: true, started: true, message: "Generando el catálogo…" }, 202);
  } catch (error) {
    console.error("[admin/catalogo] generar:", error instanceof Error ? error.message : error);
    return errorResponse("INTERNAL", "No pudimos iniciar la generación. Inténtalo de nuevo en un momento.");
  }
}
