/**
 * Certificados de retiro de Chilexpress (manifiesto de las OT del día que se entrega al conductor o a la sucursal).
 *
 * Verificado en PRUEBA (1-nov-2026) con la clave de Envíos:
 *  - Al crear una OT con `header.certificateNumber = 0`, Chilexpress la asocia al certificado ABIERTO de la TCC (o abre
 *    uno nuevo) y devuelve su número en `data.header.certificateNumber`. Pasar el número de un certificado ya cerrado
 *    abre uno nuevo en silencio. Por eso `ensureShipment` pasa el número guardado y registra el que devuelve la API.
 *  - `PUT  /transport-orders/api/v1.0/transport-order-certificates` {certificateNumber, certificateType, dropNumber}
 *    cierra el certificado (la documentación dice POST; en la API real es PUT) y devuelve `closedCertificate.imagePdf`
 *    (PDF base64) con certificateType 1. Cerrar dos veces es idempotente.
 *  - `GET  /transport-orders/api/v1.0/transport-order-certificates/{n}` consulta un certificado (incluye `imagePdf`).
 *  - `POST /transport-orders/api/v1.0/transport-order-certificates` ("Generación de certificados") responde -3 "No existe
 *    Tarjeta Chilexpress" con cualquier cuerpo en PRUEBA: su contrato no se pudo descubrir. `createCertificate()` lo intenta,
 *    pero el flujo no depende de él.
 */
import { serverEnv } from "@/server/env";
import { audit } from "@/server/repos/audit";
import { sendMail } from "@/server/mail";
import { chilexpressBaseUrl } from "./coverage";
import { ChilexpressError, mapBusinessError, toChilexpressError } from "./chilexpress";
import { requestJson, timeoutSignal } from "./http";
import { certificateKey, isCertificateKey, isPdf, readLabel, saveCertificate } from "./labels";
import { getItem, isConditionalFailure, mergeItem } from "./store";
import { chilexpress } from "./chilexpress";
import { ddb, table } from "@/server/aws";
import { PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const cfg = () => serverEnv.carriers.chilexpress;
// Las tablas de desarrollo y producción son las mismas: el ambiente (test/production) va en la clave para que un
// certificado de PRUEBA jamás se use con la TCC real.
const prefix = () => `chilexpress-certificate:${cfg().environment}`;
const OPEN = () => `${prefix()}:open`;
const CLOSED = (n: string) => `${prefix()}:closed:${n}`;
const LAST = () => `${prefix()}:last`;

export type OpenCertificate = { name: string; certificateNumber: string; openedAt: string; pieces: number; orders: string[] };
export type ClosedCertificate = {
  name: string;
  certificateNumber: string;
  closedAt: string;
  closedBy: string;
  pieces: number;
  pdfKey?: string;
  detail?: { product: string; service: string; amount: number }[];
};

type Envelope<T> = { statusCode?: number; statusDescription?: string; errors?: unknown } & T;
const base = () => `${chilexpressBaseUrl()}/transport-orders/api/v1.0/transport-order-certificates`;
const headers = () => ({ "Ocp-Apim-Subscription-Key": cfg().shippingKey });

export const getOpenCertificate = () => getItem<OpenCertificate>(OPEN());
export const getClosedCertificate = (n: string) => getItem<ClosedCertificate>(CLOSED(n));

/** Registra que una OT quedó en el certificado `certificateNumber` (lo abre en nuestro registro si es nuevo). */
export async function recordCertificateOrder(certificateNumber: string, orderNumber: string): Promise<void> {
  const now = new Date().toISOString();
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("counters"),
        Key: { name: OPEN() },
        UpdateExpression: "SET pieces = pieces + :one, orders = list_append(orders, :o)",
        ConditionExpression: "certificateNumber = :n",
        ExpressionAttributeValues: { ":one": 1, ":o": [orderNumber], ":n": certificateNumber },
      }),
    );
  } catch (error) {
    if (!isConditionalFailure(error)) throw error;
    // No había certificado abierto registrado, o Chilexpress abrió uno nuevo: empezamos el registro de nuevo.
    const item: OpenCertificate = { name: OPEN(), certificateNumber, openedAt: now, pieces: 1, orders: [orderNumber] };
    await ddb().send(new PutCommand({ TableName: table("counters"), Item: item }));
  }
}

