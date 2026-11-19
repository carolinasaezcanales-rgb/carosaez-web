import { NextResponse } from "next/server";
import { getAdminSession } from "@/server/auth/admin";
import { getChilexpressStatus, getShippingStatus, pingCarriers } from "@/server/shipping";
import { getShippingSettings } from "@/server/shipping/settings";

/** GET /api/envio/estado[?probar=1] — indicador "API conectada / respaldo" para el admin (solo administradores). */
export async function GET(req: Request) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const probe = new URL(req.url).searchParams.get("probar") === "1";
  return NextResponse.json(
    {
      ...getShippingStatus(),
      /** `mode`: test | production | simulado; TCC, cotizador y RUT de seguimiento configurados sí/no. */
      chilexpress: { ...getChilexpressStatus(), autoLabel: (await getShippingSettings()).autoLabel },
      ping: probe ? await pingCarriers() : undefined,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
