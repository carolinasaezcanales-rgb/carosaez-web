/**
 * Clientes. Con PostgreSQL (`DATABASE_URL`): tabla `store.customers`, un documento JSON por correo (el mismo que se
 * importó de DynamoDB, con campos como `cognitoSub`). Sin él: tabla DynamoDB carosaez-customers (pk `email`, GSI bySub).
 */
import { DeleteCommand, GetCommand, PutCommand, QueryCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import { postgres, transaction } from "@/server/postgres";
import type { Customer, ShippingAddress } from "../types";
import { NotFoundError } from "./errors";
import { clampLimit, decodeCursor, encodeCursor, normalizeEmail, nowIso } from "./util";

export type CustomerAddress = Customer["addresses"][number];

const isPostgres = () => Boolean(process.env.DATABASE_URL);
const MAX_ADDRESSES = 20;

function normalize(item: Customer): Customer {
  return { ...item, addresses: item.addresses ?? [], ordersCount: item.ordersCount ?? 0, totalSpent: item.totalSpent ?? 0, marketingOptIn: item.marketingOptIn ?? false };
}

export async function getCustomer(email: string): Promise<Customer | null> {
  if (isPostgres()) {
    const { rows } = await postgres().query("SELECT document FROM store.customers WHERE email = $1", [normalizeEmail(email)]);
    return rows[0] ? normalize(rows[0].document as Customer) : null;
  }
  const out = await ddb().send(new GetCommand({ TableName: table("customers"), Key: { email: normalizeEmail(email) } }));
  return out.Item ? normalize(out.Item as Customer) : null;
}

export async function getCustomerBySub(sub: string): Promise<Customer | null> {
  if (isPostgres()) {
    const { rows } = await postgres().query("SELECT document FROM store.customers WHERE document->>'cognitoSub' = $1 LIMIT 1", [sub]);
    return rows[0] ? normalize(rows[0].document as Customer) : null;
  }
  const out = await ddb().send(
    new QueryCommand({
      TableName: table("customers"),
      IndexName: "bySub",
      KeyConditionExpression: "cognitoSub = :s",
      ExpressionAttributeValues: { ":s": sub },
      Limit: 1,
    }),
  );
  const item = out.Items?.[0] as Customer | undefined;
  return item ? normalize(item) : null;
}

/**
 * Crea o fusiona (solo los campos presentes). Nunca pisa `ordersCount`/`totalSpent` desde aquí:
 * eso lo hace el flujo de pedidos de forma atómica.
 */
export async function upsertCustomer(partial: Partial<Customer> & { email: string }): Promise<Customer> {
  const email = normalizeEmail(partial.email);
  const now = nowIso();
  const protectedKeys = new Set(["email", "ordersCount", "totalSpent", "createdAt", "addresses"]);

  if (isPostgres()) {
    // defaults: solo si el campo aún no existe · patch: lo que llegó en esta llamada (pisa lo guardado).
    const defaults: Record<string, unknown> = { addresses: [], createdAt: now, ordersCount: 0, totalSpent: 0 };
    if (partial.marketingOptIn === undefined) defaults.marketingOptIn = false;
    const patch: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(partial)) {
      if (value === undefined || protectedKeys.has(key)) continue;
      patch[key] = typeof value === "string" ? value.trim() : value;
    }
    const { rows } = await postgres().query(
      `INSERT INTO store.customers (document) VALUES ($1::jsonb || $2::jsonb || jsonb_build_object('email', $3::text))
       ON CONFLICT (email) DO UPDATE SET document = $1::jsonb || customers.document || $2::jsonb
       RETURNING document`,
      [JSON.stringify(defaults), JSON.stringify(patch), email],
    );
    return normalize(rows[0].document as Customer);
  }

  const names: Record<string, string> = {};
  const values: Record<string, unknown> = { ":empty": [], ":now": now, ":zero": 0 };
  const sets = [
    "addresses = if_not_exists(addresses, :empty)",
    "createdAt = if_not_exists(createdAt, :now)",
    "ordersCount = if_not_exists(ordersCount, :zero)",
    "totalSpent = if_not_exists(totalSpent, :zero)",
  ];
  let i = 0;
  for (const [key, value] of Object.entries(partial)) {
    if (value === undefined || protectedKeys.has(key)) continue;
    names[`#k${i}`] = key;
    values[`:v${i}`] = typeof value === "string" ? value.trim() : value;
    sets.push(`#k${i} = :v${i}`);
    i++;
  }
  if (!("marketingOptIn" in partial) || partial.marketingOptIn === undefined) {
    values[":false"] = false;
    sets.push("marketingOptIn = if_not_exists(marketingOptIn, :false)");
  }
  const out = await ddb().send(
    new UpdateCommand({
      TableName: table("customers"),
      Key: { email },
      UpdateExpression: `SET ${sets.join(", ")}`,
      ...(Object.keys(names).length ? { ExpressionAttributeNames: names } : {}),
      ExpressionAttributeValues: values,
      ReturnValues: "ALL_NEW",
    }),
  );
  return normalize(out.Attributes as Customer);
}

