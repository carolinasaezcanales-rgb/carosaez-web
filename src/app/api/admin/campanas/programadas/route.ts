import { createHmac, timingSafeEqual } from "node:crypto";
import { sendDueCampaigns } from "@/server/mail/due-campaigns";
import { serverEnv } from "@/server/env";

/**
 * Planificador de campañas programadas. Un cron del servidor (o EventBridge) debe llamarlo cada 5 minutos:
 *   curl -X POST -H "Authorization: Bearer <token>" https://carosaez.cl/api/admin/campanas/programadas
 * El token es HMAC-SHA256("campaigns-cron", SESSION_SECRET) en hexadecimal. Envía las campañas en borrador
 * cuya fecha programada ya pasó. No usa sesión de admin: se autentica solo con el token.
 */
function cronToken() {
  return createHmac("sha256", serverEnv.sessionSecret).update("campaigns-cron").digest("hex");
}

function authorized(request: Request) {
  if (!serverEnv.sessionSecret) return false;
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const expected = cronToken();
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ error: "No autorizado" }, { status: 401 });
  return Response.json(await sendDueCampaigns());
}
