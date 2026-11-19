"use client";

/**
 * Cliente de las APIs admin de etiquetas (sesión por cookie). Todas devuelven un resultado tipado y nunca lanzan:
 * los errores llegan como `{ ok:false, error }` con un texto pensado para quien prepara los paquetes.
 */
import type { Shipment } from "@/server/types";

export type LabelResult =
  | { ok: true; shipment?: Shipment; created: boolean; simulated?: boolean; warnings?: string[] }
  | { ok: false; code?: string; error: string };

export type CertificateInfo = { number: string; pieces: number; openedAt?: string; closedAt?: string };

const NETWORK = "No pudimos comunicarnos con el servidor. Revisa tu conexión y vuelve a intentarlo.";

async function readJson(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Qué hacer ante cada código de error de la lógica de etiquetas (el mensaje base ya viene en español). */
const NEXT_STEP: Record<string, string> = {
  NO_COVERAGE: "Corrige la comuna del pedido con la clienta o crea el envío a mano en el portal de Chilexpress.",
  ORIGIN_NO_COVERAGE: "Avisa a quien administra la tienda: la comuna de origen no es válida.",
  ADDRESS_NOT_FOUND: "Revisa la calle y el número en el pedido (escríbele a la clienta si hace falta) y vuelve a intentar.",
  INVALID_PHONE: "Corrige el teléfono de la clienta (9 dígitos) y vuelve a intentar.",
  SENDER_INCOMPLETE: "Completa los datos del remitente en Ajustes → Envíos Chilexpress y vuelve a intentar.",
  INVALID_TCC: "Avisa a quien administra la tienda: la Tarjeta de Cliente de Chilexpress no es válida o no tiene cupo.",
  CARRIER_AUTH: "Avisa a quien administra la tienda: la clave de Chilexpress no es válida.",
  CARRIER_UNAVAILABLE: "Chilexpress no responde ahora. Espera un par de minutos y vuelve a intentar.",
  CARRIER_TIMEOUT: "Chilexpress tardó demasiado. Vuelve a intentar en un momento.",
  LOCKED: "Ya se está generando esta etiqueta. Espera unos segundos y recarga la página.",
  INVALID_STATUS: "Solo se generan etiquetas de pedidos pagados o en preparación.",
  SIMULATED_MODE: "Chilexpress aún no está conectado; el envío se crea como simulado.",
};

export function friendlyLabelError(code: string | undefined, message: string): string {
  const step = code ? NEXT_STEP[code] : undefined;
  return step ? `${message} ${step}` : message;
}

export async function generateLabel(orderNumber: string, force = false): Promise<LabelResult> {
  try {
    const res = await fetch("/api/admin/envios/etiqueta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderNumber, force }),
    });
    const body = await readJson(res);
    if (res.ok && body.ok !== false) {
      return {
        ok: true,
        shipment: body.shipment as Shipment | undefined,
        created: body.created !== false,
        simulated: body.simulated === true,
        warnings: Array.isArray(body.warnings) ? (body.warnings as string[]) : undefined,
      };
    }
    const msg = typeof body.error === "string" && body.error ? body.error : res.status === 401 ? "Tu sesión venció. Vuelve a ingresar al admin." : "No pudimos generar la etiqueta.";
    const code = typeof body.code === "string" ? body.code : undefined;
    return { ok: false, code, error: friendlyLabelError(code, msg) };
  } catch {
    return { ok: false, error: NETWORK };
  }
}

export type CertificatesResponse = { certificate: CertificateInfo | null; history: CertificateInfo[] };

/** Retiro (certificado) abierto del día y retiros cerrados. */
export async function fetchCertificates(): Promise<CertificatesResponse | null> {
  try {
    const res = await fetch("/api/admin/envios/certificados", { cache: "no-store" });
    if (!res.ok) return null;
    const b = await readJson(res);
    const open = b.open as { certificateNumber?: string; pieces?: number; openedAt?: string } | null;
    const history = (Array.isArray(b.history) ? b.history : []) as { certificateNumber: string; pieces?: number; closedAt?: string }[];
    return {
      certificate: open?.certificateNumber ? { number: String(open.certificateNumber), pieces: Number(open.pieces ?? 0), openedAt: open.openedAt } : null,
      history: history.map((h) => ({ number: String(h.certificateNumber), pieces: Number(h.pieces ?? 0), closedAt: h.closedAt })),
    };
  } catch {
    return null;
  }
}

export async function syncTracking(): Promise<{ ok: boolean; checked?: number; updated?: number; incidents?: number; error?: string }> {
  try {
    const res = await fetch("/api/admin/envios/sincronizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const b = await readJson(res);
    if (!res.ok || b.ok === false) return { ok: false, error: typeof b.error === "string" ? b.error : "No pudimos actualizar el seguimiento." };
    const t = (b.tracking ?? {}) as { checked?: number; updated?: number; incidents?: unknown[] };
    return { ok: true, checked: t.checked, updated: t.updated ?? 0, incidents: t.incidents?.length };
  } catch {
    return { ok: false, error: NETWORK };
  }
}

export async function closeCertificate(): Promise<{ ok: boolean; number?: string; pieces?: number; error?: string }> {
  try {
    const res = await fetch("/api/admin/envios/certificado/cerrar", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const b = await readJson(res);
    if (!res.ok || b.ok === false) {
      const code = typeof b.code === "string" ? b.code : undefined;
      const msg = typeof b.error === "string" ? b.error : "No pudimos cerrar el retiro.";
      return { ok: false, error: code === "NO_OPEN_CERTIFICATE" ? "Todavía no hay etiquetas en el retiro de hoy." : msg };
    }
    return { ok: true, number: b.certificateNumber != null ? String(b.certificateNumber) : undefined, pieces: Number(b.pieces ?? 0) };
  } catch {
    return { ok: false, error: NETWORK };
  }
}

export const labelsPdfHref = (orders: string[]) => `/api/admin/envios/etiquetas?orders=${orders.map(encodeURIComponent).join(",")}`;
export const certificatePdfHref = (n: string) => `/api/admin/envios/certificado?n=${encodeURIComponent(n)}`;
