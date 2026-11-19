/**
 * Repositorio de tickets del centro de ayuda (tabla carosaez-tickets, ver types.ts).
 * Un ticket y sus mensajes comparten partición (`T#<número>`): el hilo completo se lee con una sola consulta.
 */
import { GetCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ticketStatuses, type TicketStatus } from "@/lib/support";
import { ddb, table } from "@/server/aws";
import { RepoError } from "@/server/repos/errors";
import { clampLimit, isConditionalFailure, normalizeEmail, nowIso } from "@/server/repos/util";
import type { Ticket, TicketMessage, TicketThread } from "./types";

type Keys = { pk: string; sk: string; gsi1pk?: string; gsi1sk?: string; gsi2pk?: string; gsi2sk?: string };
type StoredTicket = Ticket & Keys;
type StoredMessage = TicketMessage & Pick<Keys, "pk" | "sk">;

const T = () => table("tickets");
const pkOf = (number: string) => `T#${number}`;
const statusKey = (status: TicketStatus) => `S#${status}`;
const customerKey = (email: string) => `C#${normalizeEmail(email)}`;
const messageSk = (m: TicketMessage) => `M#${m.createdAt}#${m.id}`;
const isTableMissing = (error: unknown) => (error as { name?: string })?.name === "ResourceNotFoundException";

async function guard<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (isTableMissing(error)) {
      throw new RepoError(
        "La tabla carosaez-tickets todavía no existe en AWS. La crea la infraestructura: deploy/aws/infra/create-support-table.sh.",
        "tables_missing",
      );
    }
    throw error;
  }
}

/** Quita las claves de DynamoDB antes de devolver un ítem a la aplicación. */
function strip<T extends Partial<Keys>>(item: T): Omit<T, keyof Keys> {
  const copy: Record<string, unknown> = { ...item };
  for (const key of ["pk", "sk", "gsi1pk", "gsi1sk", "gsi2pk", "gsi2sk"]) delete copy[key];
  return copy as unknown as Omit<T, keyof Keys>;
}

const toStoredMessage = (m: TicketMessage): StoredMessage => ({ ...m, pk: pkOf(m.ticket), sk: messageSk(m) });

export const newMessageId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 10);

/** Número correlativo AY-00001, AY-00002… (contador atómico en carosaez-counters). */
export async function nextTicketNumber(): Promise<string> {
  const out = await ddb().send(
    new UpdateCommand({
      TableName: table("counters"),
      Key: { name: "tickets" },
      UpdateExpression: "ADD #n :one",
      ExpressionAttributeNames: { "#n": "value" },
      ExpressionAttributeValues: { ":one": 1 },
      ReturnValues: "UPDATED_NEW",
    }),
  );
  return `AY-${String(Number(out.Attributes?.value ?? 0)).padStart(5, "0")}`;
}

/** Crea el ticket con sus primeros mensajes en una transacción. */
export async function createTicket(ticket: Ticket, messages: TicketMessage[]): Promise<Ticket> {
  const item: StoredTicket = {
    ...ticket,
    pk: pkOf(ticket.number),
    sk: "T",
    gsi1pk: statusKey(ticket.status),
    gsi1sk: ticket.updatedAt,
    gsi2pk: customerKey(ticket.customerEmail),
    gsi2sk: ticket.createdAt,
  };
  await guard(() =>
    ddb().send(
      new TransactWriteCommand({
        TransactItems: [
          { Put: { TableName: T(), Item: item, ConditionExpression: "attribute_not_exists(pk)" } },
          ...messages.map((m) => ({ Put: { TableName: T(), Item: toStoredMessage(m) } })),
        ],
      }),
    ),
  );
  return ticket;
}

export async function getTicket(number: string): Promise<Ticket | null> {
  const out = await guard(() => ddb().send(new GetCommand({ TableName: T(), Key: { pk: pkOf(number), sk: "T" } })));
  return out.Item ? (strip(out.Item as StoredTicket) as Ticket) : null;
}

/** Ticket + mensajes en orden cronológico. */
export async function getThread(number: string): Promise<TicketThread | null> {
  const out = await guard(() =>
    ddb().send(new QueryCommand({ TableName: T(), KeyConditionExpression: "pk = :pk", ExpressionAttributeValues: { ":pk": pkOf(number) } })),
  );
  const items = (out.Items ?? []) as (StoredTicket | StoredMessage)[];
  const ticketItem = items.find((i) => i.sk === "T") as StoredTicket | undefined;
  if (!ticketItem) return null;
  const messages = items
    .filter((i) => i.sk.startsWith("M#"))
    .map((i) => strip(i as StoredMessage) as TicketMessage)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  return { ticket: strip(ticketItem) as Ticket, messages };
}

export type AppendPatch = {
  /** Nuevo estado del ticket (si cambia). */
  status?: TicketStatus;
  /** Marca la primera respuesta de la tienda si aún no existe. */
  firstResponse?: boolean;
  /** A quién le queda el mensaje por leer. */
  unread?: "agent" | "customer";
};

