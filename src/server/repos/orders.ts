import { updateOrderStock } from "./order-stock-postgres";
import { transaction, postgres } from "@/server/postgres";
/**
 * Pedidos (tabla carosaez-orders, pk `orderNumber`; GSI byCustomer y byStatus).
 *
 * Garantías:
 *  - Número de pedido con contador atómico (tabla counters).
 *  - Reserva de stock y creación del pedido en UNA transacción: nunca hay sobreventa.
 *  - Cancelar / fallar un pedido devuelve el stock en la misma transacción que cambia el estado.
 *  - Transiciones de estado validadas (ver domain.ts) con bloqueo optimista por `updatedAt`.
 *  - `markPaid` es idempotente y actualiza las métricas del cliente exactamente una vez.
 */
import {
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
  type TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";
import { z } from "zod";
import { ddb, table } from "@/server/aws";
import type { Order, OrderLine, OrderStatus, Shipment } from "../types";
import { audit } from "./audit";
import {
  canTransition,
  groupStock,
  isPaidOrLater,
  isRevenueStatus,
  normalizeOrderNumber,
  orderNumberFromCounter,
  releasesStock,
} from "./domain";
import { InvalidTransitionError, NotFoundError, OutOfStockError, ValidationError, type StockShortage } from "./errors";
import { productsTableIsEmpty } from "./products";
import {
  cancellationReasons,
  clampLimit,
  decodeCursor,
  describeError,
  encodeCursor,
  isConditionalFailure,
  isTransactionCancelled,
  normalizeEmail,
  nowIso,
  queryAll,
  revalidate,
  scanAll,
} from "./util";

type TransactItem = NonNullable<TransactWriteCommandInput["TransactItems"]>[number];
type StoredOrder = Order & { customerEmail: string };

export type NewOrderInput = Omit<Order, "orderNumber" | "createdAt" | "updatedAt" | "timeline" | "stockReserved">;

const MAX_RETRIES = 4;

const lineSchema = z.object({
  slug: z.string().min(1),
  quantity: z.number().int().min(1).max(1000),
  unitPrice: z.number().int().min(0),
  lineTotal: z.number().int().min(0),
});

/* ——— conversión ——— */

function toOrder(item: StoredOrder | Order | undefined | null): Order | null {
  if (!item) return null;
  const { customerEmail: _customerEmail, ...order } = item as StoredOrder;
  return order;
}

/* ——— contador y stock ——— */

async function nextOrderNumber(): Promise<string> {
  const out = await ddb().send(
    new UpdateCommand({
      TableName: table("counters"),
      Key: { name: "orders" },
      UpdateExpression: "ADD #n :one",
      ExpressionAttributeNames: { "#n": "value" },
      ExpressionAttributeValues: { ":one": 1 },
      ReturnValues: "UPDATED_NEW",
    }),
  );
  return orderNumberFromCounter(Number(out.Attributes?.value));
}

/** Un Update por producto (DynamoDB no admite dos acciones sobre el mismo ítem en una transacción). */
function stockItems(lines: Pick<OrderLine, "slug" | "option" | "quantity">[], mode: "reserve" | "release"): TransactItem[] {
  const items: TransactItem[] = [];
  for (const [slug, options] of groupStock(lines)) {
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = mode === "release" ? { ":zero": 0 } : {};
    const sets: string[] = [];
    const conds: string[] = [];
    let i = 0;
    for (const [option, quantity] of options) {
      names[`#o${i}`] = option;
      values[`:q${i}`] = quantity;
      if (mode === "reserve") {
        sets.push(`stockByOption.#o${i} = stockByOption.#o${i} - :q${i}`);
        conds.push(`stockByOption.#o${i} >= :q${i}`);
      } else {
        sets.push(`stockByOption.#o${i} = if_not_exists(stockByOption.#o${i}, :zero) + :q${i}`);
      }
      i++;
    }
    if (mode === "reserve") {
      names["#status"] = "status";
      values[":active"] = "active";
      conds.unshift("#status = :active");
    }
    items.push({
      Update: {
        TableName: table("products"),
        Key: { slug },
        UpdateExpression: `SET ${sets.join(", ")}`,
        ConditionExpression: mode === "reserve" ? conds.join(" AND ") : "attribute_exists(slug)",
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
      },
    });
  }
  return items;
}

/** Explica por qué falló la reserva (producto inexistente, inactivo o sin unidades). */
async function diagnoseShortages(lines: OrderLine[]): Promise<StockShortage[]> {
  const shortages: StockShortage[] = [];
  for (const [slug, options] of groupStock(lines)) {
    const out = await ddb().send(new GetCommand({ TableName: table("products"), Key: { slug } }));
    const product = out.Item as { status?: string; stockByOption?: Record<string, number> } | undefined;
    for (const [option, requested] of options) {
      const available = product && product.status === "active" ? Number(product.stockByOption?.[option] ?? 0) : 0;
      if (available < requested) shortages.push({ slug, option: option === "_" ? undefined : option, requested, available });
    }
  }
  return shortages;
}

/* ——— lectura ——— */

export async function getOrder(orderNumber: string): Promise<Order | null> {
  if (process.env.DATABASE_URL) {
    const { rows } = await postgres().query('SELECT document FROM store.orders WHERE "orderNumber" = $1', [normalizeOrderNumber(orderNumber)]);
    return toOrder(rows[0]?.document);
  }
  const out = await ddb().send(
    new GetCommand({ TableName: table("orders"), Key: { orderNumber: normalizeOrderNumber(orderNumber) } }),
  );
  return toOrder(out.Item as StoredOrder | undefined);
}

/**
 * Lista pedidos más recientes primero. Con `email` usa byCustomer, con `status` byStatus;
 * sin filtros recorre la tabla y ordena (volumen de una tienda pequeña). `cursor` es opaco.
 */
export async function listOrders(opts: {
  status?: OrderStatus;
  email?: string;
  limit?: number;
  cursor?: string;
}): Promise<{ items: Order[]; cursor?: string }> {
  const limit = clampLimit(opts.limit, 25);

  if (process.env.DATABASE_URL) {
    const after = decodeCursor(opts.cursor);
    const { rows } = await postgres().query(
      `SELECT document FROM store.orders
       WHERE ($1::text IS NULL OR document->>'customerEmail' = $1)
         AND ($2::text IS NULL OR document->>'status' = $2)
         AND ($3::text IS NULL OR (document->>'createdAt', "orderNumber") < ($3, $4))
       ORDER BY document->>'createdAt' DESC, "orderNumber" DESC LIMIT $5`,
      [opts.email ? normalizeEmail(opts.email) : null, opts.status, after?.c ?? after?.createdAt,
       after?.n ?? after?.orderNumber, limit + 1],
    );
    const items = rows.slice(0, limit).map(row => toOrder(row.document)!);
    const last = items.at(-1);
    return { items, cursor: rows.length > limit && last ? encodeCursor({ c: last.createdAt, n: last.orderNumber }) : undefined };
  }
  if (opts.email || opts.status) {
    const byEmail = Boolean(opts.email);
    const items: StoredOrder[] = [];
    let key = decodeCursor(opts.cursor);
    for (let guard = 0; guard < 40; guard++) {
      const out = await ddb().send(
        new QueryCommand({
          TableName: table("orders"),
          IndexName: byEmail ? "byCustomer" : "byStatus",
          KeyConditionExpression: byEmail ? "customerEmail = :k" : "#s = :k",
          ...(byEmail && opts.status ? { FilterExpression: "#s = :st" } : {}),
          ...(!byEmail || opts.status ? { ExpressionAttributeNames: { "#s": "status" } } : {}),
          ExpressionAttributeValues: {
            ":k": byEmail ? normalizeEmail(opts.email!) : opts.status,
            ...(byEmail && opts.status ? { ":st": opts.status } : {}),
          },
          ScanIndexForward: false,
          Limit: Math.max(limit - items.length, 1) + (byEmail && opts.status ? 25 : 0),
          ExclusiveStartKey: key,
        }),
      );
      items.push(...((out.Items ?? []) as StoredOrder[]));
      key = out.LastEvaluatedKey;
      if (!key || items.length >= limit) break;
    }
    // Si juntamos de más (filtro), cortamos y el cursor se rearma desde el último devuelto.
    if (items.length > limit) {
      const page = items.slice(0, limit);
      const last = page[page.length - 1];
      const cursorKey = byEmail
        ? { orderNumber: last.orderNumber, customerEmail: last.customerEmail, createdAt: last.createdAt }
        : { orderNumber: last.orderNumber, status: last.status, createdAt: last.createdAt };
      return { items: page.map((i) => toOrder(i)!), cursor: encodeCursor(cursorKey) };
    }
    return { items: items.map((i) => toOrder(i)!), cursor: encodeCursor(key) };
  }

  // Sin filtros: orden global por createdAt desc con cursor keyset (createdAt|orderNumber).
  const all = await scanAll<StoredOrder>({ TableName: table("orders") });
  all.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.orderNumber.localeCompare(a.orderNumber));
  const after = decodeCursor(opts.cursor) as { c?: string; n?: string } | undefined;
  const start = after?.c
    ? all.findIndex((o) => o.createdAt < after.c! || (o.createdAt === after.c && o.orderNumber < (after.n ?? "")))
    : 0;
  const slice = start < 0 ? [] : all.slice(start, start + limit);
  const last = slice[slice.length - 1];
  const hasMore = start >= 0 && start + limit < all.length;
  return {
    items: slice.map((i) => toOrder(i)!),
    cursor: hasMore && last ? encodeCursor({ c: last.createdAt, n: last.orderNumber }) : undefined,
  };
}

