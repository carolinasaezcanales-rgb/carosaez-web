/**
 * Ediciones de colecciones y categorías (tabla carosaez-settings, ítem `collections`).
 * Se superponen al catálogo base de `src/lib/catalog.ts`: nombre, textos e imagen son editables
 * desde /admin/colecciones; los slugs y la pertenencia de productos siguen siendo estructurales.
 */
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import type { CollectionOverrides } from "@/components/admin/catalog/collection-types";
import { describeError, nowIso } from "./util";

const KEY = "collections";

export async function getCollectionOverrides(): Promise<CollectionOverrides> {
  try {
    const res = await ddb().send(new GetCommand({ TableName: table("settings"), Key: { key: KEY } }));
    const value = res.Item?.value as Partial<CollectionOverrides> | undefined;
    return { collections: value?.collections ?? {}, categories: value?.categories ?? {} };
  } catch (error) {
    console.error("[collections] sin ediciones (error de lectura):", describeError(error));
    return { collections: {}, categories: {} };
  }
}

export async function saveCollectionOverrides(value: CollectionOverrides, actor: string) {
  await ddb().send(new PutCommand({ TableName: table("settings"), Item: { key: KEY, value, updatedAt: nowIso(), updatedBy: actor } }));
}
