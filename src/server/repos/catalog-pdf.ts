/**
 * Registro del catálogo general en PDF (tabla carosaez-settings, ítem `catalog-pdf`).
 * Guarda qué se incluyó en la última generación bueno (para avisar cuántos productos faltan) y el resultado del
 * último intento fallido, sin pisar el último catálogo válido.
 */
import { GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import { audit } from "./audit";
import { describeError, nowIso } from "./util";

const KEY = "catalog-pdf";

export type CatalogPdfMeta = {
  /** Clave del PDF en el bucket de medios: private/catalog/catalogo-general-<huella>.pdf */
  s3Key: string;
  /** Momento ANTES de leer los productos: una edición durante la generación cuenta como cambio posterior. */
  generatedAt: string;
  finishedAt: string;
  bytes: number;
  pageCount: number;
  productCount: number;
  /** slug → huella de lo que se dibuja de ese producto. */
  entries: Record<string, string>;
  fingerprint: string;
  layoutVersion: number;
  trigger: "manual" | "cron";
  generatedBy: string;
  durationMs: number;
  /** Productos sin foto descargable (aparecen con un marcador). */
  missingImages?: string[];
  /** Cuántas veces seguidas el cron reintentó este catálogo por fotos faltantes. */
  missingRetries?: number;
  /** Umbral de envío gratis impreso en la página final (Ajustes). */
  freeShippingThreshold?: number;
  /** Último intento (puede ser fallido); no reemplaza los datos de arriba. */
  lastAttemptAt?: string;
  lastError?: string | null;
  failures?: number;
};

export type CatalogPdfAttempt = Pick<CatalogPdfMeta, "lastAttemptAt" | "lastError" | "failures">;

/** Lee el registro. Si DynamoDB falla lanza el error: "no hay catálogo" y "no pude leer" no son lo mismo. */
async function readItem(): Promise<Record<string, unknown> | null> {
  const res = await ddb().send(new GetCommand({ TableName: table("settings"), Key: { key: KEY } }));
  return res.Item ?? null;
}

export type CatalogPdfState = { meta: CatalogPdfMeta | null; attempt: CatalogPdfAttempt };

/** Catálogo vigente (null si nunca hubo; un registro solo con fallos no cuenta) y último intento, en UNA lectura. */
export async function getCatalogPdfState(): Promise<CatalogPdfState> {
  const item = await readItem();
  const attempt: CatalogPdfAttempt = {
    lastAttemptAt: typeof item?.lastAttemptAt === "string" ? item.lastAttemptAt : undefined,
    lastError: typeof item?.lastError === "string" ? item.lastError : null,
    failures: typeof item?.failures === "number" ? item.failures : 0,
  };
  if (!item || typeof item.s3Key !== "string") return { meta: null, attempt };
  const meta: Record<string, unknown> = { ...item };
  delete meta.key;
  delete meta.updatedAt;
  return { meta: meta as CatalogPdfMeta, attempt };
}

/** Publica un catálogo nuevo (se llama DESPUÉS de subir el PDF a S3). */
export async function saveCatalogPdfMeta(meta: CatalogPdfMeta): Promise<void> {
  await ddb().send(
    new PutCommand({
      TableName: table("settings"),
      Item: { key: KEY, ...meta, lastAttemptAt: meta.finishedAt, lastError: null, failures: 0, updatedAt: nowIso() },
    }),
  );
  await audit.log(meta.generatedBy, "catalog.pdf.generate", "catalog", KEY, {
    products: meta.productCount,
    pages: meta.pageCount,
    bytes: meta.bytes,
    trigger: meta.trigger,
  });
}

/** Anota un intento fallido sin tocar el último catálogo válido. */
export async function recordCatalogPdfFailure(message: string): Promise<void> {
  try {
    await ddb().send(
      new UpdateCommand({
        TableName: table("settings"),
        Key: { key: KEY },
        UpdateExpression: "SET lastAttemptAt = :a, lastError = :e, failures = if_not_exists(failures, :z) + :one",
        ExpressionAttributeValues: { ":a": nowIso(), ":e": message.slice(0, 300), ":z": 0, ":one": 1 },
      }),
    );
  } catch (error) {
    console.error("[catalog-pdf] no se pudo anotar el fallo:", describeError(error));
  }
}
