import { NextResponse } from "next/server";
import { santiagoDay } from "@/components/admin/ui/format";
import { readGeneralCatalogPdf } from "@/server/catalog/general-catalog";
import { adminGuard, errorResponse, isResponse } from "@/server/shipping/api";

const NO_STORE = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

/** Descarga el último catálogo general generado (solo administradores). */
export async function GET(req: Request) {
  const admin = await adminGuard(req);
  if (isResponse(admin)) return admin;
  try {
    const pdf = await readGeneralCatalogPdf();
    if (!pdf) return errorResponse("NOT_FOUND", "Aún no hay un catálogo generado. Genéralo desde el panel.");
    const day = santiagoDay(pdf.meta.finishedAt);
    return new NextResponse(Buffer.from(pdf.bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Catalogo-General-CaroSaez-${day}.pdf"`,
        "Content-Length": String(pdf.bytes.byteLength),
        ...NO_STORE,
      },
    });
  } catch (error) {
    console.error("[admin/catalogo] pdf:", error instanceof Error ? error.message : error);
    return errorResponse("INTERNAL", "No pudimos descargar el catálogo. Inténtalo de nuevo en un momento.");
  }
}
