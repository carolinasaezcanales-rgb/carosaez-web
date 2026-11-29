import { NextResponse } from "next/server";
import { z } from "zod";
import { isComunaOf, isRegionId } from "@/lib/chile";
import { collectCourierIds } from "@/lib/shipping-collect";
import { geocodeAddress } from "@/server/shipping/address-check";
import { branchesNear } from "@/server/shipping/branches";
import { clientIp, hasValidOrigin, rateLimit } from "@/server/shipping/guard";

const bodySchema = z.object({
  courier: z.enum(collectCourierIds),
  region: z.string().refine(isRegionId),
  comuna: z.string().trim().min(1).max(60),
  /** Dirección de la clienta: solo para ordenar por cercanía (no se guarda). */
  address: z.string().trim().max(120).optional(),
});

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/envio/sucursales — { courier, region, comuna, address? }
 * → { branches: Branch[], origin: {lat,lng} | null, complete: boolean }
 * `complete` = es el listado completo del courier (Chilexpress); si es false, son solo las sucursales conocidas.
 */
export async function POST(req: Request) {
  if (!hasValidOrigin(req)) return json({ error: "Origen no permitido." }, 403);
  const limit = rateLimit(`sucursales:${clientIp(req)}`, 40, 60_000);
  if (!limit.ok) return json({ branches: [], origin: null, complete: false });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Datos no válidos." }, 400);
  const { courier, region, comuna, address } = parsed.data;
  if (!isComunaOf(region, comuna)) return json({ error: "Elige una comuna de tu región." }, 400);
  const origin = address ? await geocodeAddress({ region, comuna, address }) : null;
  return json(await branchesNear({ courier, region, comuna, origin }));
}
