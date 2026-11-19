/**
 * Enlace mágico de cada ticket: la clienta sigue y responde su consulta sin contraseña.
 * El token es HMAC(secreto, número) → no se guarda nada y cualquier correo puede rearmar el enlace.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { ticketPath } from "@/lib/support";
import { serverEnv } from "@/server/env";

function secret() {
  if (serverEnv.sessionSecret) return serverEnv.sessionSecret;
  if (serverEnv.isProduction) console.error("[ayuda] SESSION_SECRET ausente: los enlaces de tickets usan una clave de desarrollo");
  return `${serverEnv.tablePrefix}-ayuda-dev`;
}

export function ticketToken(number: string) {
  return createHmac("sha256", secret()).update(`ticket:${number}`).digest("base64url").slice(0, 32);
}

export function verifyTicketToken(number: string, token: string | null | undefined) {
  const expected = Buffer.from(ticketToken(number));
  const given = Buffer.from(String(token ?? ""));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** URL absoluta de seguimiento con el token (para correos). */
export function ticketLink(number: string, extra: Record<string, string> = {}) {
  const url = new URL(ticketPath(number), serverEnv.appUrl);
  url.searchParams.set("k", ticketToken(number));
  for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
  return url.toString();
}

export const adminTicketLink = (number: string) => new URL(`/admin/soporte/${number}`, serverEnv.appUrl).toString();
