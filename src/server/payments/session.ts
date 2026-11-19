/**
 * Cookie firmada y de vida corta `cs_last_order`: acredita que ESTE navegador creó/pagó el pedido,
 * para poder mostrar la confirmación sin cuenta. Nunca contiene datos personales: solo
 * `orderNumber.expiraEn.firma` (HMAC-SHA256 con SESSION_SECRET).
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/server/env";

export const LAST_ORDER_COOKIE = "cs_last_order";
export const LAST_ORDER_TTL_SECONDS = 60 * 60 * 6;

const secret = () => {
  if (!serverEnv.sessionSecret) {
    if (serverEnv.isProduction) throw new Error("SESSION_SECRET no está configurado.");
    return "dev-only-insecure-secret";
  }
  return serverEnv.sessionSecret;
};

const sign = (payload: string) => createHmac("sha256", secret()).update(`last-order:${payload}`).digest("base64url");

export function signLastOrder(orderNumber: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + LAST_ORDER_TTL_SECONDS;
  const payload = `${orderNumber}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

/** Devuelve el número de pedido acreditado por la cookie, o null si falta, expiró o fue alterada. */
export function readLastOrder(value: string | undefined | null, now = Date.now()): string | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [orderNumber, exp, signature] = parts;
  const expected = sign(`${orderNumber}.${exp}`);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (!Number.isFinite(Number(exp)) || Number(exp) * 1000 < now) return null;
  return orderNumber;
}

/** Opciones para `cookies().set` / `response.cookies.set`. */
export const lastOrderCookieOptions = () =>
  ({
    httpOnly: true,
    secure: serverEnv.isProduction,
    sameSite: "lax" as const,
    path: "/",
    maxAge: LAST_ORDER_TTL_SECONDS,
  });
