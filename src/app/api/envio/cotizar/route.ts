import { NextResponse } from "next/server";
import { z } from "zod";
import { isComunaOf, isRegionId } from "@/lib/chile";
import { MAX_QUANTITY } from "@/stores/cart";
import { quoteShippingDetailed, resolveCartMetrics } from "@/server/shipping";
import { clientIp, hasValidOrigin, rateLimit } from "@/server/shipping/guard";

const bodySchema = z.object({
  region: z.string().refine(isRegionId),
  comuna: z.string().trim().min(1).max(60),
  items: z
    .array(
      z.object({
        slug: z.string().max(80),
        option: z.string().max(40).optional(),
        quantity: z.number().int().min(1).max(MAX_QUANTITY),
      }),
    )
    .min(1)
    .max(40),
});

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

/**
 * POST /api/envio/cotizar — { region, comuna, items:[{slug,option?,quantity}] }
 * El subtotal y el peso se calculan aquí con el catálogo del servidor; el cliente no los manda.
 * Responde { rates: CarrierRate[], mode: "live" | "fallback" | "mixed", freeShippingThreshold, subtotal }.
 */
export async function POST(req: Request) {
  if (!hasValidOrigin(req)) return json({ error: "Origen no permitido." }, 403);
  const limit = rateLimit(`cotizar:${clientIp(req)}`, 40, 60_000);
  if (!limit.ok) {
    return json({ error: "Demasiadas consultas. Espera un momento e inténtalo de nuevo." }, 429, {
      "Retry-After": String(limit.retryAfterSeconds),
    });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Datos de envío no válidos." }, 400);
  const { region, comuna, items } = parsed.data;
  if (!isComunaOf(region, comuna)) return json({ error: "Elige una comuna de tu región." }, 400);

  const metrics = await resolveCartMetrics(items);
  if (metrics.subtotal <= 0) return json({ error: "No pudimos leer tu bolsa. Revisa tus joyas e inténtalo de nuevo." }, 400);

  const result = await quoteShippingDetailed({
    region,
    comuna,
    subtotal: metrics.subtotal,
    weightGrams: metrics.weightGrams,
    declaredValue: metrics.subtotal,
  });
  if (result.notes.length > 0) console.warn("[envio/cotizar]", result.mode, result.notes.join(" | "));

  return json({
    rates: result.rates,
    mode: result.mode,
    freeShippingThreshold: result.freeShippingThreshold,
    subtotal: metrics.subtotal,
  });
}