/* ——— creación ——— */

/**
 * Crea el pedido: genera el número, reserva stock (condicional, atómico) y registra la línea de tiempo.
 * Lanza `OutOfStockError` (con el detalle por línea) si alguna línea no tiene unidades o el producto
 * está oculto. Si el catálogo de DynamoDB aún está vacío (modo respaldo) no hay stock que reservar.
 */
export async function createOrder(input: NewOrderInput): Promise<Order> {
  if (!input.lines?.length) throw new ValidationError("El pedido no tiene productos.");
  for (const line of input.lines) {
    const parsed = lineSchema.safeParse(line);
    if (!parsed.success) throw new ValidationError(`Línea de pedido inválida (${line.slug}).`);
  }
  if (!input.customer?.email) throw new ValidationError("Falta el correo del cliente.");

  const now = nowIso();
  const status: OrderStatus = input.status ?? "pending_payment";
  const makeOrder = (orderNumber: string, stockReserved: boolean): Order => ({
    ...input, orderNumber, status, stockReserved,
    customer: { ...input.customer, email: normalizeEmail(input.customer.email) },
    createdAt: now, updatedAt: now,
    timeline: [{ at: now, status, note: "Pedido creado", by: "system" }],
  });

  if (process.env.DATABASE_URL) {
    const order = await transaction(async client => {
      await updateOrderStock(client, input.lines, true);
      for (;;) {
        const { rows } = await client.query("SELECT store.next_order_counter() AS n");
        const candidate = makeOrder(orderNumberFromCounter(Number(rows[0].n)), true);
        const inserted = await client.query(
          'INSERT INTO store.orders (document) VALUES ($1) ON CONFLICT ("orderNumber") DO NOTHING',
          [{ ...candidate, customerEmail: candidate.customer.email }],
        );
        if (inserted.rowCount) return candidate;
      }
    });
    await revalidate("products", ...new Set(order.lines.map(line => `product:${line.slug}`)));
    return order;
  }
  const emptyCatalog = (await productsTableIsEmpty()) === true;
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    const order = makeOrder(await nextOrderNumber(), !emptyCatalog);
    const item: StoredOrder = { ...order, customerEmail: order.customer.email };
    const items: TransactItem[] = [
      ...(emptyCatalog ? [] : stockItems(order.lines, "reserve")),
      {
        Put: {
          TableName: table("orders"),
          Item: item,
          ConditionExpression: "attribute_not_exists(orderNumber)",
        },
      },
    ];
    try {
      await ddb().send(new TransactWriteCommand({ TransactItems: items }));
      if (!emptyCatalog) await revalidate("products", ...new Set(order.lines.map((l) => `product:${l.slug}`)));
      return order;
    } catch (error) {
      lastError = error;
      if (!isTransactionCancelled(error)) throw error;
      const reasons = cancellationReasons(error);
      const orderPutIndex = items.length - 1;
      // Choque de número (casi imposible): reintentar con otro número.
      if (reasons[orderPutIndex] === "ConditionalCheckFailed" && reasons.slice(0, orderPutIndex).every((r) => r === "None")) {
        continue;
      }
      const shortages = await diagnoseShortages(order.lines);
      throw new OutOfStockError(shortages.length ? shortages : order.lines.map((l) => ({ slug: l.slug, option: l.option, requested: l.quantity, available: 0 })));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("No se pudo crear el pedido.");
}

/* ——— cambios de estado ——— */

type Change = {
  patch: Partial<Order>;
  timeline?: Order["timeline"];
  /** Otras escrituras que deben ocurrir en la misma transacción. */
  extra?: TransactItem[];
  metrics?: 1 | -1;
};

/**
 * Aplica un cambio con bloqueo optimista (`updatedAt` y, opcionalmente, estado esperado).
 * Devuelve el pedido actualizado, o `null` si otro proceso lo modificó antes (el llamador relee y reintenta).
 */
async function commit(order: Order, change: Change): Promise<Order | null> {
  const now = nowIso();
  if (process.env.DATABASE_URL) {
    const next = { ...order, ...change.patch, updatedAt: now, timeline: [...order.timeline, ...(change.timeline ?? [])] };
    return transaction(async client => {
      const updated = await client.query(
        `UPDATE store.orders SET document = (document || $2::jsonb)
         WHERE "orderNumber" = $1 AND (document - 'customerEmail') = $3::jsonb`,
        [order.orderNumber, next, order],
      );
      if (!updated.rowCount) return null;
      if (order.stockReserved && next.stockReserved === false) await updateOrderStock(client, order.lines, false);
      const sign = change.metrics;
      if (sign) {
        const c = order.customer;
        const defaults = { email: normalizeEmail(c.email), firstName: c.firstName, lastName: c.lastName,
          phone: c.phone, rut: c.rut, addresses: [], createdAt: now, marketingOptIn: order.newsletterOptIn,
          ordersCount: sign, totalSpent: sign * order.total };
        await client.query(
          `INSERT INTO store.customers (document) VALUES ($1)
           ON CONFLICT (email) DO UPDATE SET document = EXCLUDED.document || customers.document ||
             jsonb_build_object('ordersCount', COALESCE((customers.document->>'ordersCount')::int,0) + $2::int,
                                'totalSpent', COALESCE((customers.document->>'totalSpent')::numeric,0) + $3::numeric)`,
          [defaults, sign, sign * order.total],
        );
      }
      return next;
    });
  }
  const names: Record<string, string> = { "#u": "updatedAt" };
  const values: Record<string, unknown> = { ":now": now, ":prev": order.updatedAt };
  const sets = ["#u = :now"];
  Object.entries(change.patch).forEach(([k, v], i) => {
    if (v === undefined) return;
    names[`#p${i}`] = k;
    values[`:p${i}`] = v;
    sets.push(`#p${i} = :p${i}`);
  });
  const timeline = change.timeline ?? [];
  if (timeline.length) {
    names["#tl"] = "timeline";
    values[":tl"] = timeline;
    sets.push("#tl = list_append(#tl, :tl)");
  }
  const update = {
    TableName: table("orders"),
    Key: { orderNumber: order.orderNumber },
    UpdateExpression: `SET ${sets.join(", ")}`,
    ConditionExpression: "#u = :prev",
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
  };
  try {
    if (change.extra?.length) {
      await ddb().send(new TransactWriteCommand({ TransactItems: [{ Update: update }, ...change.extra] }));
    } else {
      await ddb().send(new UpdateCommand(update));
    }
  } catch (error) {
    if (isConditionalFailure(error) || isTransactionCancelled(error)) return null;
    throw error;
  }
  return { ...order, ...change.patch, updatedAt: now, timeline: [...order.timeline, ...timeline] };
}

async function mutate(orderNumber: string, build: (order: Order) => Change | Order): Promise<Order> {
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const order = await getOrder(orderNumber);
    if (!order) throw new NotFoundError(`El pedido ${normalizeOrderNumber(orderNumber)}`);
    const change = build(order);
    // `build` devuelve el pedido tal cual cuando no hay nada que hacer (idempotencia).
    if ("orderNumber" in change) return change;
    const next = await commit(order, change);
    if (next) return next;
  }
  throw new Error(`No se pudo actualizar el pedido ${orderNumber}: se modificó simultáneamente.`);
}

