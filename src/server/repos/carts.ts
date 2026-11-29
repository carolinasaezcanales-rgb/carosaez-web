/**
 * Seguimiento de bolsas de clientas con sesión (campo `cart` de la ficha de la clienta; no hay tabla nueva).
 * Con PostgreSQL (`DATABASE_URL`) el campo vive en el documento de `store.customers`; sin él, en DynamoDB.
 * Los precios, nombres y fotos se recalculan SIEMPRE desde el catálogo del servidor: del cliente solo se acepta
 * slug, opción y cantidad. Reglas de negocio puras (abandonado, recordatorios, métricas) en `server/carts/rules.ts`.
 */
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import { postgres } from "@/server/postgres";
import { isAbandoned, itemsKey, summarizeCarts, type CartStats } from "@/server/carts/rules";
import { lineId, MAX_QUANTITY } from "@/stores/cart";
import type { CartSnapshot, Customer } from "../types";
import { chargePrice } from "@/server/campaign";
import { getProduct } from "./products";
import { isConditionalFailure, normalizeEmail, nowIso, scanAll } from "./util";

export type CartInputItem = { slug: string; option?: string; quantity: number };

/** Fila de carrito con los datos de la clienta que necesitan el panel y el envío de recordatorios. */
export type CartRecord = {
  email: string;
  name: string;
  marketingOptIn: boolean;
  ordersCount: number;
  cart: CartSnapshot;
};

const CART_FIELDS = "email, firstName, lastName, marketingOptIn, ordersCount, cart";
const isPostgres = () => Boolean(process.env.DATABASE_URL);

/** PostgreSQL: escribe `cart` solo si la ficha existe (nunca crea clientas fantasma). Devuelve true si existía. */
async function writeCart(email: string, cart: CartSnapshot): Promise<boolean> {
  const out = await postgres().query(
    "UPDATE store.customers SET document = jsonb_set(document, '{cart}', $2::jsonb) WHERE email = $1",
    [email, JSON.stringify(cart)],
  );
  return out.rowCount === 1;
}

/** Recalcula las líneas desde el catálogo. Descarta productos inexistentes/inactivos y opciones no válidas. */
async function priceItems(items: CartInputItem[]): Promise<CartSnapshot["items"]> {
  const merged = new Map<string, CartInputItem>();
  for (const item of items) {
    const id = lineId(item.slug, item.option);
    const prev = merged.get(id);
    merged.set(id, { slug: item.slug, option: item.option, quantity: Math.min(MAX_QUANTITY, (prev?.quantity ?? 0) + item.quantity) });
  }
  const slugs = [...new Set([...merged.values()].map((i) => i.slug))];
  const products = new Map(await Promise.all(slugs.map(async (slug) => [slug, await getProduct(slug).catch(() => null)] as const)));
  const lines: CartSnapshot["items"] = [];
  for (const item of merged.values()) {
    const product = products.get(item.slug);
    if (!product || product.status !== "active") continue;
    const opt = product.option;
    if (opt ? !item.option || !opt.values.includes(item.option) : item.option) continue;
    if (!Number.isInteger(item.quantity) || item.quantity < 1) continue;
    if (!Number.isSafeInteger(product.price) || product.price < 0) continue;
    lines.push({
      slug: product.slug,
      name: product.name,
      ...(opt ? { option: item.option } : {}),
      quantity: Math.min(MAX_QUANTITY, item.quantity),
      unitPrice: chargePrice(product).unitPrice,
      ...(product.images[0] ? { image: product.images[0] } : {}),
    });
  }
  return lines;
}

const subtotalOf = (items: CartSnapshot["items"]) => items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

async function readCart(email: string): Promise<CartSnapshot | undefined> {
  if (isPostgres()) {
    const { rows } = await postgres().query("SELECT document->'cart' AS cart FROM store.customers WHERE email = $1", [email]);
    return (rows[0]?.cart as CartSnapshot | null | undefined) ?? undefined;
  }
  const out = await ddb().send(
    new GetCommand({ TableName: table("customers"), Key: { email }, ProjectionExpression: "email, cart" }),
  );
  return (out.Item as Pick<Customer, "cart"> | undefined)?.cart;
}

