/** Registro de correos enviados (lo escribe el módulo de correo; lo lee el admin). */
import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import { clampLimit, decodeCursor, encodeCursor, nowIso } from "./util";

export type MailLogEntry = {
  id: string;
  to: string;
  kind: string;
  subject?: string;
  at: string;
  status: "sent" | "failed" | "blocked";
  messageId?: string;
  error?: string;
  meta?: unknown;
};

export const mailLog = {
  async add(entry: Omit<MailLogEntry, "id" | "at"> & { id?: string; at?: string }): Promise<MailLogEntry> {
    const full: MailLogEntry = {
      ...entry,
      to: entry.to.trim().toLowerCase(),
      id: entry.id ?? `${nowIso()}#${crypto.randomUUID().slice(0, 8)}`,
      at: entry.at ?? nowIso(),
    };
    await ddb().send(new PutCommand({ TableName: table("mail-log"), Item: full }));
    return full;
  },

  async get(id: string): Promise<MailLogEntry | null> {
    const out = await ddb().send(new GetCommand({ TableName: table("mail-log"), Key: { id } }));
    return (out.Item as MailLogEntry | undefined) ?? null;
  },

  async update(id: string, patch: Partial<Pick<MailLogEntry, "status" | "messageId" | "error">>) {
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    const sets = Object.entries(patch)
      .filter(([, v]) => v !== undefined)
      .map(([k, v], i) => {
        names[`#k${i}`] = k;
        values[`:v${i}`] = v;
        return `#k${i} = :v${i}`;
      });
    if (!sets.length) return;
    await ddb().send(
      new UpdateCommand({
        TableName: table("mail-log"),
        Key: { id },
        UpdateExpression: `SET ${sets.join(", ")}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
      }),
    );
  },

  /** Correos enviados a una dirección (más recientes primero). */
  async listByTo(to: string, opts: { limit?: number; cursor?: string } = {}) {
    const out = await ddb().send(
      new QueryCommand({
        TableName: table("mail-log"),
        IndexName: "byTo",
        KeyConditionExpression: "#t = :t",
        ExpressionAttributeNames: { "#t": "to" },
        ExpressionAttributeValues: { ":t": to.trim().toLowerCase() },
        ScanIndexForward: false,
        Limit: clampLimit(opts.limit, 25),
        ExclusiveStartKey: decodeCursor(opts.cursor),
      }),
    );
    return { items: (out.Items ?? []) as MailLogEntry[], cursor: encodeCursor(out.LastEvaluatedKey) };
  },
};