function customerMetricsItem(order: Order, sign: 1 | -1): TransactItem {
  const now = nowIso();
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = {
    ":empty": [],
    ":now": now,
    ":mo": order.newsletterOptIn,
    ":n": sign,
    ":t": sign * order.total,
  };
  const sets = [
    "addresses = if_not_exists(addresses, :empty)",
    "createdAt = if_not_exists(createdAt, :now)",
    "marketingOptIn = if_not_exists(marketingOptIn, :mo)",
  ];
  const c = order.customer;
  (["firstName", "lastName", "phone", "rut"] as const).forEach((field, i) => {
    if (!c[field]) return;
    names[`#f${i}`] = field;
    values[`:f${i}`] = c[field];
    sets.push(`#f${i} = if_not_exists(#f${i}, :f${i})`);
  });
  return {
    Update: {
      TableName: table("customers"),
      Key: { email: normalizeEmail(c.email) },
      UpdateExpression: `SET ${sets.join(", ")} ADD ordersCount :n, totalSpent :t`,
      ...(Object.keys(names).length ? { ExpressionAttributeNames: names } : {}),
      ExpressionAttributeValues: values,
    },
  };
}

/**
 * Gancho del programa de vendedoras. Solo actúa en pedidos con atribución. Defensivo: un fallo de ese módulo
 * NUNCA rompe un pago ni un cambio de estado (se registra y se sigue). Es idempotente, así que un reintento del
 * retorno de Webpay o un doble clic del admin no duplican comisiones ni correos.
 */
