/**
 * Orquestación de envíos Chilexpress: etiqueta en tiempo real (idempotente), seguimiento automático, reimpresión y
 * unión de etiquetas. Solo servidor. Ver README.md.
 *
 * Idempotencia de `ensureShipment` (Chilexpress NO deduplica por referencia: verificado, dos OT con la misma
 * `deliveryReference` se crean sin error):
 *  1) bloqueo condicional en DynamoDB por pedido (`lock:label:<pedido>`, 90 s) → dos procesos no crean dos OT;
 *  2) tras el bloqueo se relee el pedido: si ya tiene OT real, se devuelve sin llamar a Chilexpress;
 *  3) la OT se registra en el pedido apenas Chilexpress responde. Riesgo residual: un timeout DESPUÉS de que Chilexpress
 *     creó la OT (la respuesta se pierde) puede generar una OT huérfana al reintentar; no hay API para consultarla por
 *     referencia ni anularla, así que se limita a 3 intentos y se informa en la nota del pedido.
 */
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { PDFDocument } from "pdf-lib";
import { deliveryEstimate } from "@/components/checkout/delivery";
import { ddb, table } from "@/server/aws";
import { serverEnv } from "@/server/env";
import { sendMail } from "@/server/mail";
import { audit } from "@/server/repos/audit";
import { addOrderNote, getOrder, listOrders, patchShipment, setOrderStatus } from "@/server/repos/orders";
import type { Order, OrderStatus, Shipment } from "@/server/types";
import { ChilexpressError, chilexpress, toChilexpressError } from "./chilexpress";
import { recordCertificateOrder, getOpenCertificate } from "./certificates";
import { createShipment } from "./index";
import { timeoutSignal } from "./http";
import { isLabelKey, isPdf, labelKeyFromUrl, readLabel } from "./labels";
import { loadShippingSettings, senderProblems, type ResolvedShippingSettings } from "./settings";
import { acquireLock, isConditionalFailure, releaseLock } from "./store";

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isEnabledEnv = () => chilexpress.canShip();

/** OT real = hay N.º de seguimiento y no es simulado. */
export function hasRealShipment(s: Shipment | undefined): boolean {
  return Boolean(s?.trackingNumber) && !s!.trackingNumber!.startsWith("SIM-") && s!.reference !== "SIMULADO";
}

export type EnsureOptions = { actor: string; reason: "auto" | "manual"; force?: boolean };
export type EnsureResult =
  | { ok: true; shipment: Shipment; created: boolean; simulated?: boolean; warnings?: string[] }
  | { ok: false; code: string; error: string; retryable?: boolean };

const fail = (code: string, error: string, retryable = false): EnsureResult => ({ ok: false, code, error, retryable });

/* ——— Avisos por correo (todos defensivos) ——— */

async function notifyLabelReady(order: Order, shipment: Shipment) {
  try {
    const key = shipment.labelKey ?? labelKeyFromUrl(shipment.labelUrl);
    const res = await sendMail("admin_shipping_notice", serverEnv.mail.adminInbox, {
      subject: `Etiqueta lista para el pedido ${order.orderNumber}`,
      eyebrow: "Envíos",
      headline: "Etiqueta *lista* para imprimir",
      message: `Chilexpress generó la orden de transporte del pedido ${order.orderNumber}. Imprime la etiqueta y pégala en el paquete.`,
      details: [
        { label: "Pedido", value: order.orderNumber },
        { label: "N.º de seguimiento (OT)", value: shipment.trackingNumber ?? "" },
        { label: "Servicio", value: shipment.serviceName },
        { label: "Destino", value: `${order.address.address}, ${order.address.comuna}` },
      ],
      actions: [
        { label: "Abrir pedido en el admin", href: `/admin/pedidos/${order.orderNumber}` },
        ...(key ? [{ label: "Descargar etiqueta (PDF)", href: `/api/envio/etiqueta?k=${encodeURIComponent(key)}`, variant: "outline" as const }] : []),
      ],
    }, { tags: { orderNumber: order.orderNumber } });
    if (!res.ok) console.error("[envios] aviso de etiqueta lista falló", order.orderNumber, res.error);
  } catch (error) {
    console.error("[envios] aviso de etiqueta lista falló", order.orderNumber, errText(error));
  }
}

