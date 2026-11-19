import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSeller } from "@/server/auth/seller";
import { sellerCatalogPdf } from "@/server/sellers/catalog-pdf";

/** Catálogo PDF personalizado de la vendedora con sesión. */
export async function GET(request: NextRequest) {
  const seller = await getCurrentSeller().catch(() => null);
  if (!seller) return NextResponse.json({ error: "Ingresa a tu cuenta para descargar tu catálogo." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  try {
    const bytes = await sellerCatalogPdf(seller, request.nextUrl.origin);
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Catalogo-CaroSaez-${seller.slug}.pdf"`,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (error) {
    console.error("[catalogo] no se pudo generar el PDF:", (error as Error).message);
    return NextResponse.json({ error: "No pudimos preparar tu catálogo ahora. Inténtalo de nuevo en un momento." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