/** Consulta un certificado en Chilexpress (GET). */
export async function fetchCertificate(certificateNumber: string): Promise<{ pieces: number; state?: number; pdfBase64: string; orders: string[] }> {
  try {
    const res = await requestJson<Envelope<{ data?: { amountOfPieces?: number; state?: number; imagePdf?: string; detail?: { transportOrderNumber?: string }[] } | null }>>(
      "GET",
      `${base()}/${encodeURIComponent(certificateNumber)}`,
      { label: "Chilexpress certificado", headers: headers(), signal: timeoutSignal(15_000) },
    );
    if (res.statusCode !== undefined && res.statusCode !== 0) throw mapBusinessError(res.statusCode, res.statusDescription, res.errors);
    return {
      pieces: res.data?.amountOfPieces ?? 0,
      state: res.data?.state,
      pdfBase64: res.data?.imagePdf ?? "",
      orders: (res.data?.detail ?? []).map((d) => String(d.transportOrderNumber ?? "")).filter(Boolean),
    };
  } catch (error) {
    throw toChilexpressError(error);
  }
}

/**
 * "Generación de certificados" (POST). Contrato no documentado y rechazado en PRUEBA (-3), así que NO se usa en el flujo
 * normal: la API abre el certificado sola al crear la primera OT. Queda para probarlo en producción con la TCC real.
 */
export async function createCertificate(): Promise<{ ok: true; certificateNumber: string } | { ok: false; code: string; error: string }> {
  if (!chilexpress.canShip()) return { ok: false, code: "SIMULATED_MODE", error: "Chilexpress no está configurado (modo simulado)." };
  try {
    const res = await requestJson<Envelope<{ certificateNumber?: number }>>("POST", base(), {
      label: "Chilexpress certificado",
      headers: headers(),
      signal: timeoutSignal(15_000),
      body: { customerCardNumber: Number(cfg().card), countyOfOriginCoverageCode: cfg().origin },
    });
    if (res.statusCode !== undefined && res.statusCode !== 0) throw mapBusinessError(res.statusCode, res.statusDescription, res.errors);
    if (!res.certificateNumber) throw new ChilexpressError("CARRIER_ERROR", "Chilexpress no devolvió el número de certificado.");
    return { ok: true, certificateNumber: String(res.certificateNumber) };
  } catch (error) {
    const e = toChilexpressError(error);
    return { ok: false, code: e.code, error: e.message };
  }
}

export type CloseResult =
  | { ok: true; certificateNumber: string; pieces: number; pdfKey?: string; alreadyClosed: boolean }
  | { ok: false; code: string; error: string };

/**
 * Cierra el certificado (por defecto el abierto del día), guarda su PDF en S3 (`private/certificates/…`) y avisa al admin
 * con el PDF adjunto. Idempotente: cerrar uno ya cerrado devuelve el guardado.
 */
export async function closeCertificate(
  certificateNumber?: string,
  opts: { actor?: string; notify?: boolean } = {},
): Promise<CloseResult> {
  const actor = opts.actor ?? "system";
  if (!chilexpress.canShip()) return { ok: false, code: "SIMULATED_MODE", error: "Chilexpress está en modo simulado: no hay certificados reales que cerrar." };
  const open = await getOpenCertificate();
  const number = (certificateNumber ?? open?.certificateNumber ?? "").trim();
  if (!/^\d{6,15}$/.test(number)) return { ok: false, code: "NO_OPEN_CERTIFICATE", error: "No hay un certificado abierto: aún no se ha creado ninguna etiqueta del día." };

  const known = await getClosedCertificate(number);
  if (known?.pdfKey) return { ok: true, certificateNumber: number, pieces: known.pieces, pdfKey: known.pdfKey, alreadyClosed: true };

  try {
    const res = await requestJson<Envelope<{ closedCertificate?: { amountOfPieces?: number; imagePdf?: string; detail?: ClosedCertificate["detail"] } | null }>>("PUT", base(), {
      label: "Chilexpress certificado",
      headers: headers(),
      signal: timeoutSignal(30_000),
      body: { certificateNumber: Number(number), certificateType: 1, dropNumber: 0 },
    });
    if (res.statusCode !== undefined && res.statusCode !== 0) {
      throw res.statusDescription?.includes("no existe")
        ? new ChilexpressError("CERTIFICATE_NOT_FOUND", `Chilexpress no encontró el certificado ${number}.`, { carrierCode: res.statusCode })
        : mapBusinessError(res.statusCode, res.statusDescription, res.errors);
    }
    const closed = res.closedCertificate;
    let pdf = closed?.imagePdf ?? "";
    const pieces = closed?.amountOfPieces ?? open?.pieces ?? 0;
    if (!pdf) pdf = (await fetchCertificate(number).catch(() => null))?.pdfBase64 ?? "";
    let pdfKey: string | undefined;
    try {
      pdfKey = await saveCertificate(number, pdf);
    } catch (error) {
      console.error("[envios] no se pudo guardar el PDF del certificado", number, error instanceof Error ? error.message : error);
    }
    const record: ClosedCertificate = {
      name: CLOSED(number),
      certificateNumber: number,
      closedAt: new Date().toISOString(),
      closedBy: actor,
      pieces,
      pdfKey,
      detail: closed?.detail,
    };
    await ddb().send(new PutCommand({ TableName: table("counters"), Item: record }));
    if (open?.certificateNumber === number) {
      await ddb().send(new UpdateCommand({ TableName: table("counters"), Key: { name: OPEN() }, UpdateExpression: "SET certificateNumber = :none, pieces = :zero, orders = :empty, closedAt = :now", ExpressionAttributeValues: { ":none": "", ":zero": 0, ":empty": [], ":now": record.closedAt } }));
    }
    await audit.log(actor, "shipping.certificate.close", "shipping", number, { pieces, pdfKey });

    if (opts.notify !== false) {
      const attachment = pdf && isPdf(Buffer.from(pdf, "base64")) ? [{ filename: `certificado-chilexpress-${number}.pdf`, content: Buffer.from(pdf, "base64"), contentType: "application/pdf" }] : [];
      const sent = await sendMail(
        "admin_shipping_notice",
        serverEnv.mail.adminInbox,
        {
          subject: `Retiro Chilexpress cerrado · certificado ${number} (${pieces} ${pieces === 1 ? "pieza" : "piezas"})`,
          eyebrow: "Envíos",
          headline: "Retiro *cerrado*",
          message: "Imprime el certificado y entrégalo al conductor de Chilexpress junto con los paquetes con su etiqueta.",
          details: [
            { label: "Certificado", value: number },
            { label: "Piezas", value: String(pieces) },
            { label: "Cerrado por", value: actor },
          ],
          actions: [{ label: "Descargar certificado", href: `/api/admin/envios/certificado?n=${number}` }, { label: "Ver pedidos", href: "/admin/pedidos", variant: "outline" }],
        },
        { attachments: attachment },
      );
      if (!sent.ok) console.error("[envios] aviso de certificado cerrado falló", number, sent.error);
    }
    return { ok: true, certificateNumber: number, pieces, pdfKey, alreadyClosed: false };
  } catch (error) {
    const e = toChilexpressError(error);
    return { ok: false, code: e.code, error: e.message };
  }
}

