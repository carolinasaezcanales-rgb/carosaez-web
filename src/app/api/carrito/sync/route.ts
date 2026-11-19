import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/server/auth/customer";
import { saveCartSnapshot } from "@/server/repos/carts";
import { clientIp, hasValidOrigin, rateLimit } from "@/server/shipping/guard";
import { MAX_QUANTITY } from "@/stores/cart";

const bodySchema = z.object({
  items: z
    .array(
      z.object({
        slug: z.string().min(1).max(80),
        option: z.string().max(40).optional(),
        quantity: z.number().int().min(1).max(MAX_QUANTITY),
      }),
    )
    .max(40),
});

const headers = { "Cache-Control": "no-store, private" };
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...headers, ...extra } });

/**
 * POST /api/carrito/sync — { items:[{slug, option?, quantity}] }
 * Guarda la foto de la bolsa de la clienta con sesión para poder recordársela si la deja a medias. Los precios, nombres y
 * fotos se recalculan aquí con el catálogo del servidor. Sin sesión no hace nada (204): solo se rastrea a quien inició sesión.
 */
export async function POST(req: Request) {
  if (!hasValidOrigin(req)) return json({ error: "Origen no permitido." }, 403);
  const limit = rateLimit(`carrito-sync:${clientIp(req)}`, 30, 60_000);
  if (!limit.ok) return json({ error: "Demasiadas consultas." }, 429, { "Retry-After": String(limit.retryAfterSeconds) });

  const session = await getCustomerSession().catch(() => null);
  if (!session) return new NextResponse(null, { status: 204, headers });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Datos de la bolsa no válidos." }, 400);

  try {
    await saveCartSnapshot(session.email, parsed.data.items);
  } catch (error) {
    console.error("[carrito/sync]", error instanceof Error ? error.message : error);
    return json({ error: "No pudimos guardar tu bolsa." }, 500);
  }
  return new NextResponse(null, { status: 204, headers });
}
