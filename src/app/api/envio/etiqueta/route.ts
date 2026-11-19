import { NextResponse } from "next/server";
import { getAdminSession } from "@/server/auth/admin";
import { isLabelKey, readLabel } from "@/server/shipping/labels";

/** GET /api/envio/etiqueta?k=private/labels/<carrier>/<ot>.pdf — descarga de etiquetas (solo administradores). */
export async function GET(req: Request) {
  const session = await getAdminSession();
  if (!session) return new NextResponse("No autorizado", { status: 401 });
  const key = new URL(req.url).searchParams.get("k") ?? "";
  if (!isLabelKey(key)) return new NextResponse("Etiqueta no válida", { status: 400 });
  try {
    const label = await readLabel(key);
    if (!label) return new NextResponse("Etiqueta no encontrada", { status: 404 });
    return new NextResponse(Buffer.from(label.body), {
      headers: {
        "Content-Type": label.contentType,
        "Content-Disposition": `inline; filename="${key.split("/").pop()}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new NextResponse("Etiqueta no encontrada", { status: 404 });
  }
}