/** PDF del certificado: del S3 si ya se cerró; si falta el archivo, lo vuelve a pedir a Chilexpress (GET) y lo guarda. */
export async function getCertificatePdf(certificateNumber: string): Promise<{ ok: true; body: Uint8Array } | { ok: false; code: string; error: string }> {
  if (!/^\d{6,15}$/.test(certificateNumber)) return { ok: false, code: "INVALID_REQUEST", error: "Número de certificado inválido." };
  const key = (await getClosedCertificate(certificateNumber))?.pdfKey ?? certificateKey(certificateNumber);
  if (isCertificateKey(key)) {
    const stored = await readLabel(key).catch(() => null);
    if (stored) return { ok: true, body: stored.body };
  }
  if (!chilexpress.canShip()) return { ok: false, code: "NOT_FOUND", error: "Certificado no encontrado." };
  try {
    const live = await fetchCertificate(certificateNumber);
    if (!live.pdfBase64) return { ok: false, code: "NOT_FOUND", error: "Chilexpress no entregó el PDF de ese certificado." };
    const bytes = Buffer.from(live.pdfBase64, "base64");
    if (!isPdf(bytes)) return { ok: false, code: "NOT_FOUND", error: "El certificado recibido no es un PDF." };
    await saveCertificate(certificateNumber, live.pdfBase64).catch(() => undefined);
    return { ok: true, body: bytes };
  } catch (error) {
    const e = toChilexpressError(error);
    return { ok: false, code: e.code === "CARRIER_ERROR" ? "NOT_FOUND" : e.code, error: e.message };
  }
}

/** Día (YYYY-MM-DD) y hora en Chile, para el cierre automático. */
export function chileNow(date = new Date()): { day: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

/** Cierre automático: a partir de `closeHour` (hora Chile) cierra una vez al día el certificado abierto con piezas. */
export async function autoCloseCertificate(closeHour: number | null): Promise<{ ran: boolean; result?: CloseResult; skipped?: string }> {
  if (closeHour === null) return { ran: false, skipped: "cierre automático desactivado" };
  const { day, hour } = chileNow();
  if (hour < closeHour) return { ran: false, skipped: `antes de las ${closeHour}:00` };
  const last = await getItem<{ day?: string }>(LAST());
  if (last?.day === day) return { ran: false, skipped: "ya se cerró hoy" };
  const open = await getOpenCertificate();
  if (!open?.certificateNumber || open.pieces < 1) return { ran: false, skipped: "sin certificado abierto" };
  const result = await closeCertificate(open.certificateNumber, { actor: "cron" });
  if (result.ok) await mergeItem(LAST(), { day });
  return { ran: true, result };
}
