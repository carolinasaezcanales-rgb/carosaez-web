/**
 * Registro de correos enviados (lo escribe el módulo de correo; lo lee el admin).
 * Con PostgreSQL (`DATABASE_URL`): `store.mail_log`, un documento por envío; sin él, DynamoDB carosaez-mail-log.
 */
import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import { postgres } from "@/server/postgres";
import { clampLimit, decodeCursor, encodeCursor, nowIso } from "./util";

const isPostgres = () => Boolean(process.env.DATABASE_URL);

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
    if (isPostgres()) {
      await postgres().query("INSERT INTO store.mail_log (document) VALUES ($1::jsonb)", [JSON.stringify(full)]);
      return full;
    }
    await ddb().send(new PutCommand({ TableName: table("mail-log"), Item: full }));
    return full;
  },

  async get(id: string): Promise<MailLogEntry | null> {
    if (isPostgres()) {
      const { rows } = await postgres().query("SELECT document FROM store.mail_log WHERE id = $1", [id]);
      return (rows[0]?.document as MailLogEntry | undefined) ?? null;
    }
    const out = await ddb().send(new GetCommand({ TableName: table("mail-log"), Key: { id } }));
    return (out.Item as MailLogEntry | undefined) ?? null;
  },

  async update(id: string, patch: Partial<Pick<MailLogEntry, "status" | "messageId" | "error">>) {
    if (isPostgres()) {
      const fields = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
      if (!Object.keys(fields).length) return;
      await postgres().query("UPDATE store.mail_log SET document = document || $2::jsonb WHERE id = $1", [id, JSON.stringify(fields)]);
      return;
    }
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
    if (isPostgres()) {
      const limit = clampLimit(opts.limit, 25);
      const after = decodeCursor(opts.cursor);
      const { rows } = await postgres().query(
        `SELECT document FROM store.mail_log
          WHERE document->>'to' = $1 AND ($2::text IS NULL OR (document->>'at', id) < ($2, $3))
          ORDER BY document->>'at' DESC, id DESC LIMIT $4`,
        [to.trim().toLowerCase(), typeof after?.at === "string" ? after.at : null, typeof after?.id === "string" ? after.id : "", limit + 1],
      );
      const items = rows.slice(0, limit).map((row) => row.document as MailLogEntry);
      const last = items.at(-1);
      return { items, cursor: rows.length > limit && last ? encodeCursor({ at: last.at, id: last.id }) : undefined };
    }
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
