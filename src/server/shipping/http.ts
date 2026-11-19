/** Utilidades HTTP compartidas por los clientes de transportistas. Nunca registran claves. */

export const CARRIER_TIMEOUT_MS = 6000;

/** Señal que se cancela a los `ms` o cuando se cancele la señal padre. */
export function timeoutSignal(ms = CARRIER_TIMEOUT_MS, parent?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(ms);
  return parent ? AbortSignal.any([timeout, parent]) : timeout;
}

/** Error HTTP con el cuerpo JSON de la respuesta (Chilexpress devuelve los errores de negocio con HTTP 400 y `statusCode` en el cuerpo). */
export class HttpError extends Error {
  readonly status: number;
  readonly body: unknown;
  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.body = body;
  }
}

export async function requestJson<T>(
  method: "GET" | "POST" | "PUT",
  url: string,
  opts: { headers?: Record<string, string>; body?: unknown; signal?: AbortSignal; label: string },
): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-cache", ...opts.headers },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    signal: opts.signal,
    cache: "no-store",
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* respuesta no JSON */
  }
  if (!res.ok) {
    const detail =
      json && typeof json === "object" && "message" in json ? String((json as { message: unknown }).message).slice(0, 200) : "";
    throw new HttpError(`${opts.label} HTTP ${res.status}${detail ? `: ${detail}` : ""}`, res.status, json);
  }
  if (json === null) throw new Error(`${opts.label}: respuesta vacía o no válida`);
  return json as T;
}
