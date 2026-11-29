/**
 * Suscripción vía el repositorio `subscribers` de DATOS. Los correos llevan un token de baja firmado y
 * sin estado (tokens.ts), por eso la baja se hace directo por correo; los tokens del repositorio
 * (`unsubscribeByToken`) siguen siendo válidos en /baja.
 */
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import { postgres } from "@/server/postgres";
import { getSubscriber, subscribe } from "@/server/repos/subscribers";
import { scanAll } from "@/server/repos/util";
import type { Subscriber } from "@/server/types";

const norm = (email: string) => email.trim().toLowerCase();

export async function subscribeEmail(email: string, source: Subscriber["source"]): Promise<{ created: boolean; subscriber: Subscriber }> {
  const before = await getSubscriber(email);
  if (before?.status === "subscribed") return { created: false, subscriber: before };
  return { created: true, subscriber: await subscribe(email, source) };
}

/** Idempotente: si la dirección no existe, no hace nada. */
export async function unsubscribeEmail(email: string): Promise<void> {
  if (process.env.DATABASE_URL) {
    await postgres().query(
      "UPDATE store.subscribers SET document = document || jsonb_build_object('status', 'unsubscribed', 'unsubscribedAt', $2::text) WHERE email = $1",
      [norm(email), new Date().toISOString()],
    );
    return;
  }
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("subscribers"),
        Key: { email: norm(email) },
        UpdateExpression: "SET #s = :u, unsubscribedAt = :now",
        ConditionExpression: "attribute_exists(email)",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: { ":u": "unsubscribed", ":now": new Date().toISOString() },
      }),
    );
  } catch (error) {
    if ((error as Error).name !== "ConditionalCheckFailedException") throw error;
  }
}

export async function listSubscribedEmails(): Promise<string[]> {
  if (process.env.DATABASE_URL) {
    const { rows } = await postgres().query("SELECT email FROM store.subscribers WHERE document->>'status' = 'subscribed' ORDER BY email");
    return rows.map((row) => row.email as string);
  }
  const items = await scanAll<Subscriber>({
    TableName: table("subscribers"),
    FilterExpression: "#s = :s",
    ExpressionAttributeNames: { "#s": "status" },
    ExpressionAttributeValues: { ":s": "subscribed" },
  });
  return items.map((i) => i.email);
}