async function sellerProgramHook(order: Order, event: { paid: true } | { status: OrderStatus }) {
  if (!order.attribution) return;
  try {
    const sellers = await import("../sellers/attribution");
    if ("paid" in event) await sellers.onOrderPaid(order);
    else await sellers.onOrderStatus(order, event.status);
  } catch (error) {
    console.error("[sellers] gancho de comisiones falló", order.orderNumber, describeError(error));
  }
}

/**
 * Gancho de envíos: al confirmarse el pago crea la OT y la etiqueta de Chilexpress (si `settings.shipping.autoLabel`
 * está activo y hay claves y TCC). Se dispara SIN esperar (no demora el retorno de Webpay) y es defensivo: un fallo
 * jamás rompe el pago ni el cambio de estado; deja el pedido con «etiqueta pendiente» para el reintento (cron / admin).
 */
function shippingHook(order: Order) {
  if (order.shipment?.carrier !== "chilexpress") return;
  void import("../shipping/fulfillment")
    .then((m) => m.onOrderPaid(order))
    .catch((error) => console.error("[envios] gancho de etiqueta falló", order.orderNumber, describeError(error)));
}

/**
 * Cambia el estado validando la transición. Idempotente si ya está en ese estado.
 * Cancelar o marcar como fallido devuelve el stock reservado (misma transacción).
 */
