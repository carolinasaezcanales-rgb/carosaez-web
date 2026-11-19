/**
 * Utilidades compartidas por los repositorios (solo servidor).
 * Paginación por cursor opaco, escaneos completos y revalidación segura de caché.
 */
import {
  QueryCommand,
  ScanCommand,
  type QueryCommandInput,
  type ScanCommandInput,
} from "@aws-sdk/lib-dynamodb";
import { ddb } from "@/server/aws";

export const nowIso = () => new Date().toISOString();

type Key = Record<string, unknown>;

export function encodeCursor(key: Key | undefined): string | undefined {
  if (!key) return undefined;
  return Buffer.from(JSON.stringify(key), "utf8").toString("base64url");
}

export function decodeCursor(cursor: string | undefined): Key | undefined {
  if (!cursor) return undefined;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    return parsed && typeof parsed === "object" ? (parsed as Key) : undefined;
  } catch {
    return undefined;
  }
}

export function clampLimit(limit: number | undefined, fallback = 25, max = 200) {
  if (!Number.isFinite(limit) || !limit || limit < 1) return fallback;
  return Math.min(Math.floor(limit), max);
}

/** Recorre todas las páginas de un Scan (tablas pequeñas: catálogo, descuentos, clientes). */
export async function scanAll<T>(input: ScanCommandInput, maxItems = 20_000): Promise<T[]> {
  const items: T[] = [];
  let key: Key | undefined;
  do {
    const out = await ddb().send(new ScanCommand({ ...input, ExclusiveStartKey: key }));
    items.push(...((out.Items ?? []) as T[]));
    key = out.LastEvaluatedKey;
  } while (key && items.length < maxItems);
  return items;
}

export async function queryAll<T>(input: QueryCommandInput, maxItems = 20_000): Promise<T[]> {
  const items: T[] = [];
  let key: Key | undefined;
  do {
    const out = await ddb().send(new QueryCommand({ ...input, ExclusiveStartKey: key }));
    items.push(...((out.Items ?? []) as T[]));
    key = out.LastEvaluatedKey;
  } while (key && items.length < maxItems);
  return items;
}

/** Página de un Query/Scan con filtros: sigue leyendo hasta juntar `limit` ítems o agotar la tabla. */
export async function pageQuery<T>(
  run: (startKey: Key | undefined, limit: number) => Promise<{ items: T[]; lastKey?: Key }>,
  limit: number,
  cursor?: string,
): Promise<{ items: T[]; cursor?: string }> {
  const items: T[] = [];
  let key = decodeCursor(cursor);
  for (let guard = 0; guard < 50; guard++) {
    const page = await run(key, limit - items.length);
    items.push(...page.items);
    key = page.lastKey;
    if (!key || items.length >= limit) break;
  }
  return { items, cursor: encodeCursor(key) };
}

export function isConditionalFailure(error: unknown) {
  const e = error as { name?: string };
  return e?.name === "ConditionalCheckFailedException";
}

export function isTransactionCancelled(error: unknown) {
  const e = error as { name?: string };
  return e?.name === "TransactionCanceledException";
}

/** Motivos por ítem de una transacción cancelada (`ConditionalCheckFailed`, `None`, …). */
export function cancellationReasons(error: unknown): string[] {
  const e = error as { CancellationReasons?: { Code?: string }[] };
  return (e?.CancellationReasons ?? []).map((reason) => reason.Code ?? "None");
}

/**
 * Invalida las cachés de la tienda. Fuera de Next (scripts, pruebas) no hay contexto y se ignora.
 * `expire: 0` => la próxima visita ya lee datos nuevos (sin servir contenido viejo).
 */
export async function revalidate(...tags: string[]) {
  try {
    const mod = (await import("next/cache")) as { revalidateTag?: (tag: string, profile: { expire: number }) => void };
    for (const tag of tags) mod.revalidateTag?.(tag, { expire: 0 });
  } catch {
    /* sin contexto de Next: nada que invalidar */
  }
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function describeError(error: unknown) {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
