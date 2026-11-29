import { NextResponse } from "next/server";
import { z } from "zod";
import { isComunaOf, isRegionId } from "@/lib/chile";
import { checkAddress } from "@/server/shipping/address-check";
import { clientIp, hasValidOrigin, rateLimit } from "@/server/shipping/guard";
import { signAddress } from "@/server/shipping/token";

const bodySchema = z.object({
  region: z.string().refine(isRegionId),
  comuna: z.string().trim().min(1).max(60),
  address: z.string().trim().min(1).max(120),
});

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

/**
 * POST /api/envio/direccion — { region, comuna, address }
 * Busca la dirección en el mapa del transportista. Responde:
 *   { status: "verified", token }                                    la encontró (el token es el comprobante firmado)
 *   { status: "not_found", reason, suggestions: [{ address, token }] } no la encontró; direcciones parecidas que sí existen
 *   { status: "unavailable" }                                        no se pudo verificar (la compra sigue igual)
 * Verificar es una ayuda: el checkout deja usar una dirección que el mapa no conoce.
 */
export async function POST(req: Request) {
  if (!hasValidOrigin(req)) return json({ error: "Origen no permitido." }, 403);
  const limit = rateLimit(`direccion:${clientIp(req)}`, 30, 60_000);
  // Con el límite alcanzado no se verifica, pero tampoco se frena la compra.
  if (!limit.ok) return json({ status: "unavailable" }, 200, { "Retry-After": String(limit.retryAfterSeconds) });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Dirección no válida." }, 400);
  const { region, comuna, address } = parsed.data;
  if (!isComunaOf(region, comuna)) return json({ error: "Elige una comuna de tu región." }, 400);

  const result = await checkAddress({ region, comuna, address });
  if (result.status === "verified") return json({ status: "verified", token: signAddress({ region, comuna, address }) });
  if (result.status === "not_found") {
    return json({
      status: "not_found",
      reason: result.reason,
      suggestions: result.suggestions.map((suggestion) => ({ address: suggestion, token: signAddress({ region, comuna, address: suggestion }) })),
    });
  }
  return json({ status: "unavailable" });
}
