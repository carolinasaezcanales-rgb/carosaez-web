/**
 * Ediciones de colecciones y categorías (tabla carosaez-settings, ítem `collections`).
 * Se superponen al catálogo base de `src/lib/catalog.ts`: nombre, textos e imagen son editables
 * desde /admin/colecciones; los slugs y la pertenencia de productos siguen siendo estructurales.
 */
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import { postgres } from "@/server/postgres";
import type { CollectionOverrides } from "@/components/admin/catalog/collection-types";
import { describeError, nowIso } from "./util";

const KEY = "collections";

export async function getCollectionOverrides(): Promise<CollectionOverrides> {
  try {
    // En Kilby los ajustes viven en PostgreSQL (store.settings, documento con `key`); DynamoDB solo en el hosting anterior.
    const item = process.env.DATABASE_URL
      ? (await postgres().query("SELECT document FROM store.settings WHERE key = $1", [KEY])).rows[0]?.document
      : (await ddb().send(new GetCommand({ TableName: table("settings"), Key: { key: KEY } }))).Item;
    const value = (item as { value?: Partial<CollectionOverrides> } | undefined)?.value;
    return { collections: value?.collections ?? {}, categories: value?.categories ?? {} };
  } catch (error) {
    console.error("[collections] sin ediciones (error de lectura):", describeError(error));
    return { collections: {}, categories: {} };
  }
}

export async function saveCollectionOverrides(value: CollectionOverrides, actor: string) {
  const item = { key: KEY, value, updatedAt: nowIso(), updatedBy: actor };
  if (process.env.DATABASE_URL) {
    await postgres().query("INSERT INTO store.settings (document) VALUES ($1) ON CONFLICT (key) DO UPDATE SET document = EXCLUDED.document", [item]);
    return;
  }
  await ddb().send(new PutCommand({ TableName: table("settings"), Item: item }));
}
