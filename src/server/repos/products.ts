/**
 * Catálogo persistido (tabla carosaez-products, pk `slug`, GSI byStatus).
 * Si la tabla está vacía o inalcanzable, las lecturas caen a la semilla estática para que la
 * tienda nunca quede vacía (se registra en consola; no se rompe nada).
 */
import { GetCommand, PutCommand, ScanCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { postgres } from "@/server/postgres";
import { z } from "zod";
import { seedStoredProducts } from "@/lib/catalog-seed";
import { ddb, table } from "@/server/aws";
import type { StoredProduct } from "../types";
import { audit } from "./audit";
import { stockKey } from "./domain";
import { InsufficientStockError, NotFoundError, ValidationError } from "./errors";
import { describeError, isConditionalFailure, nowIso, revalidate, scanAll } from "./util";

export type ProductStatusFilter = "active" | "draft" | "archived" | "all";

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const storedProductSchema = z.object({
  slug: z.string().regex(SLUG_RE).max(80),
  id: z.string().min(1).max(40),
  sku: z.string().min(2).max(40).optional(),
  ean: z.string().regex(/^\d{13}$/).optional(),
  variantCodes: z.record(z.string(), z.object({ sku: z.string().min(2).max(60), ean: z.string().regex(/^\d{13}$/) })).optional(),
  supplierCode: z.string().max(60).optional(),
  source: z.string().max(40).optional(),
  name: z.string().trim().min(1).max(120),
  tagline: z.string().max(240),
  description: z.string().max(4000),
  price: z.number().int().min(0).max(100_000_000),
  compareAtPrice: z.number().int().min(0).max(100_000_000).optional(),
  costPrice: z.number().int().min(0).max(100_000_000).optional(),
  category: z.string().min(1).max(40),
  collection: z.string().min(1).max(40),
  material: z.string().min(1).max(60),
  tone: z.enum(["dorado", "plateado"]),
  images: z.array(z.string().min(1).max(300)).max(20),
  imageAlts: z.record(z.string(), z.string()).optional(),
  option: z.object({ name: z.string().min(1).max(40), values: z.array(z.string().min(1).max(40)).min(1).max(60) }).optional(),
  stockByOption: z.record(z.string().min(1), z.number().int().min(0).max(1_000_000)),
  weightGrams: z.number().min(0).max(100_000),
  dimensionsCm: z.object({ l: z.number().min(0), w: z.number().min(0), h: z.number().min(0) }).optional(),
  details: z.array(z.object({ label: z.string(), value: z.string() })).max(30),
  badges: z.array(z.string()).max(10),
  rating: z.number().min(0).max(5),
  reviewCount: z.number().int().min(0),
  featured: z.boolean().optional(),
  status: z.enum(["active", "draft", "archived"]),
  releasedAt: z.string().min(4),
  updatedAt: z.string().min(4),
});

/* ——— respaldo estático ——— */

let lastFallbackLog = 0;
function logFallback(reason: string) {
  const now = Date.now();
  if (now - lastFallbackLog < 60_000) return;
  lastFallbackLog = now;
  console.warn(`[products] usando catálogo estático de respaldo (${reason})`);
}

const clone = <T>(value: T): T => structuredClone(value);

function staticProducts(status: ProductStatusFilter): StoredProduct[] {
  return clone(seedStoredProducts).filter((p) => status === "all" || p.status === status);
}

/** true si la tabla no tiene ningún producto (o es inalcanzable). `null` = falló la consulta. */
export async function productsTableIsEmpty(): Promise<boolean | null> {
  try {
    if (process.env.DATABASE_URL) {
      const result = await postgres().query("SELECT 1 FROM store.products LIMIT 1");
      return result.rows.length === 0;
    }
    const out = await ddb().send(new ScanCommand({ TableName: table("products"), Limit: 1, ProjectionExpression: "slug" }));
    return (out.Items?.length ?? 0) === 0;
  } catch (error) {
    logFallback(describeError(error));
    return null;
  }
}

/* ——— lectura ——— */

export async function listProducts(opts: { status?: ProductStatusFilter } = {}): Promise<StoredProduct[]> {
  return (await listProductsWithSource(opts)).items;
}

/** Como `listProducts`, pero indica si los datos vienen de DynamoDB o del catálogo estático de respaldo. */
export async function listProductsWithSource(
  opts: { status?: ProductStatusFilter } = {},
): Promise<{ items: StoredProduct[]; source: "dynamodb" | "postgres" | "static" }> {
  const status = opts.status ?? "active";
  let items: StoredProduct[];
  try {
    if (process.env.DATABASE_URL) {
      const result = status === "all"
        ? await postgres().query("SELECT document FROM store.products ORDER BY slug")
        : await postgres().query(
            "SELECT document FROM store.products WHERE document->>'status' = $1 ORDER BY document->>'releasedAt' DESC, slug",
            [status],
          );
      items = result.rows.map(row => row.document as StoredProduct);
    } else if (status === "all") {
      items = await scanAll<StoredProduct>({ TableName: table("products") });
    } else {
      const out = await ddb().send(
        new QueryCommand({
          TableName: table("products"),
          IndexName: "byStatus",
          KeyConditionExpression: "#s = :s",
          ExpressionAttributeNames: { "#s": "status" },
          ExpressionAttributeValues: { ":s": status },
          ScanIndexForward: false,
        }),
      );
      items = (out.Items ?? []) as StoredProduct[];
      // Paginación del índice (el catálogo es pequeño, pero no asumimos <1 MB).
      let key = out.LastEvaluatedKey;
      while (key) {
        const more = await ddb().send(
          new QueryCommand({
            TableName: table("products"),
            IndexName: "byStatus",
            KeyConditionExpression: "#s = :s",
            ExpressionAttributeNames: { "#s": "status" },
            ExpressionAttributeValues: { ":s": status },
            ScanIndexForward: false,
            ExclusiveStartKey: key,
          }),
        );
        items.push(...((more.Items ?? []) as StoredProduct[]));
        key = more.LastEvaluatedKey;
      }
    }
  } catch (error) {
    logFallback(describeError(error));
    return { items: staticProducts(status), source: "static" };
  }
  if (items.length === 0) {
    const empty = await productsTableIsEmpty();
    if (empty !== false) {
      if (empty) logFallback("tabla vacía");
      return { items: staticProducts(status), source: "static" };
    }
  }
  return { items: items.map(normalizeProduct), source: process.env.DATABASE_URL ? "postgres" : "dynamodb" };
}

export async function getProduct(slug: string): Promise<StoredProduct | null> {
  try {
    const item = process.env.DATABASE_URL
      ? (await postgres().query("SELECT document FROM store.products WHERE slug = $1", [slug])).rows[0]?.document
      : (await ddb().send(new GetCommand({ TableName: table("products"), Key: { slug } }))).Item;
    if (item) return normalizeProduct(item as StoredProduct);
    const empty = await productsTableIsEmpty();
    if (empty !== false) {
      const fallback = seedStoredProducts.find((p) => p.slug === slug);
      return fallback ? clone(fallback) : null;
    }
    return null;
  } catch (error) {
    logFallback(describeError(error));
    const fallback = seedStoredProducts.find((p) => p.slug === slug);
    return fallback ? clone(fallback) : null;
  }
}

function normalizeProduct(p: StoredProduct): StoredProduct {
  return { ...p, stockByOption: p.stockByOption ?? {}, images: p.images ?? [], details: p.details ?? [], badges: p.badges ?? [] };
}

/* ——— escritura ——— */

/** Upsert del producto (valida, revalida la caché de la tienda y deja huella en auditoría). */
export async function saveProduct(p: StoredProduct, actor: string): Promise<StoredProduct> {
  const parsed = storedProductSchema.safeParse(p);
  if (!parsed.success) {
    throw new ValidationError(`Producto inválido: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  }
  const item = { ...p, updatedAt: nowIso() } as StoredProduct;
  if (process.env.DATABASE_URL) {
    await postgres().query("INSERT INTO store.products (document) VALUES ($1) ON CONFLICT (slug) DO UPDATE SET document = EXCLUDED.document", [item]);
  } else {
    await ddb().send(new PutCommand({ TableName: table("products"), Item: item }));
  }
  await revalidate("products", `product:${item.slug}`, "catalog");
  await audit.log(actor, "product.save", "product", item.slug, { status: item.status, price: item.price });
  return item;
}

/** "Eliminar" archiva el producto (status=archived): conserva el historial de pedidos. */
export async function deleteProduct(slug: string, actor: string): Promise<void> {
  try {
    if (process.env.DATABASE_URL) {
      const result = await postgres().query(
        "UPDATE store.products SET document = document || $2::jsonb WHERE slug = $1",
        [slug, { status: "archived", updatedAt: nowIso() }],
      );
      if (!result.rowCount) throw new NotFoundError(`El producto ${slug}`);
    } else await ddb().send(
      new UpdateCommand({
        TableName: table("products"),
        Key: { slug },
        UpdateExpression: "SET #s = :s, updatedAt = :now",
        ConditionExpression: "attribute_exists(slug)",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: { ":s": "archived", ":now": nowIso() },
      }),
    );
  } catch (error) {
    if (isConditionalFailure(error)) throw new NotFoundError(`El producto ${slug}`);
    throw error;
  }
  await revalidate("products", `product:${slug}`, "catalog");
  await audit.log(actor, "product.archive", "product", slug);
}

/**
 * Suma `delta` (puede ser negativo) al stock de una opción de forma atómica; nunca deja el stock bajo 0.
 * Devuelve el stock resultante. Lanza `InsufficientStockError` o `NotFoundError`.
 */
export async function adjustStock(slug: string, option: string | "_", delta: number, actor: string, reason?: string): Promise<number> {
  if (!Number.isInteger(delta)) throw new ValidationError("El ajuste de stock debe ser un número entero.");
  const key = stockKey(option === "_" ? undefined : option);
  const need = delta < 0 ? -delta : 0;
  try {
    let stock: number;
    if (process.env.DATABASE_URL) {
      const result = await postgres().query("SELECT store.adjust_stock($1, $2, $3) AS stock", [slug, key, delta]);
      stock = result.rows[0].stock;
      if (stock == null) {
        const product = await postgres().query("SELECT 1 FROM store.products WHERE slug = $1", [slug]);
        if (!product.rowCount) throw new NotFoundError(`El producto ${slug}`);
        throw new InsufficientStockError(slug, key);
      }
    } else {
      const out = await ddb().send(
        new UpdateCommand({
          TableName: table("products"),
          Key: { slug },
          UpdateExpression: "SET stockByOption.#o = if_not_exists(stockByOption.#o, :zero) + :d",
          ConditionExpression: delta < 0 ? "attribute_exists(slug) AND stockByOption.#o >= :need" : "attribute_exists(slug)",
          ExpressionAttributeNames: { "#o": key },
          ExpressionAttributeValues: { ":d": delta, ":zero": 0, ...(delta < 0 ? { ":need": need } : {}) },
          ReturnValues: "UPDATED_NEW",
        }),
      );
      stock = Number((out.Attributes?.stockByOption as Record<string, number> | undefined)?.[key] ?? 0);
    }
    await revalidate("products", `product:${slug}`);
    if (delta !== 0) await audit.log(actor, "stock.adjust", "product", slug, { option: key, delta, stock, ...(reason ? { reason } : {}) });
    return stock;
  } catch (error) {
    if (isConditionalFailure(error)) {
      const exists = await ddb().send(new GetCommand({ TableName: table("products"), Key: { slug }, ProjectionExpression: "slug" }));
      if (!exists.Item) throw new NotFoundError(`El producto ${slug}`);
      throw new InsufficientStockError(slug, key);
    }
    throw error;
  }
}