export async function setOrderStatus(orderNumber: string, status: OrderStatus, note?: string, actor = "system"): Promise<Order> {
  const released: { lines: Order["lines"] | null } = { lines: null };
  let changedStatus = false;
  const result = await mutate(orderNumber, (order) => {
    changedStatus = false;
    if (order.status === status) return order;
    if (!canTransition(order.status, status)) throw new InvalidTransitionError(order.status, status);
    const now = nowIso();
    const patch: Partial<Order> = { status };
    const extra: TransactItem[] = [];
    released.lines = null;
    changedStatus = true;

    if (releasesStock(status) && order.stockReserved) {
      patch.stockReserved = false;
      extra.push(...stockItems(order.lines, "release"));
      released.lines = order.lines;
    }
    if (status === "shipped") patch.shipment = { ...order.shipment, shippedAt: order.shipment.shippedAt ?? now };
    if (status === "delivered") patch.shipment = { ...order.shipment, deliveredAt: order.shipment.deliveredAt ?? now };
    // Una venta cobrada que se anula o reembolsa deja de contar en las métricas del cliente.
    const reverseMetrics = (status === "cancelled" || status === "refunded") && isRevenueStatus(order.status);
    if (reverseMetrics) {
      extra.push(customerMetricsItem(order, -1));
    }
    return { patch, timeline: [{ at: now, status, note, by: actor }], extra, metrics: reverseMetrics ? -1 : undefined };
  });

  if (released.lines) await revalidate("products", ...new Set(released.lines.map((l) => `product:${l.slug}`)));
  await audit.log(actor, "order.status", "order", result.orderNumber, { status, note });
  if (changedStatus) await sellerProgramHook(result, { status });
  return result;
}

