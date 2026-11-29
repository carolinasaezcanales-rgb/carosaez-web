import { postgres } from "@/server/postgres";
/**
 * Orquestación del cobro con Webpay Plus: iniciar transacción, procesar el retorno
 * (4 casos de Transbank), notificar (idempotente) y reconciliar pedidos colgados.
 *
 * Reglas:
 *  - El pedido SIEMPRE se resuelve por buyOrder y se valida contra lo guardado en servidor
 *    (token, buyOrder, sessionId, monto); nunca se confía en lo que trae la URL de retorno.
 *  - Retorno repetido = no-op: no se vuelve a hacer commit, ni se duplican correos, stock ni métricas.
 *  - Si el cobro se aprobó pero no podemos honrar el pedido (monto distinto, pedido cancelado,
 *    pago duplicado) se anula automáticamente con `refund`.
 */
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { deliveryEstimate } from "@/components/checkout/delivery";
import { ddb, table } from "@/server/aws";
import { serverEnv } from "@/server/env";
import { sendMail } from "@/server/mail";
import { auditPayment } from "@/server/payments/audit";
import { reconcileMercadoPagoOrder } from "@/server/payments/mercadopago-flow";
import {
  commitTransaction,
  createTransaction,
  getTransactionStatus,
  isApproved,
  refund,
  type WebpayResult,
} from "@/server/payments/webpay";
import { consumeDiscount } from "@/server/repos/discounts";
import { sendMetaPurchase } from "@/server/tracking/meta-capi";
import { attachPayment, getOrder, listOrders, markPaidDetailed, setOrderStatus } from "@/server/repos/orders";
import { clearCart, markCartRecovered } from "@/server/repos/carts";
import { getProduct } from "@/server/repos/products";
import { getSettings } from "@/server/repos/settings";
import { getSubscriber, subscribe } from "@/server/repos/subscribers";
import type { Order } from "@/server/types";

export const RETURN_PATH = "/api/webpay/retorno";
const ORDER_NUMBER = /^CS-[0-9A-Z]{4,12}$/;
const BUY_ORDER = /^(CS-[0-9A-Z]{4,12})(?:-R(\d{1,2}))?$/;

/** buyOrder del intento n: el primero es el número de pedido; los reintentos añaden `-R2`, `-R3`… (≤ 26 chars). */
export const buyOrderFor = (orderNumber: string, attempt: number) => (attempt <= 1 ? orderNumber : `${orderNumber}-R${attempt}`);
export const orderNumberFromBuyOrder = (buyOrder: string | undefined | null) => BUY_ORDER.exec(buyOrder ?? "")?.[1] ?? null;
export const isOrderNumber = (value: string | undefined | null): value is string => ORDER_NUMBER.test(value ?? "");
const attemptOf = (buyOrder: string | undefined) => Number(BUY_ORDER.exec(buyOrder ?? "")?.[2] ?? 1);

export type PaymentRedirect = { url: string; token: string };

/** Crea la transacción en Webpay para el pedido y guarda token/buyOrder/sessionId en el pedido. */
export async function startWebpay(order: Order): Promise<PaymentRedirect> {
  const attempt = order.payment.buyOrder ? attemptOf(order.payment.buyOrder) + 1 : 1;
  const buyOrder = buyOrderFor(order.orderNumber, attempt);
  const sessionId = crypto.randomUUID();
  const created = await createTransaction({
    buyOrder,
    sessionId,
    amount: order.total,
    returnUrl: `${serverEnv.appUrl}${RETURN_PATH}`,
  });
  await attachPayment(order.orderNumber, { provider: "webpay", token: created.token, buyOrder, sessionId });
  await auditPayment("webpay.create", order.orderNumber, { buyOrder, amount: order.total, attempt, env: serverEnv.webpay.environment });
  return created;
}

/* ——————————————————————— Notificaciones (idempotentes) ——————————————————————— */

