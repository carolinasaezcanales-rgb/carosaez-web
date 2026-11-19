/**
 * Límite de uso de la generación de imágenes con IA (cada llamada cuesta dinero).
 * Contadores atómicos en DynamoDB `carosaez-counters`: máx. 12 por hora y 40 por día (UTC) en total.
 * Se reserva ANTES de llamar al modelo y se devuelve si la generación falla.
 */
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";

export const IMAGEGEN_LIMITS = { hour: 12, day: 40 } as const;

type Scope = "hour" | "day";

function buckets(now = new Date()) {
  const iso = now.toISOString(); // 2026-10-31T14:05:00.000Z
  const day = iso.slice(0, 10).replaceAll("-", "");
  const hour = `${day}${iso.slice(11, 13)}`;
  const ttl = Math.floor(now.getTime() / 1000);
  return {
    hour: { name: `imagegen#h#${hour}`, expiresAt: ttl + 2 * 3600 },
    day: { name: `imagegen#d#${day}`, expiresAt: ttl + 2 * 86400 },
  };
}

async function bump(name: string, expiresAt: number, delta: 1 | -1, max?: number) {
  await ddb().send(
    new UpdateCommand({
      TableName: table("counters"),
      Key: { name },
      UpdateExpression: "SET expiresAt = :exp ADD #n :d",
      ExpressionAttributeNames: { "#n": "value" },
      ExpressionAttributeValues: { ":d": delta, ":exp": expiresAt, ...(max ? { ":max": max } : {}) },
      ...(max ? { ConditionExpression: "attribute_not_exists(#n) OR #n < :max" } : {}),
    }),
  );
}

const isConditionFailed = (e: unknown) => (e as { name?: string })?.name === "ConditionalCheckFailedException";

export type Reservation = { ok: true; release: () => Promise<void> } | { ok: false; scope: Scope };

export async function reserveGeneration(): Promise<Reservation> {
  const b = buckets();
  try {
    await bump(b.hour.name, b.hour.expiresAt, 1, IMAGEGEN_LIMITS.hour);
  } catch (e) {
    if (isConditionFailed(e)) return { ok: false, scope: "hour" };
    throw e;
  }
  try {
    await bump(b.day.name, b.day.expiresAt, 1, IMAGEGEN_LIMITS.day);
  } catch (e) {
    await bump(b.hour.name, b.hour.expiresAt, -1).catch(() => {});
    if (isConditionFailed(e)) return { ok: false, scope: "day" };
    throw e;
  }
  let released = false;
  return {
    ok: true,
    release: async () => {
      if (released) return;
      released = true;
      await Promise.allSettled([bump(b.hour.name, b.hour.expiresAt, -1), bump(b.day.name, b.day.expiresAt, -1)]);
    },
  };
}
