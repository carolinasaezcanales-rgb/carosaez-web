/**
 * Estado compartido del módulo de envíos en la tabla `carosaez-counters` (clave `name`, sin tablas nuevas):
 *  - `chilexpress-certificate:open`       certificado (retiro) abierto del día y sus pedidos
 *  - `chilexpress-certificate:closed:<n>` certificados cerrados (PDF en S3)
 *  - `chilexpress-certificate:last`       día (Chile) del último cierre automático
 *  - `lock:<nombre>`                      bloqueos con vencimiento (cron, etiqueta por pedido)
 */
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";

export const isConditionalFailure = (error: unknown) => (error as { name?: string })?.name === "ConditionalCheckFailedException";

export async function getItem<T extends Record<string, unknown>>(name: string): Promise<T | null> {
  const out = await ddb().send(new GetCommand({ TableName: table("counters"), Key: { name } }));
  return (out.Item as T | undefined) ?? null;
}

/** Fusiona campos en un ítem (lo crea si no existe). */
export async function mergeItem(name: string, fields: Record<string, unknown>): Promise<void> {
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = {};
  const sets: string[] = [];
  Object.entries(fields).forEach(([k, v], i) => {
    if (v === undefined) return;
    names[`#f${i}`] = k;
    values[`:f${i}`] = v;
    sets.push(`#f${i} = :f${i}`);
  });
  if (!sets.length) return;
  await ddb().send(
    new UpdateCommand({
      TableName: table("counters"),
      Key: { name },
      UpdateExpression: `SET ${sets.join(", ")}`,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
    }),
  );
}

/**
 * Bloqueo con vencimiento sobre un ítem de counters. Devuelve un token (para liberar) o null si otro lo tiene.
 * El vencimiento evita que un proceso caído deje el bloqueo para siempre.
 */
export async function acquireLock(lockName: string, ttlMs: number): Promise<string | null> {
  const token = `${process.pid}-${Math.random().toString(36).slice(2, 10)}`;
  const now = Date.now();
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("counters"),
        Key: { name: `lock:${lockName}` },
        UpdateExpression: "SET lockUntil = :until, lockOwner = :owner",
        ConditionExpression: "attribute_not_exists(lockUntil) OR lockUntil < :now",
        ExpressionAttributeValues: { ":until": now + ttlMs, ":owner": token, ":now": now },
      }),
    );
    return token;
  } catch (error) {
    if (isConditionalFailure(error)) return null;
    throw error;
  }
}

/** Extiende un bloqueo propio (latido de tareas largas). false si el bloqueo ya no es nuestro. */
export async function renewLock(lockName: string, token: string, ttlMs: number): Promise<boolean> {
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("counters"),
        Key: { name: `lock:${lockName}` },
        UpdateExpression: "SET lockUntil = :until",
        ConditionExpression: "lockOwner = :owner",
        ExpressionAttributeValues: { ":until": Date.now() + ttlMs, ":owner": token },
      }),
    );
    return true;
  } catch (error) {
    if (!isConditionalFailure(error)) console.error("[envios] no se pudo renovar el bloqueo", lockName, error instanceof Error ? error.message : error);
    return false;
  }
}

export async function releaseLock(lockName: string, token: string): Promise<void> {
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("counters"),
        Key: { name: `lock:${lockName}` },
        UpdateExpression: "REMOVE lockUntil, lockOwner",
        ConditionExpression: "lockOwner = :owner",
        ExpressionAttributeValues: { ":owner": token },
      }),
    );
  } catch (error) {
    if (!isConditionalFailure(error)) console.error("[envios] no se pudo liberar el bloqueo", lockName, error instanceof Error ? error.message : error);
  }
}