async function claimNotification(orderNumber: string): Promise<boolean> {
  if (process.env.DATABASE_URL) {
    const result = await postgres().query(
      `UPDATE store.orders SET document = document || jsonb_build_object('paidNotifiedAt', $2::text)
       WHERE "orderNumber" = $1 AND NOT document ? 'paidNotifiedAt'`,
      [orderNumber, new Date().toISOString()],
    );
    return result.rowCount === 1;
  }
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("orders"),
        Key: { orderNumber },
        UpdateExpression: "SET paidNotifiedAt = :at",
        ConditionExpression: "attribute_exists(orderNumber) AND attribute_not_exists(paidNotifiedAt)",
        ExpressionAttributeValues: { ":at": new Date().toISOString() },
      }),
    );
    return true;
  } catch (error) {
    if ((error as { name?: string }).name === "ConditionalCheckFailedException") return false;
    throw error;
  }
}

async function releaseNotificationClaim(orderNumber: string) {
  try {
    if (process.env.DATABASE_URL) {
      await postgres().query(`UPDATE store.orders SET document = document - 'paidNotifiedAt' WHERE "orderNumber" = $1`, [orderNumber]);
      return;
    }
    await ddb().send(new UpdateCommand({ TableName: table("orders"), Key: { orderNumber }, UpdateExpression: "REMOVE paidNotifiedAt" }));
  } catch {
    /* sin efecto: el siguiente reintento simplemente no reenviará */
  }
}

/**
 * Aviso a la casilla de administración cuando entra un pedido por TRANSFERENCIA (queda pendiente de pago):
 * trae el botón al pedido para revisar el depósito y marcarlo como pagado. No bloquea el checkout.
 */
export async function notifyAdminPendingTransfer(orderNumber: string): Promise<void> {
  try {
    const order = await getOrder(orderNumber);
    if (!order || order.status !== "pending_payment" || order.payment.provider !== "transferencia") return;
    const result = await sendMail("admin_new_order", serverEnv.mail.adminInbox, { order, etaText: deliveryEstimate(order.shipment) }, { tags: { orderNumber } });
    if (!result.ok) console.error("[pagos] aviso de transferencia al admin falló", orderNumber, result.error);
  } catch (error) {
    console.error("[pagos] notifyAdminPendingTransfer falló", orderNumber, error instanceof Error ? error.message : "");
  }
}

/**
 * Correos y avisos posteriores al pago. Se ejecuta tras responder (no bloquea) y es idempotente:
 * solo el primero que reclama `paidNotifiedAt` envía. Se llama al pagar con Webpay y cuando el admin
 * marca una transferencia como pagada.
 */
export async function notifyOrderPaid(orderNumber: string): Promise<void> {
  try {
    const order = await getOrder(orderNumber);
    if (!order || !["paid", "preparing", "shipped", "delivered"].includes(order.status)) return;
    if (!(await claimNotification(orderNumber))) return;

    // La bolsa guardada de la clienta (si la había) deja de contar como abandonada; no debe romper el resto del flujo.
    try {
      await markCartRecovered(order.customer.email);
      await clearCart(order.customer.email);
    } catch (error) {
      console.error("[pagos] no se pudo cerrar la bolsa guardada", orderNumber, error instanceof Error ? error.message : "");
    }

    // Compra a la API de Conversiones de Meta (no espera ni rompe nada si falla).
    void sendMetaPurchase(order);

    const etaText = deliveryEstimate(order.shipment);
    const mailData = { order, etaText };
    const customerMail = await sendMail("order_confirmation", order.customer.email, mailData, { tags: { orderNumber } });
    if (!customerMail.ok) {
      console.error("[pagos] correo de confirmación falló", orderNumber, customerMail.error);
      await releaseNotificationClaim(orderNumber);
    }
    const adminMail = await sendMail("admin_new_order", serverEnv.mail.adminInbox, mailData, { tags: { orderNumber } });
    if (!adminMail.ok) console.error("[pagos] aviso al admin falló", orderNumber, adminMail.error);

    if (order.newsletterOptIn) {
      try {
        const already = (await getSubscriber(order.customer.email))?.status === "subscribed";
        await subscribe(order.customer.email, "checkout");
        if (!already) await sendMail("newsletter_welcome", order.customer.email, { email: order.customer.email });
      } catch (error) {
        console.error("[pagos] suscripción newsletter falló", orderNumber, error instanceof Error ? error.message : "");
      }
    }

    await notifyLowStock(order);
  } catch (error) {
    console.error("[pagos] notifyOrderPaid falló", orderNumber, error instanceof Error ? error.message : "");
  }
}

