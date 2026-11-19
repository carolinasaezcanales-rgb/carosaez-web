/** Clientes (tabla carosaez-customers, pk `email` en minúsculas, GSI bySub). */
import { GetCommand, PutCommand, QueryCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import type { Customer, ShippingAddress } from "../types";
import { NotFoundError } from "./errors";
import { clampLimit, decodeCursor, encodeCursor, normalizeEmail, nowIso } from "./util";

export type CustomerAddress = Customer["addresses"][number];

function normalize(item: Customer): Customer {
  return { ...item, addresses: item.addresses ?? [], ordersCount: item.ordersCount ?? 0, totalSpent: item.totalSpent ?? 0, marketingOptIn: item.marketingOptIn ?? false };
}

export async function getCustomer(email: string): Promise<Customer | null> {
  const out = await ddb().send(new GetCommand({ TableName: table("customers"), Key: { email: normalizeEmail(email) } }));
  return out.Item ? normalize(out.Item as Customer) : null;
}

export async function getCustomerBySub(sub: string): Promise<Customer | null> {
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

/** Agrega o actualiza una dirección (por `id`). Si es la primera o viene `default`, queda como predeterminada. */
export async function saveAddress(
  email: string,
  address: ShippingAddress & { id?: string; label?: string; default?: boolean },
): Promise<CustomerAddress> {
  const key = normalizeEmail(email);
  const existing = (await getCustomer(key)) ?? (await upsertCustomer({ email: key }));
  const id = address.id ?? crypto.randomUUID().slice(0, 8);
  const makeDefault = address.default === true || existing.addresses.length === 0;
  const saved: CustomerAddress = { ...address, id, default: makeDefault };
  const rest = existing.addresses.filter((a) => a.id !== id).map((a) => (makeDefault ? { ...a, default: false } : a));
  const list = [...rest, saved];
  await ddb().send(
    new UpdateCommand({
      TableName: table("customers"),
      Key: { email: key },
      UpdateExpression: "SET addresses = :a",
      ExpressionAttributeValues: { ":a": list.slice(-20) },
    }),
  );
  return saved;
}

export async function removeAddress(email: string, id: string): Promise<void> {
  const key = normalizeEmail(email);
  const existing = await getCustomer(key);
  if (!existing) throw new NotFoundError("El cliente");
  let list = existing.addresses.filter((a) => a.id !== id);
  if (list.length && !list.some((a) => a.default)) list = list.map((a, i) => (i === 0 ? { ...a, default: true } : a));
  await ddb().send(
    new UpdateCommand({
      TableName: table("customers"),
      Key: { email: key },
      UpdateExpression: "SET addresses = :a",
      ExpressionAttributeValues: { ":a": list },
    }),
  );
}

export async function putCustomerRaw(customer: Customer) {
  await ddb().send(new PutCommand({ TableName: table("customers"), Item: { ...customer, email: normalizeEmail(customer.email) } }));
}
