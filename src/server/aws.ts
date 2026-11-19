/**
 * Clientes AWS singleton. Local usa el perfil de AWS_PROFILE (neuramorphic);
 * en la instancia EC2 usa el rol carosaez-ec2-role. Solo servidor.
 */
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { SESv2Client } from "@aws-sdk/client-sesv2";
import { CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider";
import { S3Client } from "@aws-sdk/client-s3";
import { serverEnv } from "@/server/env";

const g = globalThis as unknown as { __cs?: Record<string, unknown> };
const cache = (g.__cs ??= {});
const once = <T>(key: string, make: () => T): T => (cache[key] ??= make()) as T;
const region = serverEnv.region;

export const ddb = () => {
  if (process.env.DATABASE_URL) throw new Error("DynamoDB is disabled while using PostgreSQL");
  return once("ddb", () =>
    DynamoDBDocumentClient.from(new DynamoDBClient({ region }), {
      marshallOptions: { removeUndefinedValues: true, convertClassInstanceToMap: true },
    }),
  );
};
export const ses = () => once("ses", () => new SESv2Client({ region }));
export const cognito = () => once("cognito", () => new CognitoIdentityProviderClient({ region }));
export const s3 = () => once("s3", () => new S3Client({ region }));

/** Nombre físico de tabla: `carosaez-orders`, `carosaez-products`, … */
export const table = (name: Table) => `${serverEnv.tablePrefix}-${name}`;
export type Table =
  | "products" | "orders" | "customers" | "subscribers" | "discounts"
  | "settings" | "campaigns" | "mail-log" | "media" | "audit" | "counters"
  | "sellers" | "seller-events" | "seller-commissions" | "seller-withdrawals" | "visits" | "tickets";