/**
 * Guarda la foto de la bolsa. Devuelve el snapshot resultante o `null` si no hay (bolsa vacía, sin productos válidos
 * o la clienta no existe). Si el contenido (productos, opciones y cantidades) NO cambió se conservan `updatedAt` y
 * `remindersSentAt`; si cambió, el reloj y los recordatorios se reinician. Una bolsa vacía borra `cart`.
 */
export async function saveCartSnapshot(rawEmail: string, items: CartInputItem[]): Promise<CartSnapshot | null> {
  const email = normalizeEmail(rawEmail);
  const priced = await priceItems(items);
  if (priced.length === 0) {
    await clearCart(email);
    return null;
  }
  const existing = await readCart(email);
  const subtotal = subtotalOf(priced);

  if (existing && existing.items.length > 0 && itemsKey(existing.items) === itemsKey(priced)) {
    // Mismo contenido: solo se refrescan nombre/precio/foto si cambiaron en el catálogo, sin tocar el reloj.
    if (JSON.stringify(existing.items) === JSON.stringify(priced) && existing.subtotal === subtotal) return existing;
    const refreshed: CartSnapshot = { ...existing, items: priced, subtotal };
    if (isPostgres()) {
      await writeCart(email, refreshed);
      return refreshed;
    }
    await ddb()
      .send(
        new UpdateCommand({
          TableName: table("customers"),
          Key: { email },
          UpdateExpression: "SET cart = :cart",
          ConditionExpression: "attribute_exists(email)",
          ExpressionAttributeValues: { ":cart": refreshed },
        }),
      )
      .catch((error) => {
        if (!isConditionalFailure(error)) throw error;
      });
    return refreshed;
  }

  const snapshot: CartSnapshot = { items: priced, subtotal, updatedAt: nowIso() };
  if (isPostgres()) return (await writeCart(email, snapshot)) ? snapshot : null;
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("customers"),
        Key: { email },
        UpdateExpression: "SET cart = :cart",
        // Nunca crea clientas fantasma: la cuenta existe desde el primer OTP verificado.
        ConditionExpression: "attribute_exists(email)",
        ExpressionAttributeValues: { ":cart": snapshot },
      }),
    );
  } catch (error) {
    if (isConditionalFailure(error)) return null;
    throw error;
  }
  return snapshot;
}

/**
 * Borra la bolsa guardada. Una bolsa ya marcada como recuperada se conserva (es el registro que alimenta las métricas
 * del admin) salvo que se pida `force`.
 */
export async function clearCart(rawEmail: string, opts: { force?: boolean } = {}): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (isPostgres()) {
    await postgres().query(
      `UPDATE store.customers SET document = document - 'cart'
        WHERE email = $1 AND document ? 'cart' AND ($2::boolean OR NOT (document->'cart' ? 'recoveredAt'))`,
      [email, Boolean(opts.force)],
    );
    return;
  }
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("customers"),
        Key: { email },
        UpdateExpression: "REMOVE cart",
        ConditionExpression: opts.force
          ? "attribute_exists(email) AND attribute_exists(cart)"
          : "attribute_exists(email) AND attribute_exists(cart) AND attribute_not_exists(cart.recoveredAt)",
      }),
    );
  } catch (error) {
    if (!isConditionalFailure(error)) throw error;
  }
}

/**
 * Se llama al pagar un pedido. Si la clienta ya había recibido recordatorios, la bolsa queda marcada `recoveredAt`
 * (cuenta como recuperada en el panel); si no, no hay nada que medir y se borra. Devuelve `true` si había bolsa.
 */
export async function markCartRecovered(rawEmail: string): Promise<boolean> {
  const email = normalizeEmail(rawEmail);
  const cart = await readCart(email);
  if (!cart || cart.recoveredAt) return Boolean(cart);
  if (!cart.remindersSentAt?.length) {
    await clearCart(email, { force: true });
    return true;
  }
  if (isPostgres()) {
    await postgres().query(
      `UPDATE store.customers SET document = jsonb_set(document, '{cart,recoveredAt}', to_jsonb($2::text))
        WHERE email = $1 AND document ? 'cart' AND NOT (document->'cart' ? 'recoveredAt')`,
      [email, nowIso()],
    );
    return true;
  }
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("customers"),
        Key: { email },
        UpdateExpression: "SET cart.recoveredAt = :now",
        ConditionExpression: "attribute_exists(cart) AND attribute_not_exists(cart.recoveredAt)",
        ExpressionAttributeValues: { ":now": nowIso() },
      }),
    );
  } catch (error) {
    if (!isConditionalFailure(error)) throw error;
  }
  return true;
}