async function notifyLabelFailed(order: Order, code: string, message: string) {
  try {
    await sendMail("admin_shipping_notice", serverEnv.mail.adminInbox, {
      subject: `No se pudo generar la etiqueta del pedido ${order.orderNumber}`,
      eyebrow: "Envíos",
      headline: "Etiqueta *pendiente*",
      message: `${message} Se reintentará sola (cada 5 minutos) cuando el error sea transitorio; si no, corrige el pedido o los ajustes y vuelve a intentarlo desde el admin.`,
      details: [
        { label: "Pedido", value: order.orderNumber },
        { label: "Código", value: code },
        { label: "Destino", value: `${order.address.address}, ${order.address.comuna}` },
      ],
      actions: [{ label: "Abrir pedido en el admin", href: `/admin/pedidos/${order.orderNumber}` }],
    }, { tags: { orderNumber: order.orderNumber } });
  } catch (error) {
    console.error("[envios] aviso de etiqueta fallida falló", order.orderNumber, errText(error));
  }
}

/** Marca idempotente en el ítem del pedido (solo el primero que la reclama envía el correo). */
async function claimOrderFlag(orderNumber: string, attr: "shippedNotifiedAt" | "deliveredNotifiedAt"): Promise<boolean> {
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("orders"),
        Key: { orderNumber },
        UpdateExpression: "SET #a = :at",
        ConditionExpression: "attribute_exists(orderNumber) AND attribute_not_exists(#a)",
        ExpressionAttributeNames: { "#a": attr },
        ExpressionAttributeValues: { ":at": new Date().toISOString() },
      }),
    );
    return true;
  } catch (error) {
    if (isConditionalFailure(error)) return false;
    throw error;
  }
}

/** Correo «Tu pedido va en camino» al cliente, con N.º de seguimiento y enlace. Una sola vez por pedido. */
export async function notifyShipped(orderNumber: string): Promise<void> {
  try {
    const order = await getOrder(orderNumber);
    if (!order || !(await claimOrderFlag(orderNumber, "shippedNotifiedAt"))) return;
    const res = await sendMail("order_shipped", order.customer.email, { order, etaText: deliveryEstimate(order.shipment) }, { tags: { orderNumber } });
    await addOrderNote(orderNumber, res.ok ? `Correo «Tu pedido va en camino» enviado a ${order.customer.email}` : `No se pudo enviar el correo de despacho: ${res.error ?? "bloqueado"}`, "chilexpress").catch(() => undefined);
  } catch (error) {
    console.error("[envios] correo de despacho falló", orderNumber, errText(error));
  }
}

async function notifyDelivered(orderNumber: string): Promise<void> {
  try {
    const order = await getOrder(orderNumber);
    if (!order || !(await claimOrderFlag(orderNumber, "deliveredNotifiedAt"))) return;
    const res = await sendMail("order_delivered", order.customer.email, { order }, { tags: { orderNumber } });
    await addOrderNote(orderNumber, res.ok ? `Correo de entrega enviado a ${order.customer.email}` : `No se pudo enviar el correo de entrega: ${res.error ?? "bloqueado"}`, "chilexpress").catch(() => undefined);
  } catch (error) {
    console.error("[envios] correo de entrega falló", orderNumber, errText(error));
  }
}

/* ——— ensureShipment ——— */

/** Backoff entre intentos de creación (solo ante 5xx / timeouts / red): 1 s y 3 s. */
const RETRY_DELAYS = [1000, 3000];

