/** Auditoría: quién hizo qué. Nunca debe romper la operación principal (log best-effort). */
import { postgres } from "@/server/postgres";
import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import type { AuditEntry } from "../types";
import { clampLimit, decodeCursor, describeError, encodeCursor, nowIso } from "./util";

const newId = () => `${nowIso()}#${crypto.randomUUID().slice(0, 8)}`;

export const audit = {
  /** Registra una entrada. No lanza: una falla de auditoría solo se informa por consola. */
  async log(actor: string, action: string, entity: string, id: string, meta?: unknown): Promise<void> {
    try {
      const entry: AuditEntry = { id: newId(), at: nowIso(), actor, action, entity, entityId: id, meta };
      if (process.env.DATABASE_URL) {
        await postgres().query("INSERT INTO store.audit (document) VALUES ($1)", [entry]);
        return;
      }
      await ddb().send(new PutCommand({ TableName: table("audit"), Item: entry }));
    } catch (error) {
      console.error("[audit] no se pudo registrar", action, entity, id, describeError(error));
    }
  },

  /** Historial de una entidad (índice byEntity: `entity` = "tipo:id"; aquí se consulta por entity y se filtra por id). */
  async listByEntity(entity: string, entityId?: string, opts: { limit?: number; cursor?: string } = {}) {
    const limit = clampLimit(opts.limit, 50);
    const out = await ddb().send(
      new QueryCommand({
        TableName: table("audit"),
        IndexName: "byEntity",
        KeyConditionExpression: "#e = :e",
        ...(entityId ? { FilterExpression: "entityId = :id", ExpressionAttributeValues: { ":e": entity, ":id": entityId } } : { ExpressionAttributeValues: { ":e": entity } }),
        ExpressionAttributeNames: { "#e": "entity" },
        ScanIndexForward: false,
        Limit: entityId ? undefined : limit,
        ExclusiveStartKey: decodeCursor(opts.cursor),
      }),
    );
    const items = ((out.Items ?? []) as AuditEntry[]).slice(0, limit);
    return { items, cursor: encodeCursor(out.LastEvaluatedKey) };
  },
};

export type { AuditEntry };
