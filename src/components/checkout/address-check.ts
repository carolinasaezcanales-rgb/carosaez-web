/**
 * Verificación de la dirección de despacho desde el checkout: consulta `/api/envio/direccion`, que la busca en el mapa
 * del transportista. Es una ayuda: si el servicio no responde, el resultado es «unavailable» y la compra sigue.
 */

export type AddressSuggestion = { address: string; token: string };

export type AddressCheckResponse =
  | { status: "verified"; token: string }
  | { status: "not_found"; reason: "street" | "number" | "no_number"; suggestions: AddressSuggestion[] }
  | { status: "unavailable" };

type AddressInput = { region: string; comuna: string; address: string };

/** Identifica la dirección revisada: si cambia la región, la comuna o la calle, la revisión deja de valer. */
export function addressKey({ region, comuna, address }: AddressInput): string {
  const street = address.trim().replace(/\s+/g, " ").toLowerCase();
  return region && comuna && street ? `${region}|${comuna}|${street}` : "";
}

const TIMEOUT_MS = 9000;
const cache = new Map<string, AddressCheckResponse>();
const inflight = new Map<string, Promise<AddressCheckResponse>>();

function parse(json: unknown): AddressCheckResponse {
  if (!json || typeof json !== "object") return { status: "unavailable" };
  const data = json as { status?: string; token?: unknown; reason?: unknown; suggestions?: unknown };
  if (data.status === "verified" && typeof data.token === "string") return { status: "verified", token: data.token };
  if (data.status === "not_found") {
    const reason = data.reason === "number" || data.reason === "no_number" ? data.reason : "street";
    const suggestions = (Array.isArray(data.suggestions) ? data.suggestions : []).filter(
      (entry): entry is AddressSuggestion =>
        Boolean(entry) && typeof (entry as AddressSuggestion).address === "string" && typeof (entry as AddressSuggestion).token === "string",
    );
    return { status: "not_found", reason, suggestions: suggestions.slice(0, 3) };
  }
  return { status: "unavailable" };
}

/** Nunca lanza. Reutiliza el resultado de una dirección ya revisada en esta visita. */
export function verifyAddress(input: AddressInput): Promise<AddressCheckResponse> {
  const key = addressKey(input);
  if (!key) return Promise.resolve({ status: "unavailable" });
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  const pending = inflight.get(key);
  if (pending) return pending;

  const promise = (async (): Promise<AddressCheckResponse> => {
    try {
      const response = await fetch("/api/envio/direccion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ region: input.region, comuna: input.comuna, address: input.address.trim() }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) return { status: "unavailable" };
      const result = parse(await response.json().catch(() => null));
      if (result.status !== "unavailable") cache.set(key, result);
      return result;
    } catch {
      return { status: "unavailable" };
    }
  })().finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}