async function createWithRetry(order: Order, sender: ResolvedShippingSettings, certificateNumber: string | undefined) {
  let last: ChilexpressError | undefined;
  for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
    try {
      return await createShipment(
        order,
        { carrier: "chilexpress", serviceCode: order.shipment.serviceCode },
        {
          certificateNumber,
          sender: { name: sender.senderName, phone: sender.senderPhone, email: sender.senderEmail, address: sender.senderAddress },
        },
      );
    } catch (error) {
      last = toChilexpressError(error);
      if (!last.retryable || attempt === RETRY_DELAYS.length) throw last;
      await sleep(RETRY_DELAYS[attempt]);
    }
  }
  throw last ?? new ChilexpressError("CARRIER_ERROR", "No se pudo crear el envío.");
}

/** Datos de demostración del remitente: SOLO en el ambiente de PRUEBA, para poder probar el flujo sin datos reales. */
const TEST_SENDER = { senderPhone: "912345678", senderAddress: "Av. Providencia 1234" };

export async function ensureShipment(orderNumber: string, opts: EnsureOptions): Promise<EnsureResult> {
  const { actor, reason, force = false } = opts;
  try {
    const first = await getOrder(orderNumber);
    if (!first) return fail("ORDER_NOT_FOUND", "El pedido no existe.");
    if (!["paid", "preparing"].includes(first.status)) {
      return fail("INVALID_STATUS", `Solo se crean etiquetas de pedidos pagados o en preparación (este está «${first.status}»).`);
    }
    if (first.shipment.carrier !== "chilexpress") return fail("NOT_CHILEXPRESS", "El pedido no usa Chilexpress como transportista.");
    if (hasRealShipment(first.shipment) && !force) return { ok: true, shipment: first.shipment, created: false };
    if (force && reason === "auto") return fail("INVALID_REQUEST", "`force` solo se permite en modo manual.");

    const settings = await loadShippingSettings();
    if (reason === "auto" && !settings.shipping.autoLabel) return fail("AUTO_DISABLED", "La generación automática de etiquetas está desactivada en Ajustes.");

    // Sin credenciales de Envíos o sin TCC: modo simulado.
    if (!isEnabledEnv()) {
      if (reason === "auto") return fail("SIMULATED_MODE", "Chilexpress no está configurado (clave de Envíos o TCC): modo simulado.");
      if (hasRealShipment(first.shipment) || first.shipment.trackingNumber?.startsWith("SIM-")) return { ok: true, shipment: first.shipment, created: false, simulated: true };
      const sim = await createShipment(first, { carrier: "chilexpress", serviceCode: first.shipment.serviceCode });
      const after = await patchShipment(orderNumber, { set: sim, note: `Envío simulado creado (${sim.trackingNumber}): no existe en Chilexpress` }, actor);
      if (after.status === "paid") await setOrderStatus(orderNumber, "preparing", "Preparación iniciada al crear el envío", actor).catch(() => undefined);
      return { ok: true, shipment: after.shipment, created: true, simulated: true, warnings: ["Envío SIMULADO: no existe en Chilexpress (falta la clave de Envíos o la TCC)."] };
    }

    // Datos del remitente: en producción deben ser reales.
    let sender = settings.shipping;
    const problems = senderProblems(sender);
    const warnings: string[] = [];
    if (problems.length) {
      if (serverEnv.carriers.chilexpress.environment === "production") {
        const message = `Datos del remitente incompletos en Ajustes → Envíos (${problems.join(", ")}). No se crea la OT real hasta completarlos.`;
        await markPending(first, "SENDER_INCOMPLETE", message, actor);
        return fail("SENDER_INCOMPLETE", message);
      }
      sender = { ...sender, ...TEST_SENDER };
      warnings.push(`Remitente incompleto (${problems.join(", ")}): en PRUEBA se usaron datos de demostración.`);
    }

    const token = await acquireLock(`label:${orderNumber}`, 90_000);
    if (!token) return fail("LOCKED", "Ya se está generando la etiqueta de este pedido. Espera unos segundos.", true);
    try {
      const order = (await getOrder(orderNumber))!;
      if (hasRealShipment(order.shipment) && !force) return { ok: true, shipment: order.shipment, created: false };
      if (!["paid", "preparing"].includes(order.status)) return fail("INVALID_STATUS", `El pedido cambió a «${order.status}».`);

      const open = await getOpenCertificate().catch(() => null);
      const certificateNumber = open?.certificateNumber || undefined;
      let created: Partial<Shipment>;
      try {
        created = await createWithRetry(order, sender, certificateNumber);
      } catch (error) {
        const e = toChilexpressError(error);
        const attempts = (order.shipment.labelError?.attempts ?? 0) + 1;
        const firstOfKind = order.shipment.labelError?.code !== e.code;
        await patchShipment(
          orderNumber,
          {
            set: { labelPending: true, labelError: { code: e.code, message: e.message, at: new Date().toISOString(), attempts } },
            note: firstOfKind ? `Etiqueta Chilexpress pendiente: ${e.message}` : undefined,
          },
          actor,
        ).catch(() => undefined);
        await audit.log(actor, "shipping.label.failed", "order", orderNumber, { code: e.code, attempts });
        if (reason === "auto" && attempts === 1) await notifyLabelFailed(order, e.code, e.message);
        console.error("[envios] etiqueta falló", orderNumber, e.code, e.message);
        return fail(e.code, e.message, e.retryable);
      }

      const labelOk = Boolean(created.labelKey);
      const prev = order.shipment.trackingNumber;
      const after = await patchShipment(
        orderNumber,
        {
          set: { ...created, labelPending: !labelOk, labelError: labelOk ? undefined : { code: "LABEL_NOT_SAVED", message: "La OT se creó pero la etiqueta no se pudo guardar.", at: new Date().toISOString(), attempts: 1 } },
          unset: labelOk ? ["labelError"] : [],
          note: `Etiqueta Chilexpress generada · OT ${created.trackingNumber}${force && prev ? ` (la OT anterior ${prev} sigue vigente en Chilexpress)` : ""}`,
        },
        actor,
      );
      if (created.certificateNumber) await recordCertificateOrder(created.certificateNumber, orderNumber).catch((e) => warnings.push(`No se pudo registrar el certificado: ${errText(e)}`));
      await audit.log(actor, "shipping.label", "order", orderNumber, { ot: created.trackingNumber, certificate: created.certificateNumber, reason, force });
      if (after.status === "paid") await setOrderStatus(orderNumber, "preparing", "Preparación iniciada al generar la etiqueta", actor).catch(() => undefined);
      if (reason === "auto") await notifyLabelReady(after, after.shipment);
      if (!labelOk) warnings.push("La OT se creó pero la etiqueta no se guardó: no hay API para reimprimirla; contacta a soporte o regenera con «forzar».");
      return { ok: true, shipment: after.shipment, created: true, warnings: warnings.length ? warnings : undefined };
    } finally {
      await releaseLock(`label:${orderNumber}`, token);
    }
  } catch (error) {
    console.error("[envios] ensureShipment falló", orderNumber, errText(error));
    return fail("INTERNAL", "No se pudo generar la etiqueta por un error interno. Intenta de nuevo.", true);
  }
}