/** Registra un recordatorio enviado (condicional al estado que leyó el cron: no duplica si la bolsa cambió). */
export async function recordReminderSent(rawEmail: string, cart: Pick<CartSnapshot, "updatedAt" | "remindersSentAt">): Promise<boolean> {
  const email = normalizeEmail(rawEmail);
  const sentCount = cart.remindersSentAt?.length ?? 0;
  if (isPostgres()) {
    const out = await postgres().query(
      `UPDATE store.customers
          SET document = jsonb_set(document, '{cart,remindersSentAt}',
                COALESCE(document->'cart'->'remindersSentAt', '[]'::jsonb) || to_jsonb($2::text))
        WHERE email = $1 AND document ? 'cart' AND document->'cart'->>'updatedAt' = $3
          AND NOT (document->'cart' ? 'recoveredAt')
          AND jsonb_array_length(COALESCE(document->'cart'->'remindersSentAt', '[]'::jsonb)) = $4`,
      [email, nowIso(), cart.updatedAt, sentCount],
    );
    return out.rowCount === 1;
  }
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("customers"),
        Key: { email },
        UpdateExpression: "SET cart.remindersSentAt = list_append(if_not_exists(cart.remindersSentAt, :empty), :ts)",
        ConditionExpression:
          "attribute_exists(cart) AND cart.updatedAt = :updatedAt AND attribute_not_exists(cart.recoveredAt) AND (attribute_not_exists(cart.remindersSentAt) OR size(cart.remindersSentAt) = :n)",
        ExpressionAttributeValues: { ":empty": [], ":ts": [nowIso()], ":updatedAt": cart.updatedAt, ":n": sentCount },
      }),
    );
    return true;
  } catch (error) {
    if (isConditionalFailure(error)) return false;
    throw error;
  }
}

function toRecord(c: Customer): CartRecord | null {
  if (!c.cart || !Array.isArray(c.cart.items)) return null;
  return {
    email: c.email,
    name: `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim(),
    marketingOptIn: c.marketingOptIn ?? false,
    ordersCount: c.ordersCount ?? 0,
    cart: c.cart,
  };
}

/** Todas las bolsas guardadas (la tabla de clientas es pequeña: un Scan filtrado). */
export async function listCarts(): Promise<CartRecord[]> {
  if (isPostgres()) {
    const { rows } = await postgres().query("SELECT document FROM store.customers WHERE document ? 'cart'");
    return rows.flatMap((row) => {
      const record = toRecord(row.document as Customer);
      return record ? [record] : [];
    });
  }
  const items = await scanAll<Customer>({
    TableName: table("customers"),
    FilterExpression: "attribute_exists(cart)",
    ProjectionExpression: CART_FIELDS,
  });
  return items.flatMap((c) => {
    const record = toRecord(c);
    return record ? [record] : [];
  });
}

/**
 * Carritos abandonados (con ítems, sin cambios hace más de `minAgeMinutes`, sin recuperar), los más antiguos primero.
 * `minAgeMinutes` por defecto 60.
 */
export async function listAbandonedCarts(opts: { minAgeMinutes?: number; limit?: number } = {}): Promise<CartRecord[]> {
  const { minAgeMinutes = 60, limit = 200 } = opts;
  const now = Date.now();
  return (await listCarts())
    .filter((r) => isAbandoned(r.cart, now, minAgeMinutes))
    .sort((a, b) => a.cart.updatedAt.localeCompare(b.cart.updatedAt))
    .slice(0, limit);
}

/** Métricas de los últimos `days` días: activos, abandonados, valor, recordatorios y recuperados. */
export async function listCartStats(days = 30): Promise<CartStats> {
  return summarizeCarts((await listCarts()).map((r) => ({ ...r.cart })), Date.now(), days);
}
