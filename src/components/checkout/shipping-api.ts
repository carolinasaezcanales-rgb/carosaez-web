"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CarrierRate } from "@/server/types";

export type QuoteItem = { slug: string; option?: string; quantity: number };
export type ShippingMode = "live" | "fallback" | "mixed";
export type ShippingQuoteData = { rates: CarrierRate[]; mode: ShippingMode; freeShippingThreshold: number; subtotal: number };

export type ShippingQuoteState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: ShippingQuoteData }
  | { status: "error"; message: string };

/** Firma estable de región + comuna + carrito (el orden de las líneas no cuenta). */
export function quoteKey(region: string, comuna: string, items: readonly QuoteItem[]) {
  if (!region || !comuna || items.length === 0) return "";
  const lines = items
    .map((item) => `${item.slug}${item.option ? `::${item.option}` : ""}x${item.quantity}`)
    .sort()
    .join(",");
  return `${region}|${comuna}|${lines}`;
}

/** Firma solo del carrito (para vincular una estimación al contenido de la bolsa). */
export const itemsKey = (items: readonly QuoteItem[]) => quoteKey("_", "_", items);

const CACHE_TTL_MS = 10 * 60 * 1000; // los tokens duran 30 min
const cache = new Map<string, { at: number; data: ShippingQuoteData }>();
const inflight = new Map<string, Promise<ShippingQuoteData>>();

const readCache = (key: string) => {
  const hit = cache.get(key);
  return hit && Date.now() - hit.at < CACHE_TTL_MS ? hit.data : null;
};

async function request(key: string, region: string, comuna: string, items: readonly QuoteItem[], fresh: boolean) {
  if (!fresh) {
    const hit = readCache(key);
    if (hit) return hit;
    const pending = inflight.get(key);
    if (pending) return pending;
  }
  const promise = (async () => {
    const response = await fetch("/api/envio/cotizar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ region, comuna, items: items.map(({ slug, option, quantity }) => ({ slug, option, quantity })) }),
    });
    const json = (await response.json().catch(() => null)) as (Partial<ShippingQuoteData> & { error?: string }) | null;
    if (!response.ok || !json?.rates) {
      throw new Error(response.status === 429 ? "Hay muchas consultas en este momento." : (json?.error ?? "No pudimos cotizar el envío."));
    }
    const data: ShippingQuoteData = {
      rates: json.rates,
      mode: json.mode ?? "fallback",
      freeShippingThreshold: json.freeShippingThreshold ?? 0,
      subtotal: json.subtotal ?? 0,
    };
    cache.set(key, { at: Date.now(), data });
    return data;
  })().finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}

/**
 * Cotiza el envío para una comuna y un carrito. Reutiliza resultados recientes y cancela lo desfasado.
 * `retry()` fuerza una consulta nueva.
 */
export function useShippingQuote(region: string, comuna: string, items: readonly QuoteItem[]) {
  const key = quoteKey(region, comuna, items);
  const [remote, setRemote] = useState<{ key: string; state: ShippingQuoteState }>({ key: "", state: { status: "idle" } });
  const [attempt, setAttempt] = useState(0);
  const handledAttempt = useRef(0);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const fresh = attempt !== handledAttempt.current;
    handledAttempt.current = attempt;
    request(key, region, comuna, items, fresh)
      .then((data) => !cancelled && setRemote({ key, state: { status: "ready", data } }))
      .catch((error: unknown) => {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : "No pudimos cotizar el envío.";
        setRemote({ key, state: { status: "error", message } });
      });
    return () => {
      cancelled = true;
    };
    // `items` ya está resumido en `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const retry = useCallback(() => {
    setRemote((current) => ({ ...current, key: "" }));
    setAttempt((n) => n + 1);
  }, []);

  let state: ShippingQuoteState;
  if (!key) state = { status: "idle" };
  else if (remote.key === key) state = remote.state;
  else {
    const hit = readCache(key);
    state = hit ? { status: "ready", data: hit } : { status: "loading" };
  }
  return { key, state, retry };
}