async function markPending(order: Order, code: string, message: string, actor: string) {
  if (order.shipment.labelError?.code === code) return;
  await patchShipment(order.orderNumber, { set: { labelPending: true, labelError: { code, message, at: new Date().toISOString(), attempts: (order.shipment.labelError?.attempts ?? 0) + 1 } }, note: `Etiqueta Chilexpress pendiente: ${message}` }, actor).catch(() => undefined);
}

/** Gancho de «pago confirmado» (ver `shippingHook` en repos/orders.ts). Nunca lanza. */
export async function onOrderPaid(order: Order): Promise<void> {
  try {
    const result = await ensureShipment(order.orderNumber, { actor: "system:auto", reason: "auto" });
    if (!result.ok && !["SIMULATED_MODE", "AUTO_DISABLED", "NOT_CHILEXPRESS"].includes(result.code)) {
      console.error("[envios] etiqueta automática no creada", order.orderNumber, result.code, result.error);
    }
  } catch (error) {
    console.error("[envios] gancho de etiqueta falló", order.orderNumber, errText(error));
  }
}

/** Pedidos pagados (o en preparación) de Chilexpress sin OT real: reintento por cron con backoff (5 min × 2ⁿ, máx. 2 h; 8 intentos). */
export async function retryPendingLabels(opts: { limit?: number } = {}): Promise<{ checked: number; created: number; failed: number; skipped: number }> {
  const stats = { checked: 0, created: 0, failed: 0, skipped: 0 };
  if (!isEnabledEnv()) return stats;
  const settings = await loadShippingSettings();
  if (!settings.shipping.autoLabel) return stats;
  const limit = opts.limit ?? 10;
  const cutoff = Date.now() - 14 * 24 * 3_600_000;
  const candidates: Order[] = [];
  for (const status of ["paid", "preparing"] as OrderStatus[]) {
    const { items } = await listOrders({ status, limit: 50 });
    candidates.push(...items);
  }
  for (const order of candidates) {
    if (stats.checked >= limit) break;
    const s = order.shipment;
    if (s.carrier !== "chilexpress" || hasRealShipment(s) || s.trackingNumber) continue;
    if (Date.parse(order.createdAt) < cutoff) continue;
    const err = s.labelError;
    if (err) {
      if (err.attempts >= 8) { stats.skipped++; continue; }
      const wait = Math.min(5 * 60_000 * 2 ** Math.max(0, err.attempts - 1), 2 * 3_600_000);
      if (Date.now() < Date.parse(err.at) + wait) { stats.skipped++; continue; }
    }
    stats.checked++;
    const r = await ensureShipment(order.orderNumber, { actor: "system:cron", reason: "auto" });
    if (r.ok && r.created) stats.created++;
    else if (!r.ok && r.code !== "LOCKED") stats.failed++;
  }
  return stats;
}

