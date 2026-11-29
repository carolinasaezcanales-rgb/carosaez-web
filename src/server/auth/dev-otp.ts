/**
 * SOLO LOCAL. Con APP_ENV=local, NODE_ENV!=production y DEV_OTP_ECHO=1 permite probar el ingreso sin leer la bandeja:
 * el código queda en un archivo (DEV_OTP_FILE, por defecto <tmp>/cs-dev-otp.json) y en la consola del servidor.
 *  - PostgreSQL (`devEchoCode`): escribe el código que se acaba de generar; no toca la base.
 *  - Cognito (`devEchoOtp`): reemplaza el hash del código vigente en la tabla del OTP por el de un código conocido.
 * En producción este módulo no hace nada: lo impiden APP_ENV y, además, NODE_ENV (`next start` siempre es production),
 * con la misma guarda en quien lo llama y aquí.
 */
import { createHash, randomInt } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "@/server/aws";
import { serverEnv } from "@/server/env";
import { maskEmail } from "@/server/redact";

/** Única condición bajo la cual se puede mostrar un código: nunca en producción. */
export const devOtpEchoEnabled = () =>
  !serverEnv.isProduction && process.env.NODE_ENV !== "production" && process.env.DEV_OTP_ECHO === "1";

async function writeEcho(payload: Record<string, unknown>) {
  const file = process.env.DEV_OTP_FILE || path.join(os.tmpdir(), "cs-dev-otp.json");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ ...payload, at: new Date().toISOString() }));
}

/** PostgreSQL: deja a la vista el código recién generado (solo desarrollo). */
export async function devEchoCode(email: string, code: string) {
  if (!devOtpEchoEnabled()) return;
  await writeEcho({ email, code });
  console.info(`[dev-otp] ${maskEmail(email)} -> ${code}`);
}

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
