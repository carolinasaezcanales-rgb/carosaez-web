/**
 * Firma HMAC de las tarifas: el cliente nunca decide el precio. El token cubre
 * carrier, servicio, precio, región, comuna, tramo (¿califica a envío gratis? + tramo de peso) y expiración.
 * Formato: `<expiraEnMs>.<hmac-sha256 base64url>`.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/server/env";
import type { CarrierRate } from "@/server/types";
import { normalizeName } from "./normalize";

export const RATE_TTL_MS = 30 * 60 * 1000;
const VERSION = "v1";

export type TokenContext = { region: string; comuna: string; freeEligible: boolean; weightBand: number };

function secret(): string {
  if (serverEnv.sessionSecret) return serverEnv.sessionSecret;
  if (serverEnv.isProduction) throw new Error("SESSION_SECRET no está configurado");
  return "dev-only-shipping-secret";
}

const payloadOf = (rate: Pick<CarrierRate, "carrier" | "serviceCode" | "price">, ctx: TokenContext, expiresAt: number) =>
  [
    VERSION,
    rate.carrier,
    rate.serviceCode,
    Math.round(rate.price),
    ctx.region,
    normalizeName(ctx.comuna),
    `${ctx.freeEligible ? 1 : 0}:${ctx.weightBand}`,
    expiresAt,
  ].join("|");

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function signRate(
  rate: Pick<CarrierRate, "carrier" | "serviceCode" | "price">,
  ctx: TokenContext,
  now = Date.now(),
): string {
  const expiresAt = now + RATE_TTL_MS;
  return `${expiresAt}.${sign(payloadOf(rate, ctx, expiresAt))}`;
}

export function verifyRateToken(
  rate: Pick<CarrierRate, "carrier" | "serviceCode" | "price" | "token">,
  ctx: TokenContext,
  now = Date.now(),
): boolean {
  const token = rate.token;
  if (!token || token.length > 400) return false;
  const dot = token.indexOf(".");
  if (dot < 1) return false;
  const expiresAt = Number(token.slice(0, dot));
  if (!Number.isSafeInteger(expiresAt) || expiresAt < now) return false;
  if (!Number.isFinite(rate.price) || rate.price < 0) return false;
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(sign(payloadOf(rate, ctx, expiresAt)));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/* ——————————————————————— Dirección verificada ——————————————————————— */

export const ADDRESS_TTL_MS = 24 * 60 * 60 * 1000;

type AddressToSign = { region: string; comuna: string; address: string };

const addressPayload = (a: AddressToSign, expiresAt: number) =>
  ["addr1", a.region, normalizeName(a.comuna), normalizeName(a.address), expiresAt].join("|");

/**
 * Comprobante de que ESTA dirección (región, comuna, calle y número) se encontró en el mapa del transportista.
 * Viaja con el pedido para dejar anotado si la dirección quedó verificada; no decide precios ni bloquea la compra.
 */
export function signAddress(address: AddressToSign, now = Date.now()): string {
  const expiresAt = now + ADDRESS_TTL_MS;
  return `${expiresAt}.${sign(addressPayload(address, expiresAt))}`;
}

export function verifyAddressToken(token: string | undefined, address: AddressToSign, now = Date.now()): boolean {
  if (!token || token.length > 400) return false;
  const dot = token.indexOf(".");
  if (dot < 1) return false;
  const expiresAt = Number(token.slice(0, dot));
  if (!Number.isSafeInteger(expiresAt) || expiresAt < now) return false;
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(sign(addressPayload(address, expiresAt)));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