export async function listCustomers(opts: { limit?: number; cursor?: string; q?: string } = {}) {
  const limit = clampLimit(opts.limit, 25);
  const q = opts.q?.trim().toLowerCase();

  if (isPostgres()) {
    const after = decodeCursor(opts.cursor)?.email;
    const { rows } = await postgres().query(
      `SELECT document FROM store.customers
        WHERE ($1::text IS NULL OR email > $1)
          AND ($2::text IS NULL OR position($2 in lower(concat_ws(' ', email, document->>'firstName', document->>'lastName', document->>'phone'))) > 0)
        ORDER BY email LIMIT $3`,
      [typeof after === "string" ? after : null, q || null, limit + 1],
    );
    const items = rows.slice(0, limit).map((row) => normalize(row.document as Customer));
    const last = items.at(-1);
    return { items, cursor: rows.length > limit && last ? encodeCursor({ email: last.email }) : undefined };
  }

  const items: Customer[] = [];
  let key = decodeCursor(opts.cursor);
  for (let guard = 0; guard < 60; guard++) {
    const out = await ddb().send(new ScanCommand({ TableName: table("customers"), Limit: q ? 200 : limit, ExclusiveStartKey: key }));
    for (const raw of (out.Items ?? []) as Customer[]) {
      const customer = normalize(raw);
      if (q && !`${customer.email} ${customer.firstName ?? ""} ${customer.lastName ?? ""} ${customer.phone ?? ""}`.toLowerCase().includes(q)) continue;
      items.push(customer);
    }
    key = out.LastEvaluatedKey;
    if (!key || items.length >= limit) break;
  }
  const page = items.slice(0, limit);
  // Si cortamos antes de agotar lo leído (búsqueda), el cursor sería impreciso: devolvemos el de la última lectura.
  return { items: page, cursor: items.length > limit ? undefined : encodeCursor(key) };
}

/** Lista de direcciones tras guardar una (por `id`). Si es la primera o viene `default`, queda como predeterminada. */
function withAddress(
  current: CustomerAddress[],
  address: ShippingAddress & { id?: string; label?: string; default?: boolean },
): { saved: CustomerAddress; list: CustomerAddress[] } {
  const id = address.id ?? crypto.randomUUID().slice(0, 8);
  const makeDefault = address.default === true || current.length === 0;
  const saved: CustomerAddress = { ...address, id, default: makeDefault };
  const rest = current.filter((a) => a.id !== id).map((a) => (makeDefault ? { ...a, default: false } : a));
  return { saved, list: [...rest, saved].slice(-MAX_ADDRESSES) };
}