async function notifyLowStock(order: Order) {
  const settings = await getSettings();
  const threshold = settings.lowStockThreshold;
  const items: { slug: string; name: string; stock: number; option?: string }[] = [];
  for (const line of order.lines) {
    const product = await getProduct(line.slug);
    if (!product) continue;
    const stock = product.stockByOption[line.option ?? "_"] ?? 0;
    // Solo cuando ESTA compra cruza el umbral (evita avisar en cada venta).
    if (stock <= threshold && stock + line.quantity > threshold) items.push({ slug: line.slug, name: line.name, stock, option: line.option });
  }
  if (items.length > 0) await sendMail("admin_low_stock", serverEnv.mail.adminInbox, { items, threshold });
}

/* ——————————————————————— Retorno de Webpay ——————————————————————— */

export type ReturnParams = {
  token_ws?: string | null;
  TBK_TOKEN?: string | null;
  TBK_ORDEN_COMPRA?: string | null;
  TBK_ID_SESION?: string | null;
};

export type ReturnOutcome = {
  /** Ruta interna a la que redirigir. */
  to: string;
  orderNumber?: string;
  /** true cuando hay que notificar (correos) tras responder. */
  notify?: boolean;
};

const confirmationUrl = (orderNumber: string) => `/checkout/confirmacion?pedido=${orderNumber}`;
const failedUrl = (reason: string, orderNumber?: string) =>
  `/checkout/pago-fallido?${orderNumber ? `pedido=${orderNumber}&` : ""}motivo=${reason}`;

const safe = (value: string | null | undefined) => (value ?? "").slice(0, 100);

/** Datos del pago aprobado para guardar en el pedido (sin PAN: solo los últimos 4). */
const paymentFrom = (order: Order, token: string, result: WebpayResult): Order["payment"] => ({
  provider: "webpay",
  token,
  buyOrder: result.buyOrder,
  sessionId: result.sessionId || order.payment.sessionId,
  authorizationCode: result.authorizationCode,
  cardLast4: result.cardLast4,
  paymentTypeCode: result.paymentTypeCode,
  installments: result.installmentsNumber || undefined,
  transactionDate: result.transactionDate,
  responseCode: result.responseCode,
  raw: { vci: result.vci, status: result.status, accountingDate: result.accountingDate, installmentsAmount: result.installmentsAmount },
});

async function failOrder(order: Order, note: string, payment?: Partial<Order["payment"]>) {
  if (order.status !== "pending_payment") return;
  if (payment) await attachPayment(order.orderNumber, { ...order.payment, ...payment });
  await setOrderStatus(order.orderNumber, "payment_failed", note, "system:webpay");
}

async function autoRefund(token: string, amount: number, orderNumber: string, why: string) {
  try {
    const r = await refund(token, amount);
    await auditPayment("webpay.refund.auto", orderNumber, { why, type: r.type, amount });
  } catch (error) {
    // Requiere acción manual: queda en el log con prioridad.
    console.error("[pagos] ALERTA anulación automática falló", orderNumber, why, error instanceof Error ? error.message : "");
    await auditPayment("webpay.refund.auto.failed", orderNumber, { why, amount });
  }
}

