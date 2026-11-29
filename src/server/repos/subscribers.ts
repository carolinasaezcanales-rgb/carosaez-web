/**
 * Suscriptores de newsletter (pk `email`). Con PostgreSQL (`DATABASE_URL`): `store.subscribers`, un documento por
 * correo; sin él, DynamoDB carosaez-subscribers.
 */
import { GetCommand, PutCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { randomBytes } from "node:crypto";
import { ddb, table } from "@/server/aws";
import { postgres } from "@/server/postgres";
import type { Subscriber } from "../types";
import { clampLimit, decodeCursor, encodeCursor, normalizeEmail, nowIso } from "./util";

const isPostgres = () => Boolean(process.env.DATABASE_URL);

/** Token de baja: `<email en base64url>.<24 bytes aleatorios>` => se resuelve con un GetItem, sin escanear. */
function newToken(email: string) {
  return `${Buffer.from(email, "utf8").toString("base64url")}.${randomBytes(24).toString("base64url")}`;
}

function emailFromToken(token: string) {
  const [encoded] = token.split(".");
  try {
    const email = Buffer.from(encoded ?? "", "base64url").toString("utf8");
    return email.includes("@") ? email : null;
  } catch {
    return null;
  }
}

export async function getSubscriber(email: string): Promise<Subscriber | null> {
  if (isPostgres()) {
    const { rows } = await postgres().query("SELECT document FROM store.subscribers WHERE email = $1", [normalizeEmail(email)]);
    return (rows[0]?.document as Subscriber | undefined) ?? null;
  }
  const out = await ddb().send(new GetCommand({ TableName: table("subscribers"), Key: { email: normalizeEmail(email) } }));
  return (out.Item as Subscriber | undefined) ?? null;
}

/** Suscribe (o reactiva) un correo. Idempotente: si ya estaba suscrito devuelve el registro existente. */
export async function subscribe(email: string, source: Subscriber["source"]): Promise<Subscriber> {
  const key = normalizeEmail(email);
  const existing = await getSubscriber(key);
  if (existing?.status === "subscribed") return existing;
  const subscriber: Subscriber = {
    email: key,
    status: "subscribed",
    source: existing?.source ?? source,
    subscribedAt: nowIso(),
    unsubscribeToken: existing?.unsubscribeToken ?? newToken(key),
  };
  if (isPostgres()) {
    await postgres().query(
      "INSERT INTO store.subscribers (document) VALUES ($1::jsonb) ON CONFLICT (email) DO UPDATE SET document = EXCLUDED.document",
      [JSON.stringify(subscriber)],
    );
    return subscriber;
  }
  await ddb().send(new PutCommand({ TableName: table("subscribers"), Item: subscriber }));
  return subscriber;
}

/** Da de baja con el token del enlace del correo. Devuelve el suscriptor, o null si el token no es válido. */
export async function unsubscribeByToken(token: string): Promise<Subscriber | null> {
  const email = emailFromToken(token);
  if (!email) return null;
  const current = await getSubscriber(email);
  if (!current || current.unsubscribeToken !== token) return null;
  if (current.status === "unsubscribed") return current;
  const unsubscribedAt = nowIso();
  if (isPostgres()) {
    await postgres().query(
      "UPDATE store.subscribers SET document = document || jsonb_build_object('status', 'unsubscribed', 'unsubscribedAt', $2::text) WHERE email = $1",
      [current.email, unsubscribedAt],
    );
    return { ...current, status: "unsubscribed", unsubscribedAt };
  }
  await ddb().send(
    new UpdateCommand({
      TableName: table("subscribers"),
      Key: { email: current.email },
      UpdateExpression: "SET #s = :s, unsubscribedAt = :at",
      ExpressionAttributeNames: { "#s": "status" },
      ExpressionAttributeValues: { ":s": "unsubscribed", ":at": unsubscribedAt },
    }),
  );
  return { ...current, status: "unsubscribed", unsubscribedAt };
}

export async function listSubscribers(opts: { status?: Subscriber["status"]; limit?: number; cursor?: string } = {}) {
  const limit = clampLimit(opts.limit, 50, 1000);
  if (isPostgres()) {
    const after = decodeCursor(opts.cursor)?.email;
    const { rows } = await postgres().query(
      `SELECT document FROM store.subscribers
        WHERE ($1::text IS NULL OR document->>'status' = $1) AND ($2::text IS NULL OR email > $2)
        ORDER BY email LIMIT $3`,
      [opts.status ?? null, typeof after === "string" ? after : null, limit + 1],
    );
    const page = rows.slice(0, limit).map((row) => row.document as Subscriber);
    const last = page.at(-1);
    return { items: page, cursor: rows.length > limit && last ? encodeCursor({ email: last.email }) : undefined };
  }
  const items: Subscriber[] = [];
  let key = decodeCursor(opts.cursor);
  for (let guard = 0; guard < 80; guard++) {
    const out = await ddb().send(
      new ScanCommand({
        TableName: table("subscribers"),
        ...(opts.status ? { FilterExpression: "#s = :s", ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":s": opts.status } } : {}),
        Limit: opts.status ? 500 : limit - items.length,
        ExclusiveStartKey: key,
      }),
    );
    items.push(...((out.Items ?? []) as Subscriber[]));
    key = out.LastEvaluatedKey;
    if (!key || items.length >= limit) break;
  }
  const page = items.slice(0, limit);
  return { items: page, cursor: items.length > limit ? undefined : encodeCursor(key) };
}

export async function countSubscribers(status: Subscriber["status"] = "subscribed"): Promise<number> {
  if (isPostgres()) {
    const { rows } = await postgres().query("SELECT count(*)::int AS n FROM store.subscribers WHERE document->>'status' = $1", [status]);
    return Number(rows[0]?.n ?? 0);
  }
  let total = 0;
  let key: Record<string, unknown> | undefined;
  do {
    const out = await ddb().send(
      new ScanCommand({
        TableName: table("subscribers"),
        Select: "COUNT",
        FilterExpression: "#s = :s",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: { ":s": status },
        ExclusiveStartKey: key,
      }),
    );
    total += out.Count ?? 0;
    key = out.LastEvaluatedKey;
  } while (key);
  return total;
}