/** Lista de direcciones tras quitar una: si se fue la predeterminada, pasa a serlo la primera que queda. */
function withoutAddress(current: CustomerAddress[], id: string): CustomerAddress[] {
  const list = current.filter((a) => a.id !== id);
  return list.length && !list.some((a) => a.default) ? list.map((a, i) => (i === 0 ? { ...a, default: true } : a)) : list;
}

/** Agrega o actualiza una dirección (por `id`). Si es la primera o viene `default`, queda como predeterminada. */
export async function saveAddress(
  email: string,
  address: ShippingAddress & { id?: string; label?: string; default?: boolean },
): Promise<CustomerAddress> {
  const key = normalizeEmail(email);

  if (isPostgres()) {
    // Lectura y escritura bajo el mismo bloqueo de fila: dos pestañas a la vez no se pisan direcciones.
    // La ficha ya existe (se crea al verificar el primer código); aquí nunca se crea una cuenta.
    return transaction(async (client) => {
      const { rows } = await client.query("SELECT document->'addresses' AS addresses FROM store.customers WHERE email = $1 FOR UPDATE", [key]);
      if (!rows[0]) throw new NotFoundError("El cliente");
      const { saved, list } = withAddress(Array.isArray(rows[0].addresses) ? rows[0].addresses : [], address);
      await client.query("UPDATE store.customers SET document = jsonb_set(document, '{addresses}', $2::jsonb) WHERE email = $1", [key, JSON.stringify(list)]);
      return saved;
    });
  }

  const existing = (await getCustomer(key)) ?? (await upsertCustomer({ email: key }));
  const { saved, list } = withAddress(existing.addresses, address);
  await ddb().send(
    new UpdateCommand({
      TableName: table("customers"),
      Key: { email: key },
      UpdateExpression: "SET addresses = :a",
      ExpressionAttributeValues: { ":a": list },
    }),
  );
  return saved;
}

export async function removeAddress(email: string, id: string): Promise<void> {
  const key = normalizeEmail(email);

  if (isPostgres()) {
    await transaction(async (client) => {
      const { rows } = await client.query("SELECT document->'addresses' AS addresses FROM store.customers WHERE email = $1 FOR UPDATE", [key]);
      if (!rows[0]) throw new NotFoundError("El cliente");
      const list = withoutAddress(Array.isArray(rows[0].addresses) ? rows[0].addresses : [], id);
      await client.query("UPDATE store.customers SET document = jsonb_set(document, '{addresses}', $2::jsonb) WHERE email = $1", [key, JSON.stringify(list)]);
    });
    return;
  }

  const existing = await getCustomer(key);
  if (!existing) throw new NotFoundError("El cliente");
  await ddb().send(
    new UpdateCommand({
      TableName: table("customers"),
      Key: { email: key },
      UpdateExpression: "SET addresses = :a",
      ExpressionAttributeValues: { ":a": withoutAddress(existing.addresses, id) },
    }),
  );
}

/** Borra la ficha (los pedidos se conservan aparte). Devuelve true si existía. */
export async function deleteCustomer(email: string): Promise<boolean> {
  const key = normalizeEmail(email);
  if (isPostgres()) {
    const out = await postgres().query("DELETE FROM store.customers WHERE email = $1", [key]);
    return (out.rowCount ?? 0) > 0;
  }
  const out = await ddb().send(new DeleteCommand({ TableName: table("customers"), Key: { email: key }, ReturnValues: "ALL_OLD" }));
  return Boolean(out.Attributes);
}

export async function putCustomerRaw(customer: Customer) {
  const item = { ...customer, email: normalizeEmail(customer.email) };
  if (isPostgres()) {
    await postgres().query(
      "INSERT INTO store.customers (document) VALUES ($1::jsonb) ON CONFLICT (email) DO UPDATE SET document = EXCLUDED.document",
      [JSON.stringify(item)],
    );
    return;
  }
  await ddb().send(new PutCommand({ TableName: table("customers"), Item: item }));
}
