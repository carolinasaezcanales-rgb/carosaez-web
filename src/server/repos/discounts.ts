import { postgres } from "@/server/postgres";
/**
 * Códigos de descuento (tabla carosaez-discounts, pk `code` en MAYÚSCULAS).
 * Si la tabla está vacía o inalcanzable se usan los códigos estáticos de `lib/site.ts` (BIENVENIDA10).
 */
import { GetCommand, PutCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { z } from "zod";
import { commerce } from "@/lib/site";
import { ddb, table } from "@/server/aws";
import type { DiscountCode } from "../types";
import { evaluateDiscount, type DiscountVerdict } from "./domain";
import { ValidationError } from "./errors";
import { describeError, isConditionalFailure, nowIso, scanAll } from "./util";

export const discountSchema = z
  .object({
    code: z.string().trim().min(3).max(32).regex(/^[A-Za-z0-9_-]+$/),
    kind: z.enum(["percent", "fixed"]),
    value: z.number().int().min(1),
    label: z.string().trim().min(1).max(120),
    active: z.boolean(),
    minSubtotal: z.number().int().min(0).optional(),
    maxUses: z.number().int().min(1).optional(),
    uses: z.number().int().min(0),
    startsAt: z.string().optional(),
    endsAt: z.string().optional(),
    firstPurchaseOnly: z.boolean().optional(),
    createdAt: z.string(),
  })
  .refine((d) => d.kind !== "percent" || d.value <= 100, { message: "El porcentaje no puede superar 100" });

const normalizeCode = (code: string) => code.trim().toUpperCase();

function staticDiscounts(): DiscountCode[] {
  return Object.entries(commerce.discountCodes).map(([code, d]) => ({
    code,
    kind: "percent" as const,
    value: d.percent,
    label: d.label,
    active: true,
    uses: 0,
    ...(d.firstPurchaseOnly ? { firstPurchaseOnly: true } : {}),
    createdAt: "2026-01-01T00:00:00.000Z",
  }));
}

async function tableIsEmpty(): Promise<boolean> {
  try {
    if (process.env.DATABASE_URL) return (await postgres().query("SELECT 1 FROM store.discounts LIMIT 1")).rows.length === 0;
    const out = await ddb().send(new ScanCommand({ TableName: table("discounts"), Limit: 1, ProjectionExpression: "code" }));
    return (out.Items?.length ?? 0) === 0;
  } catch {
    return true;
  }
}

export async function getDiscount(code: string): Promise<DiscountCode | null> {
  const key = normalizeCode(code);
  if (!key) return null;
  try {
    const item = process.env.DATABASE_URL
      ? (await postgres().query("SELECT document FROM store.discounts WHERE code = $1", [key])).rows[0]?.document
      : (await ddb().send(new GetCommand({ TableName: table("discounts"), Key: { code: key } }))).Item;
    if (item) return item as DiscountCode;
    if (await tableIsEmpty()) return staticDiscounts().find((d) => d.code === key) ?? null;
    return null;
  } catch (error) {
    console.error("[discounts] usando códigos estáticos:", describeError(error));
    return staticDiscounts().find((d) => d.code === key) ?? null;
  }
}

export async function listDiscounts(): Promise<DiscountCode[]> {
  try {
    const items: DiscountCode[] = process.env.DATABASE_URL
      ? (await postgres().query("SELECT document FROM store.discounts")).rows.map(row => row.document)
      : await scanAll<DiscountCode>({ TableName: table("discounts") });
    if (items.length) return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    console.error("[discounts] usando códigos estáticos:", describeError(error));
  }
  return staticDiscounts();
}

/** Crea o edita un código. En ediciones conserva el conteo de usos real. */
export async function saveDiscount(d: Omit<DiscountCode, "uses" | "createdAt"> & Partial<Pick<DiscountCode, "uses" | "createdAt">>): Promise<DiscountCode> {
  const code = normalizeCode(d.code);
  const existing = process.env.DATABASE_URL ? { Item: undefined } : await ddb().send(new GetCommand({ TableName: table("discounts"), Key: { code } }));
  const prev = existing.Item as DiscountCode | undefined;
  const candidate: DiscountCode = {
    ...d,
    code,
    uses: prev?.uses ?? d.uses ?? 0,
    createdAt: prev?.createdAt ?? d.createdAt ?? nowIso(),
  };
  const parsed = discountSchema.safeParse(candidate);
  if (!parsed.success) throw new ValidationError(`Descuento inválido: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
  if (process.env.DATABASE_URL) {
    const result = await postgres().query(
      `INSERT INTO store.discounts (document) VALUES ($1) ON CONFLICT (code) DO UPDATE
       SET document = EXCLUDED.document || jsonb_strip_nulls(jsonb_build_object(
         'uses', discounts.document->'uses', 'createdAt', discounts.document->'createdAt'))
       RETURNING document`, [candidate],
    );
    return result.rows[0].document;
  }
  await ddb().send(new PutCommand({ TableName: table("discounts"), Item: candidate }));
  return candidate;
}

export async function deleteDiscount(code: string): Promise<void> {
  if (process.env.DATABASE_URL) {
    await postgres().query("DELETE FROM store.discounts WHERE code = $1", [normalizeCode(code)]);
    return;
  }
  const { DeleteCommand } = await import("@aws-sdk/lib-dynamodb");
  await ddb().send(new DeleteCommand({ TableName: table("discounts"), Key: { code: normalizeCode(code) } }));
}

/**
 * Valida un código para un subtotal (existencia, vigencia, mínimo, usos). No consume.
 * `{ ok: true, discount, amount }` o `{ ok: false, reason, message }`.
 */
export async function validateDiscount(code: string, subtotal: number): Promise<DiscountVerdict> {
  return evaluateDiscount(await getDiscount(code), subtotal);
}

/**
 * Suma un uso de forma atómica respetando `maxUses` y `active`. `true` si se consumió,
 * `false` si el código no existe, está inactivo o agotó sus usos. Con códigos estáticos no cuenta nada.
 */
export async function consumeDiscount(code: string): Promise<boolean> {
  const key = normalizeCode(code);
  if (process.env.DATABASE_URL) {
    const result = await postgres().query(
      `UPDATE store.discounts SET document = jsonb_set(document, '{uses}', to_jsonb(COALESCE((document->>'uses')::int,0) + 1))
       WHERE code = $1 AND document->>'active' = 'true'
         AND (document->>'maxUses' IS NULL OR COALESCE((document->>'uses')::int,0) < (document->>'maxUses')::int)`, [key],
    );
    return result.rowCount === 1 || ((await tableIsEmpty()) && staticDiscounts().some(d => d.code === key));
  }
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("discounts"),
        Key: { code: key },
        UpdateExpression: "ADD uses :one",
        ConditionExpression: "attribute_exists(code) AND active = :t AND (attribute_not_exists(maxUses) OR uses < maxUses)",
        ExpressionAttributeValues: { ":one": 1, ":t": true },
      }),
    );
    return true;
  } catch (error) {
    if (isConditionalFailure(error)) return (await tableIsEmpty()) && staticDiscounts().some((d) => d.code === key);
    throw error;
  }
}

/** Devuelve un uso (p. ej. si el pedido se cancela). Nunca baja de 0. */
export async function releaseDiscount(code: string): Promise<void> {
  if (process.env.DATABASE_URL) {
    await postgres().query(
      `UPDATE store.discounts SET document = jsonb_set(document, '{uses}', to_jsonb((document->>'uses')::int - 1))
       WHERE code = $1 AND (document->>'uses')::int > 0`, [normalizeCode(code)],
    );
    return;
  }
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("discounts"),
        Key: { code: normalizeCode(code) },
        UpdateExpression: "ADD uses :minus",
        ConditionExpression: "attribute_exists(code) AND uses > :zero",
        ExpressionAttributeValues: { ":minus": -1, ":zero": 0 },
      }),
    );
  } catch (error) {
    if (!isConditionalFailure(error)) throw error;
  }
}