/* ——— Etiquetas: lectura, recorte y unión ——— */

/** Zona de la hoja A4 de Chilexpress donde está la etiqueta (verificado: 375×188 pt en x 35–410, y 619–807 de 595×842). */
const LABEL_BOX = { x: 30, y: 612, width: 386, height: 200 };
const A4 = { width: 595, height: 842 };

export type LabelResult = { ok: true; body: Uint8Array; key: string } | { ok: false; code: string; error: string };

function keyOf(order: Order): string | undefined {
  const s = order.shipment;
  if (s.labelKey && isLabelKey(s.labelKey)) return s.labelKey;
  const fromUrl = labelKeyFromUrl(s.labelUrl);
  if (fromUrl) return fromUrl;
  return s.trackingNumber && hasRealShipment(s) && /^\d+$/.test(s.trackingNumber) ? `private/labels/chilexpress/${s.trackingNumber}.pdf` : undefined;
}

/**
 * PDF de la etiqueta del pedido (A4, etiqueta arriba). Con `format: "thermal"` recorta la hoja a la etiqueta (~136×70 mm)
 * para impresoras térmicas. La API de Chilexpress no tiene una operación de reimpresión descubrible (ver README), así que
 * si falta el archivo la única salida es regenerar con `ensureShipment(…, { force: true })`.
 */
export async function getLabelPdf(orderNumber: string, opts: { format?: "a4" | "thermal" } = {}): Promise<LabelResult> {
  const order = await getOrder(orderNumber);
  if (!order) return { ok: false, code: "ORDER_NOT_FOUND", error: "El pedido no existe." };
  const key = keyOf(order);
  if (!key) return { ok: false, code: "NO_LABEL", error: "El pedido aún no tiene etiqueta." };
  const stored = await readLabel(key).catch(() => null);
  if (!stored || !isPdf(stored.body)) {
    return { ok: false, code: "LABEL_NOT_FOUND", error: "No encontramos el archivo de la etiqueta. Genera una nueva con «Regenerar etiqueta»." };
  }
  if (opts.format !== "thermal") return { ok: true, body: stored.body, key };
  const doc = await PDFDocument.load(stored.body);
  const page = doc.getPage(0);
  page.setMediaBox(LABEL_BOX.x, LABEL_BOX.y, LABEL_BOX.width, LABEL_BOX.height);
  page.setCropBox(LABEL_BOX.x, LABEL_BOX.y, LABEL_BOX.width, LABEL_BOX.height);
  for (let i = doc.getPageCount() - 1; i > 0; i--) doc.removePage(i);
  return { ok: true, body: await doc.save(), key };
}

