import { adminGuard, errorResponse, isResponse, json, pdfResponse } from "@/server/shipping/api";
import { getLabelPdf, mergeLabels } from "@/server/shipping/fulfillment";

/**
 * GET /api/admin/envios/etiquetas?orders=CS-A,CS-B[&layout=sheet][&format=thermal]
 *  - varios pedidos: PDF combinado (`layout=pages` una etiqueta por página A4, `layout=sheet` 4 por hoja A4). Los pedidos
 *    sin etiqueta se listan en la cabecera `X-Missing-Labels` (JSON) sin impedir la descarga.
 *  - un solo pedido con `format=thermal`: la etiqueta recortada (~136×70 mm) para impresora térmica.
 * Sin ninguna etiqueta disponible: JSON `{ ok:false, code:"NO_LABELS", missing:[…] }` (404).
 */
export async function GET(req: Request) {
  const admin = await adminGuard(req);
  if (isResponse(admin)) return admin;
  const params = new URL(req.url).searchParams;
  const orders = (params.get("orders") ?? "").split(",").map((v) => v.trim().toUpperCase()).filter((v) => /^CS-[0-9A-Z]{4,12}$/.test(v));
  if (!orders.length) return errorResponse("INVALID_REQUEST", "Indica uno o más pedidos: ?orders=CS-AAAAAA,CS-BBBBBB");
  if (orders.length > 60) return errorResponse("INVALID_REQUEST", "Máximo 60 etiquetas por PDF.");

  if (orders.length === 1 && params.get("format") === "thermal") {
    const one = await getLabelPdf(orders[0], { format: "thermal" });
    return one.ok ? pdfResponse(one.body, `etiqueta-${orders[0]}-termica.pdf`) : errorResponse(one.code, one.error);
  }
  const merged = await mergeLabels(orders, { layout: params.get("layout") === "sheet" ? "sheet" : "pages" });
  if (!merged.ok) return json({ ok: false, code: merged.code, error: merged.error, missing: merged.missing }, 404);
  const res = pdfResponse(merged.body, `etiquetas-${merged.included.length}.pdf`);
  if (merged.missing.length) res.headers.set("X-Missing-Labels", encodeURIComponent(JSON.stringify(merged.missing)));
  res.headers.set("X-Included-Orders", merged.included.join(","));
  return res;
}