/** Fusiona campos de pago en el pedido (token, tarjeta, código de autorización…). */
export async function attachPayment(orderNumber: string, payment: Order["payment"]): Promise<Order> {
  return mutate(orderNumber, (order) => ({
    patch: { payment: { ...order.payment, ...stripUndefined(payment) } },
  }));
}

/** Fusiona datos del envío (tracking, etiqueta, OT). No cambia el estado del pedido. */
export async function attachShipment(orderNumber: string, patch: Partial<Shipment>, actor = "system"): Promise<Order> {
  const next = await mutate(orderNumber, (order) => ({
    patch: { shipment: { ...order.shipment, ...stripUndefined(patch) } },
    timeline: patch.trackingNumber && patch.trackingNumber !== order.shipment.trackingNumber
      ? [{ at: nowIso(), status: "note", note: `Seguimiento ${order.shipment.carrier}: ${patch.trackingNumber}`, by: actor }]
      : [],
  }));
  if (patch.trackingNumber) await audit.log(actor, "order.shipment", "order", next.orderNumber, { trackingNumber: patch.trackingNumber });
  return next;
}

/**
 * Actualiza el envío con control de qué campos se fijan y cuáles se borran (`attachShipment` no puede borrar campos).
 * Opcionalmente agrega una nota al historial. No cambia el estado del pedido.
 */
export async function patchShipment(
  orderNumber: string,
  change: { set?: Partial<Shipment>; unset?: (keyof Shipment)[]; note?: string },
  actor = "system",
): Promise<Order> {
  return mutate(orderNumber, (order) => {
    const shipment = { ...order.shipment, ...stripUndefined(change.set ?? {}) } as Shipment;
    for (const key of change.unset ?? []) delete shipment[key];
    return {
      patch: { shipment },
      timeline: change.note ? [{ at: nowIso(), status: "note" as const, note: change.note.slice(0, 1000), by: actor }] : [],
    };
  });
}

/**
 * Marca el pedido como pagado. Idempotente: si ya está pagado (o más avanzado) devuelve el pedido sin
 * tocar nada, así una recarga del retorno de Webpay no duplica métricas ni correos (el llamador puede
 * comparar `order.timeline` / usar `wasAlreadyPaid`). Actualiza ordersCount/totalSpent del cliente.
 */
export async function markPaid(orderNumber: string, payment: Order["payment"]): Promise<Order> {
  const result = await markPaidDetailed(orderNumber, payment);
  return result.order;
}

