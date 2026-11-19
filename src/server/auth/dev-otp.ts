/**
 * SOLO LOCAL. Con APP_ENV=local, NODE_ENV!=production y DEV_OTP_ECHO=1 permite probar el flujo sin leer la bandeja:
 * reemplaza el hash del código vigente en la tabla del OTP por el de un código conocido y lo escribe en un archivo
 * (DEV_OTP_FILE, por defecto <tmp>/cs-dev-otp.json) y en la consola del servidor. El correo real igualmente sale por SES
 * (la consola muestra su MessageId). En producción este módulo no se ejecuta (guarda doble en customer.ts + aquí)
 * y el rol de la instancia ni siquiera tiene permiso de escritura sobre la tabla.
 */
import { createHash, randomInt } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "@/server/aws";
import { serverEnv } from "@/server/env";

export async function devEchoOtp(email: string, messageId?: string) {
  if (serverEnv.isProduction || process.env.NODE_ENV === "production" || process.env.DEV_OTP_ECHO !== "1") return;
  const tableName = `${serverEnv.tablePrefix}-auth-otp`;
  const record = (await ddb().send(new GetCommand({ TableName: tableName, Key: { email } }))).Item as { salt?: string } | undefined;
  if (!record?.salt) return;
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await ddb().send(
    new UpdateCommand({
      TableName: tableName,
      Key: { email },
      UpdateExpression: "SET codeHash = :h, attempts = :zero",
      ExpressionAttributeValues: { ":h": createHash("sha256").update(`${record.salt}:${code}`).digest("hex"), ":zero": 0 },
    }),
  );
  const file = process.env.DEV_OTP_FILE || path.join(os.tmpdir(), "cs-dev-otp.json");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ email, code, messageId, at: new Date().toISOString() }));
  console.info(`[dev-otp] ${email} -> ${code} (SES MessageId: ${messageId ?? "n/d"})`);
}