/** Resuelve cualquier retorno de Webpay (GET o POST) a una redirección. */
export async function processReturn(params: ReturnParams): Promise<ReturnOutcome> {
  const token = safe(params.token_ws);
  const tbkToken = safe(params.TBK_TOKEN);
  const tbkOrder = safe(params.TBK_ORDEN_COMPRA);
  const tbkSession = safe(params.TBK_ID_SESION);

  // Casos 2 y 3: el usuario anuló en el formulario de pago (TBK_TOKEN) o venció el tiempo (solo orden + sesión).
  // El caso 4 (error de formulario) llega con token_ws Y TBK_*: también es un pago que no se completó.
  if (tbkToken || (!token && tbkOrder)) {
    const orderNumber = orderNumberFromBuyOrder(tbkOrder);
    const reason = tbkToken ? "anulado" : "timeout";
    if (!orderNumber) return { to: failedUrl(reason) };
    const order = await getOrder(orderNumber);
    if (!order || order.payment.provider !== "webpay") return { to: failedUrl(reason) };
    // Solo cuenta si trae el intento vigente COMPLETO: orden de compra y sesión. La sesión es un valor al azar que
    // solo conocen Transbank y el navegador que fue a pagar (Transbank siempre la devuelve en estos tres casos).
    // Sin ella, o con otra, no se toca el pedido ni se entrega su cookie: con el puro número de pedido alguien podía
    // anular un pedido ajeno y ver su página de confirmación (nombre, correo, teléfono y dirección).
    const matches = order.payment.buyOrder === tbkOrder && Boolean(tbkSession) && order.payment.sessionId === tbkSession;
    if (!matches) return { to: failedUrl(reason) };
    if (order.status === "pending_payment") {
      await failOrder(order, reason === "anulado" ? "El cliente anuló el pago en Webpay." : "Venció el tiempo del formulario de pago en Webpay.");
      await auditPayment(`webpay.return.${reason}`, orderNumber);
    }
    return { to: failedUrl(reason, order.status === "paid" ? undefined : orderNumber), orderNumber };
  }

  if (!token) return { to: failedUrl("error") };

  // Caso 1: flujo normal. Primero commit (única forma de conocer buyOrder); si ya se hizo antes, se consulta el estado.
  let result: WebpayResult;
  try {
    result = await commitTransaction(token);
  } catch {
    try {
      result = await getTransactionStatus(token);
    } catch (error) {
      console.error("[pagos] commit y status fallaron", error instanceof Error ? error.message : "");
      return { to: failedUrl("verificando") };
    }
  }

  const orderNumber = orderNumberFromBuyOrder(result.buyOrder);
  const order = orderNumber ? await getOrder(orderNumber) : null;
  if (!orderNumber || !order || order.payment.provider !== "webpay") {
    console.error("[pagos] retorno sin pedido asociado", safe(result.buyOrder));
    if (isApproved(result)) await autoRefund(token, result.amount, safe(result.buyOrder), "pedido inexistente");
    return { to: failedUrl("error") };
  }

  const tokenMatches = order.payment.token === token;

  if (!isApproved(result)) {
    // INITIALIZED = el cliente nunca pagó (p. ej. commit con error de red): el pedido sigue pendiente y se puede reintentar.
    if (result.status === "INITIALIZED") return { to: failedUrl("verificando", orderNumber), orderNumber };
    if (tokenMatches && order.status === "pending_payment") {
      await failOrder(order, `Pago rechazado por el banco o la pasarela (código ${result.responseCode}).`, {
        responseCode: result.responseCode,
        paymentTypeCode: result.paymentTypeCode,
        cardLast4: result.cardLast4,
      });
      await auditPayment("webpay.return.rejected", orderNumber, { responseCode: result.responseCode, status: result.status });
    }
    return { to: failedUrl("rechazado", orderNumber), orderNumber };
  }

  // Aprobado por Transbank: validar contra el pedido guardado en servidor.
  if (result.amount !== order.total) {
    await auditPayment("webpay.return.mismatch", orderNumber, { expected: order.total, received: result.amount });
    await autoRefund(token, result.amount, orderNumber, "monto no coincide");
    await failOrder(order, "El monto autorizado no coincide con el pedido; se anuló el cargo.");
    return { to: failedUrl("rechazado", orderNumber), orderNumber };
  }

  if (order.status === "paid" || order.status === "preparing" || order.status === "shipped" || order.status === "delivered") {
    if (tokenMatches) return { to: confirmationUrl(orderNumber), orderNumber, notify: true }; // recarga del retorno
    // Otro token aprobado para un pedido ya pagado: doble cobro. Se anula el segundo.
    await autoRefund(token, result.amount, orderNumber, "pago duplicado");
    return { to: confirmationUrl(orderNumber), orderNumber, notify: true };
  }

  if (order.status !== "pending_payment") {
    // Pago llegó para un pedido ya fallado/cancelado (stock liberado): se devuelve el dinero.
    await autoRefund(token, result.amount, orderNumber, `pedido en estado ${order.status}`);
    return { to: failedUrl("expirado", orderNumber), orderNumber };
  }

  try {
    const { changed } = await markPaidDetailed(orderNumber, paymentFrom(order, token, result));
    // El uso del código de descuento se cuenta una sola vez: solo en la llamada que realmente marcó el pago.
    if (changed && order.discount) await consumeDiscount(order.discount.code).catch(() => undefined);
  } catch (error) {
    console.error("[pagos] ALERTA cobro aprobado pero markPaid falló", orderNumber, error instanceof Error ? error.message : "");
    await auditPayment("webpay.markpaid.failed", orderNumber, { authorizationCode: result.authorizationCode });
    return { to: failedUrl("verificando", orderNumber), orderNumber };
  }
  await auditPayment("webpay.paid", orderNumber, {
    authorizationCode: result.authorizationCode,
    paymentTypeCode: result.paymentTypeCode,
    installments: result.installmentsNumber,
    amount: result.amount,
  });
  return { to: confirmationUrl(orderNumber), orderNumber, notify: true };
}