export type MergeResult =
  | { ok: true; body: Uint8Array; included: string[]; missing: { orderNumber: string; code: string; error: string }[] }
  | { ok: false; code: string; error: string; missing: { orderNumber: string; code: string; error: string }[] };

/**
 * Une varias etiquetas en un solo PDF. `layout: "pages"` = una página A4 por etiqueta (tal como la entrega Chilexpress);
 * `"sheet"` = 4 etiquetas por hoja A4 para ahorrar papel en impresora normal.
 */
export async function mergeLabels(orderNumbers: string[], opts: { layout?: "pages" | "sheet" } = {}): Promise<MergeResult> {
  const unique = [...new Set(orderNumbers.map((n) => n.trim().toUpperCase()).filter(Boolean))].slice(0, 60);
  const missing: { orderNumber: string; code: string; error: string }[] = [];
  const parts: { orderNumber: string; body: Uint8Array }[] = [];
  for (const n of unique) {
    const r = await getLabelPdf(n);
    if (r.ok) parts.push({ orderNumber: n, body: r.body });
    else missing.push({ orderNumber: n, code: r.code, error: r.error });
  }
  if (!parts.length) return { ok: false, code: "NO_LABELS", error: "Ninguno de los pedidos tiene etiqueta para imprimir.", missing };
  const out = await PDFDocument.create();
  if (opts.layout === "sheet") {
    const slotH = LABEL_BOX.height + 8;
    const perSheet = Math.max(1, Math.floor((A4.height - 24) / slotH));
    let sheet = out.addPage([A4.width, A4.height]);
    let slot = 0;
    for (const part of parts) {
      const src = await PDFDocument.load(part.body);
      const embedded = await out.embedPage(src.getPage(0), { left: LABEL_BOX.x, bottom: LABEL_BOX.y, right: LABEL_BOX.x + LABEL_BOX.width, top: LABEL_BOX.y + LABEL_BOX.height });
      if (slot === perSheet) {
        sheet = out.addPage([A4.width, A4.height]);
        slot = 0;
      }
      sheet.drawPage(embedded, { x: 20, y: A4.height - 12 - (slot + 1) * slotH + 8, width: LABEL_BOX.width, height: LABEL_BOX.height });
      slot++;
    }
  } else {
    for (const part of parts) {
      const src = await PDFDocument.load(part.body);
      const [page] = await out.copyPages(src, [0]);
      out.addPage(page);
    }
  }
  return { ok: true, body: await out.save(), included: parts.map((p) => p.orderNumber), missing };
}

/* ——— Seguimiento automático ——— */

export type SyncResult = {
  checked: number;
  updated: number;
  shipped: string[];
  delivered: string[];
  incidents: string[];
  unavailable: number;
  errors: { orderNumber: string; code: string; error: string }[];
};

const CONCURRENCY = 3;
const TRACK_TIMEOUT_MS = 8000;

