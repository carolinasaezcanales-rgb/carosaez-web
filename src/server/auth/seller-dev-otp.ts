/**
 * SOLO LOCAL, con el pool de vendedoras de Cognito configurado: con DEV_OTP_ECHO=1 reemplaza el hash del código
 * vigente en la tabla del OTP por el de un código conocido de 4 dígitos y lo escribe en consola y en un archivo
 * (DEV_OTP_FILE_SELLER, por defecto <tmp>/cs-dev-otp-seller.json). En producción no se ejecuta.
 * (Sin Cognito configurado no hace falta: `seller.ts` usa un OTP local propio.)
 */
import { createHash, randomInt } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "@/server/aws";
import { serverEnv } from "@/server/env";

export async function devEchoSellerOtp(email: string, messageId?: string) {
  if (serverEnv.isProduction || process.env.NODE_ENV === "production" || process.env.DEV_OTP_ECHO !== "1") return;
  const tableName = serverEnv.sellers.otpTable;
  const record = (await ddb().send(new GetCommand({ TableName: tableName, Key: { email } }))).Item as { salt?: string } | undefined;
  if (!record?.salt) return;
  const code = String(randomInt(0, 10 ** serverEnv.sellers.otpLength)).padStart(serverEnv.sellers.otpLength, "0");
  await ddb().send(
    new UpdateCommand({
      TableName: tableName,
      Key: { email },
      UpdateExpression: "SET codeHash = :h, attempts = :zero",
      ExpressionAttributeValues: { ":h": createHash("sha256").update(`${record.salt}:${code}`).digest("hex"), ":zero": 0 },
    }),
  );
  const file = process.env.DEV_OTP_FILE_SELLER || path.join(os.tmpdir(), "cs-dev-otp-seller.json");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ email, code, messageId, at: new Date().toISOString() }));
  console.info(`[dev-otp:vendedoras] ${email} -> ${code} (SES MessageId: ${messageId ?? "n/d"})`);
}