/** Igual que `markPaid` pero indica si esta llamada fue la que realizó el pago (para disparar correos una sola vez). */
export async function markPaidDetailed(
  orderNumber: string,
  payment: Order["payment"],
): Promise<{ order: Order; changed: boolean }> {
  let changed = false;
  const order = await mutate(orderNumber, (current) => {
    changed = false;
    if (isPaidOrLater(current.status)) return current;
    if (current.status !== "pending_payment") throw new InvalidTransitionError(current.status, "paid");
    changed = true;
    return {
      patch: { status: "paid", payment: { ...current.payment, ...stripUndefined(payment) } },
      timeline: [{ at: nowIso(), status: "paid", note: "Pago confirmado", by: "system" }],
      extra: [customerMetricsItem(current, 1)],
      metrics: 1,
    };
  });
  if (changed) await audit.log("system", "order.paid", "order", order.orderNumber, { total: order.total });
  // También en reintentos (changed=false): la comisión se crea de forma idempotente y así no se pierde si el
  // primer intento murió después de marcar el pago.
  if (isPaidOrLater(order.status)) await sellerProgramHook(order, { paid: true });
  if (changed) shippingHook(order);
  return { order, changed };
}

export async function addOrderNote(orderNumber: string, note: string, actor: string): Promise<Order> {
  const text = note.trim();
  if (!text) throw new ValidationError("La nota está vacía.");
  return mutate(orderNumber, () => ({
    patch: {},
    timeline: [{ at: nowIso(), status: "note", note: text.slice(0, 1000), by: actor }],
  }));
}

/** Guarda las notas internas del equipo (campo `internalNotes`). */
export async function setInternalNotes(orderNumber: string, notes: string, actor: string): Promise<Order> {
  const next = await mutate(orderNumber, () => ({ patch: { internalNotes: notes.slice(0, 4000) } }));
  await audit.log(actor, "order.notes", "order", next.orderNumber);
  return next;
}

/**
 * Libera el stock de pedidos que nunca se pagaron: Webpay sin retorno tras `webpayMinutes` y
 * transferencias sin confirmar tras `transferHours`. Pensado para un cron o para ejecutarse al abrir el admin.
 */
export async function expirePendingOrders(
  opts: { webpayMinutes?: number; transferHours?: number; filter?: (order: Order) => boolean } = {},
) {
  const webpayCutoff = new Date(Date.now() - (opts.webpayMinutes ?? 90) * 60_000).toISOString();
  const transferCutoff = new Date(Date.now() - (opts.transferHours ?? 72) * 3_600_000).toISOString();
  const cutoff = transferCutoff > webpayCutoff ? transferCutoff : webpayCutoff;
  const pending: StoredOrder[] = process.env.DATABASE_URL
    ? (await postgres().query("SELECT document FROM store.orders WHERE document->>'status' = 'pending_payment' AND document->>'createdAt' < $1", [cutoff])).rows.map(row => row.document)
    : await queryAll<StoredOrder>({
    TableName: table("orders"),
    IndexName: "byStatus",
    KeyConditionExpression: "#s = :s AND createdAt < :c",
    ExpressionAttributeNames: { "#s": "status" },
    ExpressionAttributeValues: { ":s": "pending_payment", ":c": transferCutoff > webpayCutoff ? transferCutoff : webpayCutoff },
  });
  const expired: string[] = [];
  for (const order of pending) {
    const isTransfer = order.payment?.provider === "transferencia";
    const cutoff = isTransfer ? transferCutoff : webpayCutoff;
    if (order.createdAt >= cutoff) continue;
    if (opts.filter && !opts.filter(toOrder(order)!)) continue;
    try {
      await setOrderStatus(order.orderNumber, isTransfer ? "cancelled" : "payment_failed", "Expiró sin recibir el pago", "system");
      expired.push(order.orderNumber);
    } catch (error) {
      if (!(error instanceof InvalidTransitionError)) console.error("[orders] expirePendingOrders", order.orderNumber, error);
    }
  }
  return expired;
}

function stripUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

// Reexport para consumidores que solo importan de orders.
export { OutOfStockError, InvalidTransitionError } from "./errors";