async function syncOne(order: Order, result: SyncResult) {
  const s = order.shipment;
  let tracking;
  try {
    tracking = await chilexpress.track(s.trackingNumber!, { reference: order.orderNumber }, timeoutSignal(TRACK_TIMEOUT_MS));
  } catch (error) {
    const e = toChilexpressError(error);
    if (e.code === "TRACKING_NOT_AVAILABLE") result.unavailable++;
    else result.errors.push({ orderNumber: order.orderNumber, code: e.code, error: e.message });
    return;
  }
  result.checked++;
  const events = tracking.events.map((e) => ({ at: e.at, status: e.text, location: e.location }));
  const changed = s.trackingStatus !== tracking.status || (s.events?.length ?? 0) !== events.length;
  const phase = tracking.phase ?? "unknown";
  const incident = phase === "incident" && s.incident !== tracking.status;

  if (changed || incident) {
    await patchShipment(order.orderNumber, { set: { trackingStatus: tracking.status, events, lastSyncAt: new Date().toISOString(), ...(phase === "incident" ? { incident: tracking.status } : {}) } }, "chilexpress");
    result.updated++;
  }
  if (incident) {
    result.incidents.push(order.orderNumber);
    await sendMail("admin_shipping_notice", serverEnv.mail.adminInbox, {
      subject: `Incidencia en el envío del pedido ${order.orderNumber}: ${tracking.status}`,
      eyebrow: "Envíos",
      headline: "Incidencia en un *envío*",
      message: `Chilexpress informó «${tracking.status}» para el pedido ${order.orderNumber}. Revisa el seguimiento y contacta a la clienta si hace falta.`,
      details: [
        { label: "Pedido", value: order.orderNumber },
        { label: "OT", value: s.trackingNumber ?? "" },
        { label: "Estado", value: tracking.status },
        { label: "Cliente", value: `${order.customer.firstName} ${order.customer.lastName} · ${order.customer.phone}` },
      ],
      actions: [{ label: "Abrir pedido en el admin", href: `/admin/pedidos/${order.orderNumber}` }, ...(s.trackingUrl ? [{ label: "Seguimiento Chilexpress", href: s.trackingUrl, variant: "outline" as const }] : [])],
    }, { tags: { orderNumber: order.orderNumber } }).catch((e) => console.error("[envios] aviso de incidencia falló", errText(e)));
  }

  // Transiciones de estado (actor «chilexpress»; la entrega dispara las comisiones de vendedoras vía setOrderStatus).
  let status = order.status;
  if ((phase === "in_transit" || phase === "delivered") && status === "preparing") {
    await setOrderStatus(order.orderNumber, "shipped", `Chilexpress registró el retiro del paquete (${tracking.status})`, "chilexpress");
    status = "shipped";
    result.shipped.push(order.orderNumber);
    await notifyShipped(order.orderNumber);
  }
  if (phase === "delivered" && status === "shipped") {
    await setOrderStatus(order.orderNumber, "delivered", `Entregado según Chilexpress${tracking.receiver ? ` (recibió ${tracking.receiver})` : ""}`, "chilexpress");
    result.delivered.push(order.orderNumber);
    await notifyDelivered(order.orderNumber);
  }
}

/**
 * Consulta Chilexpress por cada pedido con OT real en `preparing`/`shipped` (concurrencia 3, 8 s por consulta), guarda el
 * historial y avanza el estado: retirado → `shipped` (+ correo al cliente), entregado → `delivered`, incidencia → aviso al admin.
 * Chilexpress no tiene consulta múltiple descubrible (ver README): es una llamada por OT.
 */
export async function syncTracking(opts: { limit?: number } = {}): Promise<SyncResult> {
  const result: SyncResult = { checked: 0, updated: 0, shipped: [], delivered: [], incidents: [], unavailable: 0, errors: [] };
  if (!isEnabledEnv()) return result;
  const limit = Math.min(Math.max(opts.limit ?? 40, 1), 200);
  const queue: Order[] = [];
  for (const status of ["preparing", "shipped"] as OrderStatus[]) {
    const { items } = await listOrders({ status, limit });
    queue.push(...items.filter((o) => o.shipment.carrier === "chilexpress" && hasRealShipment(o.shipment) && /^\d+$/.test(o.shipment.trackingNumber ?? "")));
  }
  const work = queue.slice(0, limit);
  let index = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (index < work.length) {
        const order = work[index++];
        try {
          await syncOne(order, result);
        } catch (error) {
          result.errors.push({ orderNumber: order.orderNumber, code: "INTERNAL", error: errText(error) });
        }
      }
    }),
  );
  return result;
}