/** Agrega un mensaje y actualiza el ticket (fechas, contadores, estado) en una transacción. */
export async function appendMessage(number: string, message: TicketMessage, patch: AppendPatch = {}): Promise<void> {
  const now = message.createdAt;
  const names: Record<string, string> = { "#mc": "messageCount" };
  const values: Record<string, unknown> = { ":now": now, ":one": 1, ":zero": 0 };
  const sets = ["updatedAt = :now", "lastMessageAt = :now", "gsi1sk = :now", "#mc = if_not_exists(#mc, :zero) + :one"];
  const remove: string[] = [];
  if (message.author === "clienta") sets.push("lastCustomerAt = :now");
  if (message.author === "tienda" && !message.internal) sets.push("lastAgentAt = :now");
  if (patch.firstResponse) sets.push("firstResponseAt = if_not_exists(firstResponseAt, :now)");
  if (patch.unread === "agent") sets.push("unreadAgent = if_not_exists(unreadAgent, :zero) + :one");
  if (patch.unread === "customer") sets.push("unreadCustomer = if_not_exists(unreadCustomer, :zero) + :one");
  if (patch.status) {
    names["#st"] = "status";
    values[":st"] = patch.status;
    values[":g1"] = statusKey(patch.status);
    sets.push("#st = :st", "gsi1pk = :g1");
    if (patch.status === "resuelta") sets.push("resolvedAt = :now");
    else remove.push("resolvedAt");
  }
  await guard(() =>
    ddb().send(
      new TransactWriteCommand({
        TransactItems: [
          { Put: { TableName: T(), Item: toStoredMessage(message) } },
          {
            Update: {
              TableName: T(),
              Key: { pk: pkOf(number), sk: "T" },
              UpdateExpression: `SET ${sets.join(", ")}${remove.length ? ` REMOVE ${remove.join(", ")}` : ""}`,
              ConditionExpression: "attribute_exists(pk)",
              ExpressionAttributeNames: names,
              ExpressionAttributeValues: values,
            },
          },
        ],
      }),
    ),
  );
}

export type TicketPatch = Partial<Pick<Ticket, "status" | "rating" | "ratingComment" | "ratedAt" | "customerPhone" | "orderNumber" | "subject">>;

/** Cambia campos del ticket (estado, calificación, datos). Mantiene los índices sincronizados. */
export async function updateTicket(number: string, patch: TicketPatch): Promise<void> {
  const now = nowIso();
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = { ":now": now };
  const sets = ["updatedAt = :now", "gsi1sk = :now"];
  const remove: string[] = [];
  let i = 0;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const n = `#f${i}`;
    const v = `:v${i}`;
    i++;
    names[n] = key;
    values[v] = value;
    sets.push(`${n} = ${v}`);
    if (key === "status") {
      values[":g1"] = statusKey(value as TicketStatus);
      sets.push("gsi1pk = :g1");
      if (value === "resuelta") sets.push("resolvedAt = if_not_exists(resolvedAt, :now)");
      else remove.push("resolvedAt");
    }
  }
  await guard(() =>
    ddb().send(
      new UpdateCommand({
        TableName: T(),
        Key: { pk: pkOf(number), sk: "T" },
        UpdateExpression: `SET ${sets.join(", ")}${remove.length ? ` REMOVE ${remove.join(", ")}` : ""}`,
        ConditionExpression: "attribute_exists(pk)",
        ...(Object.keys(names).length ? { ExpressionAttributeNames: names } : {}),
        ExpressionAttributeValues: values,
      }),
    ),
  );
}

/** Marca como leídos los mensajes pendientes (no toca `updatedAt`, así no reordena la bandeja). */
export async function markRead(number: string, who: "agent" | "customer"): Promise<void> {
  try {
    await guard(() =>
      ddb().send(
        new UpdateCommand({
          TableName: T(),
          Key: { pk: pkOf(number), sk: "T" },
          UpdateExpression: "SET #u = :zero",
          ConditionExpression: "attribute_exists(pk) AND #u > :zero",
          ExpressionAttributeNames: { "#u": who === "agent" ? "unreadAgent" : "unreadCustomer" },
          ExpressionAttributeValues: { ":zero": 0 },
        }),
      ),
    );
  } catch (error) {
    if (!isConditionalFailure(error)) throw error;
  }
}

/** Bandeja: por estado (o todos), los más recientes primero. */
export async function listTickets(opts: { status?: TicketStatus; limit?: number } = {}): Promise<Ticket[]> {
  const limit = clampLimit(opts.limit, 100, 500);
  const statuses = opts.status ? [opts.status] : [...ticketStatuses];
  const pages = await Promise.all(
    statuses.map((status) =>
      guard(() =>
        ddb().send(
          new QueryCommand({
            TableName: T(),
            IndexName: "byStatus",
            KeyConditionExpression: "gsi1pk = :s",
            ExpressionAttributeValues: { ":s": statusKey(status) },
            ScanIndexForward: false,
            Limit: limit,
          }),
        ),
      ),
    ),
  );
  return pages
    .flatMap((out) => (out.Items ?? []) as StoredTicket[])
    .map((i) => strip(i) as Ticket)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, limit);
}

export async function listTicketsByCustomer(email: string, limit = 20): Promise<Ticket[]> {
  const out = await guard(() =>
    ddb().send(
      new QueryCommand({
        TableName: T(),
        IndexName: "byCustomer",
        KeyConditionExpression: "gsi2pk = :c",
        ExpressionAttributeValues: { ":c": customerKey(email) },
        ScanIndexForward: false,
        Limit: clampLimit(limit, 20, 100),
      }),
    ),
  );
  return ((out.Items ?? []) as StoredTicket[]).map((i) => strip(i) as Ticket);
}

export async function countByStatus(): Promise<Record<TicketStatus, number>> {
  const entries = await Promise.all(
    ticketStatuses.map(async (status) => {
      const out = await guard(() =>
        ddb().send(
          new QueryCommand({
            TableName: T(),
            IndexName: "byStatus",
            KeyConditionExpression: "gsi1pk = :s",
            ExpressionAttributeValues: { ":s": statusKey(status) },
            Select: "COUNT",
          }),
        ),
      );
      return [status, out.Count ?? 0] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<TicketStatus, number>;
}
