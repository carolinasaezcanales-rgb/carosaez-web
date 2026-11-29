import { NextResponse } from "next/server";
import { z } from "zod";
import { isComunaOf, isRegionId } from "@/lib/chile";
import { geocodeAddress } from "@/server/shipping/address-check";
import { clientIp, hasValidOrigin, rateLimit } from "@/server/shipping/guard";

const bodySchema = z.object({
  region: z.string().refine(isRegionId),
  comuna: z.string().trim().min(1).max(60),
  address: z.string().trim().min(3).max(160),
});

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** POST /api/envio/ubicar — { region, comuna, address } → { point: {lat,lng} | null }. Ubica en el mapa una sucursal escrita a mano. */
export async function POST(req: Request) {
  if (!hasValidOrigin(req)) return json({ error: "Origen no permitido." }, 403);
  if (!rateLimit(`ubicar:${clientIp(req)}`, 30, 60_000).ok) return json({ point: null });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Datos no válidos." }, 400);
  const { region, comuna, address } = parsed.data;
  if (!isComunaOf(region, comuna)) return json({ error: "Elige una comuna de tu región." }, 400);
  return json({ point: await geocodeAddress({ region, comuna, address }) });
}
