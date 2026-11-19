/**
 * Tope global diario de consultas a Luma (cada una cuesta dinero) y contadores anónimos de uso.
 * `carosaez-counters`: reserva atómica ANTES de llamar al modelo; se devuelve si falla.
 * Solo se guardan números: nunca la foto, el texto ni la IP.
 */
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";

export const LUMA_LIMITS = { day: 300 } as const;

function bucket(now = new Date()) {
  const day = now.toISOString().slice(0, 10).replaceAll("-", "");
  return { day, expiresAt: Math.floor(now.getTime() / 1000) + 3 * 86400 };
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

export type LumaReservation = { ok: true; release: () => Promise<void> } | { ok: false };

export async function reserveLuma(): Promise<LumaReservation> {
  const b = bucket();
  const name = `luma#d#${b.day}`;
  try {
    await bump(name, b.expiresAt, 1, LUMA_LIMITS.day);
  } catch (e) {
    if (isConditionFailed(e)) return { ok: false };
    throw e;
  }
  let released = false;
  return {
    ok: true,
    release: async () => {
      if (released) return;
      released = true;
      await bump(name, b.expiresAt, -1).catch(() => {});
    },
  };
}

/** Contadores anónimos de consultas atendidas (con/sin foto). Nunca lanza. */
export async function countLumaSuccess(withPhoto: boolean) {
  const b = bucket();
  await Promise.allSettled([
    bump(`luma#ok#${b.day}`, b.expiresAt, 1),
    ...(withPhoto ? [bump(`luma#photo#${b.day}`, b.expiresAt, 1)] : []),
  ]);
}
