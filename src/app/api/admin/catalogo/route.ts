import { getGeneralCatalogStatus } from "@/server/catalog/general-catalog";
import { adminGuard, errorResponse, isResponse, json } from "@/server/shipping/api";

/** Estado del catálogo general (lo consulta el panel mientras se genera). */
export async function GET(req: Request) {
  const admin = await adminGuard(req);
  if (isResponse(admin)) return admin;
  try {
    return json({ ok: true, status: await getGeneralCatalogStatus() });
  } catch (error) {
    console.error("[admin/catalogo] estado:", error instanceof Error ? error.message : error);
    return errorResponse("INTERNAL", "No pudimos leer el estado del catálogo.");
  }
}
