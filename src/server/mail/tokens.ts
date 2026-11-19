import { createHmac, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/server/env";
import { siteBase } from "./engine";

const b64 = (value: string) => Buffer.from(value, "utf8").toString("base64url");

function sign(payload: string): string {
  const secret = serverEnv.sessionSecret || (serverEnv.isProduction ? "" : "carosaez-dev-secret");
  if (!secret) throw new Error("SESSION_SECRET no configurado");
  return createHmac("sha256", secret).update(`unsub:${payload}`).digest("base64url").slice(0, 24);
}

/** Token de baja sin estado: `base64url(email).firma`. No requiere buscar en la base para validarlo. */
export function unsubscribeToken(email: string): string {
  const payload = b64(email.trim().toLowerCase());
  return `${payload}.${sign(payload)}`;
}

/** Devuelve el correo si el token es válido; si no, null. */
export function verifyUnsubscribeToken(token: string | null | undefined): string | null {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  try {
    const expected = Buffer.from(sign(payload));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    const email = Buffer.from(payload, "base64url").toString("utf8");
    return /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
  } catch {
    return null;
  }
}

export const unsubscribePageUrl = (email: string) => `${siteBase()}/baja?token=${unsubscribeToken(email)}`;
/** Endpoint de baja en un clic (List-Unsubscribe-Post). */
export const unsubscribeOneClickUrl = (email: string) => `${siteBase()}/api/newsletter/baja?token=${unsubscribeToken(email)}`;