/* ——————————————————————— Reconciliación ——————————————————————— */

let lastSweep = 0;

/** Mercado Pago: un pedido pendiente se consulta desde los 2 minutos (por si no llegaron ni el retorno ni el webhook). */
const MP_RECONCILE_AFTER_MINUTES = 2;

/**
 * Cierra pedidos Webpay que quedaron en `pending_payment` (el cliente cerró la ventana sin volver):
 * si Transbank dice AUTHORIZED se marca pagado; si no, `payment_failed` y se libera el stock.
 * Los de Mercado Pago se consultan por referencia externa: con un pago aprobado se marcan pagados a cualquier edad;
 * sin pago se cierran solo cuando venció su plazo para pagar (nunca antes, aunque la pasada sea forzada), y si
 * Mercado Pago no responde quedan como están.
 * Throttled a una vez cada 5 minutos por instancia. También se puede llamar desde el admin.
 */
export async function reconcilePendingOrders(opts: { force?: boolean; olderThanMinutes?: number } = {}): Promise<{ checked: number; paid: number; failed: number }> {
  const now = Date.now();
  if (!opts.force && now - lastSweep < 5 * 60_000) return { checked: 0, paid: 0, failed: 0 };
  lastSweep = now;
  const cutoff = now - (opts.olderThanMinutes ?? 30) * 60_000;
  const stats = { checked: 0, paid: 0, failed: 0 };
  const { items } = await listOrders({ status: "pending_payment", limit: 50 });
  const mercadoPagoCutoff = now - Math.min(opts.olderThanMinutes ?? 30, MP_RECONCILE_AFTER_MINUTES) * 60_000;
  for (const order of items) {
    if (order.payment.provider === "mercadopago") {
      if (Date.parse(order.createdAt) > mercadoPagoCutoff) continue;
      stats.checked++;
      try {
        const settled = await reconcileMercadoPagoOrder(order, now);
        if (settled.notify) await notifyOrderPaid(order.orderNumber);
        if (settled.result === "paid") {
          await auditPayment("mercadopago.reconciled.paid", order.orderNumber);
          stats.paid++;
        } else if (settled.result === "closed") {
          stats.failed++;
        }
      } catch (error) {
        // Sin respuesta de Mercado Pago no se sabe si pagó: el pedido sigue pendiente y se reintenta en la próxima pasada.
        console.error("[pagos] no se pudo conciliar con Mercado Pago", order.orderNumber, error instanceof Error ? error.message : "");
      }
      continue;
    }
    if (order.payment.provider !== "webpay" || !order.payment.token) continue;
    if (Date.parse(order.createdAt) > cutoff) continue;
    stats.checked++;
    try {
      const status = await getTransactionStatus(order.payment.token);
      if (isApproved(status) && status.amount === order.total) {
        const { changed } = await markPaidDetailed(order.orderNumber, paymentFrom(order, order.payment.token, status));
        if (changed && order.discount) await consumeDiscount(order.discount.code).catch(() => undefined);
        await auditPayment("webpay.reconciled.paid", order.orderNumber);
        await notifyOrderPaid(order.orderNumber);
        stats.paid++;
      } else {
        await failOrder(order, "Pago no completado (venció la sesión de pago).");
        await auditPayment("webpay.reconciled.failed", order.orderNumber, { status: status.status });
        stats.failed++;
      }
    } catch {
      // status falla si el token expiró sin uso: el pago nunca se hizo.
      await failOrder(order, "Pago no completado (venció la sesión de pago).").catch(() => undefined);
      stats.failed++;
    }
  }
  return stats;
}
