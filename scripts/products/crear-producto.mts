/**
 * Herramienta común para crear un producto nuevo: tomas con IA (Gemini) guiadas por la dirección de arte de la marca
 * y publicación como BORRADOR en DynamoDB (visible solo en el admin y en localhost con PREVIEW_DRAFTS=1).
 *
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/products/crear-producto.mts <carpeta> <fase> [opciones]
 *
 * <carpeta>  = ~/Desktop/CaroSaez-Entrega/nuevos-productos/<slug>/ con spec.json (ver abajo).
 * Fases:
 *   --dry                    imprime los prompts sin llamar a Gemini
 *   --generate               genera las tomas de spec.shots (o --shots a,b) → originales/<toma>-<tag>.png + index.html para revisar
 *        [--tag v1] [--size 2K] [--n 1]
 *   --publish                lee gallery.json (orden final), comprime a AVIF, sube a S3 y guarda el producto como draft
 *
 * spec.json: { slug, name, tagline, description, category, collection, material, tone, supplierCode, costPrice, weightGrams,
 *              stock | option:{name,values}+stockByOption, details:[{label,value}], badges, refs:[rutas .jpg], shots:[ids] }
 * gallery.json: [{ "file": "originales/principal-travertino-v1.png", "alt": "texto alternativo" }, ...]
 * Tomas disponibles: principal-travertino, macro-detalle, puesto, bandeja-ceramica, regalo, banner-amplio, detalle-cierre.
 * SKU, EAN-13 e id (cs-NNN) se asignan al publicar, con un candado para que agentes en paralelo no repitan números.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { assignCodes } from "@/lib/identifiers";
import { suggestPrice } from "@/lib/pricing";
import { s3 } from "@/server/aws";
import { serverEnv } from "@/server/env";
import { generateImage, type ReferenceImage } from "@/server/imagegen/gemini";
import { buildGeneration } from "@/server/imagegen/brief-from-product";
import { getProduct, listProducts, saveProduct } from "@/server/repos/products";
import { getSettings } from "@/server/repos/settings";
import type { StoredProduct } from "@/server/types";

const [dirArg, ...rest] = process.argv.slice(2);
if (!dirArg) throw new Error("uso: crear-producto.mts <carpeta> --generate|--publish|--dry [opciones]");
const dir = resolve(dirArg.replace(/^~/, process.env.HOME ?? ""));
const flag = (n: string) => rest.includes(`--${n}`);
const opt = (n: string, d = "") => { const i = rest.indexOf(`--${n}`); return i >= 0 ? (rest[i + 1] ?? d) : d; };

type Spec = {
  slug: string; name: string; tagline: string; description: string;
  category: string; collection: string; material: string; tone: "dorado" | "plateado";
  supplierCode?: string; costPrice: number; weightGrams: number;
  stock?: number; option?: { name: string; values: string[] }; stockByOption?: Record<string, number>;
  details: { label: string; value: string }[]; badges?: string[];
  refs: string[]; shots?: string[];
  /** Indicación extra de dirección de arte para las tomas (no cambia el diseño de la pieza), máx. 400 caracteres. */
  direction?: string;
};
const spec = JSON.parse(readFileSync(join(dir, "spec.json"), "utf8")) as Spec;
const now = new Date().toISOString();

/** Producto "de trabajo" con los datos del spec (para armar los prompts con el mismo código del admin). */
const draftProduct = (): StoredProduct => ({
  slug: spec.slug, id: "tmp", name: spec.name, tagline: spec.tagline, description: spec.description, price: 0,
  category: spec.category, collection: spec.collection, material: spec.material, tone: spec.tone, images: [],
  ...(spec.option ? { option: spec.option } : {}),
  stockByOption: spec.option ? (spec.stockByOption ?? Object.fromEntries(spec.option.values.map((v) => [v, 5]))) : { _: spec.stock ?? 5 },
  weightGrams: spec.weightGrams, details: spec.details, badges: spec.badges ?? ["nuevo"], rating: 0, reviewCount: 0,
  status: "draft", releasedAt: now, updatedAt: now,
});

async function loadRefs(): Promise<ReferenceImage[]> {
  if (!spec.refs?.length) throw new Error("spec.refs vacío: indica 1–5 fotos reales (.jpg) del producto");
  return Promise.all(spec.refs.slice(0, 5).map(async (f) => ({
    mimeType: "image/jpeg" as const,
    data: await sharp(readFileSync(f)).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer(),
  })));
}

/* ——— generar ——— */
async function generate() {
  const shotIds = (opt("shots") ? opt("shots").split(",") : (spec.shots ?? ["principal-travertino", "macro-detalle", "puesto", "bandeja-ceramica", "regalo"])).map((s) => s.trim()).filter(Boolean);
  const tag = opt("tag", "v1");
  const size = opt("size", "2K") as "1K" | "2K" | "4K";
  const n = Math.max(1, Number(opt("n", "1")));
  const refs = flag("dry") ? [] : await loadRefs();
  const p = draftProduct();
  mkdirSync(join(dir, "originales"), { recursive: true });
  for (const shotId of shotIds) {
    const built = buildGeneration(p, { shotId, referenceCount: Math.min(spec.refs.length, 5), customPrompt: spec.direction });
    if (!built) { console.error(`toma no válida para este producto: ${shotId}`); continue; }
    if (flag("dry")) { console.log(`\n=== ${shotId} (${built.shot.aspectRatio}) ===\n${built.prompt}\n`); continue; }
    for (let k = 1; k <= n; k++) {
      const name = `${shotId}-${n > 1 ? `${tag}${k}` : tag}`;
      try {
        console.log(`generando ${name} …`);
        const img = await generateImage({ prompt: built.prompt, aspectRatio: built.shot.aspectRatio, imageSize: size, references: refs });
        writeFileSync(join(dir, "originales", `${name}.png`), img.data);
        await sharp(img.data).resize({ width: 1000, withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(join(dir, "originales", `${name}.jpg`));
        console.log(`  ok ${name} (${img.model}) alt: ${built.alt}`);
      } catch (e) {
        console.error(`  FALLÓ ${name}: ${e instanceof Error ? e.message : e}`);
      }
    }
  }
}

/* ——— publicar (borrador) ——— */
async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const lock = join(tmpdir(), "cs-publish.lock");
  for (let i = 0; ; i++) {
    try { mkdirSync(lock); break; } catch {
      if (i > 120) { rmSync(lock, { recursive: true, force: true }); } // candado huérfano (>60 s)
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  try { return await fn(); } finally { rmSync(lock, { recursive: true, force: true }); }
}

async function publish() {
  const gallery = JSON.parse(readFileSync(join(dir, "gallery.json"), "utf8")) as { file: string; alt: string }[];
  if (!gallery.length) throw new Error("gallery.json vacío");
  const keys: string[] = [];
  const imageAlts: Record<string, string> = {};
  for (const [i, g] of gallery.entries()) {
    const src = readFileSync(join(dir, g.file));
    const avif = await sharp(src).resize({ width: i === 0 ? 1600 : 1200, withoutEnlargement: true }).avif({ quality: 52, effort: 6, chromaSubsampling: "4:4:4" }).toBuffer();
    const base = g.file.replace(/^.*\//, "").replace(/\.(png|jpg)$/, "").replace(/[^a-z0-9-]/gi, "-").toLowerCase();
    const key = `products/2026/${spec.slug}-${String(i + 1).padStart(2, "0")}-${base}-${createHash("sha1").update(avif).digest("hex").slice(0, 8)}.avif`;
    await s3().send(new PutObjectCommand({ Bucket: serverEnv.media.bucket, Key: key, Body: avif, ContentType: "image/avif", CacheControl: "public, max-age=31536000, immutable" }));
    console.log(`subida ${key}: ${(avif.length / 1024).toFixed(0)} KB`);
    keys.push(`media:${key}`);
    if (g.alt) imageAlts[`media:${key}`] = g.alt;
  }

  await withLock(async () => {
    const [all, settings] = await Promise.all([listProducts({ status: "all" }), getSettings()]);
    const existing = await getProduct(spec.slug);
    const source = basename(dir);
    if (existing && existing.source !== source) {
      throw new Error(`El slug «${spec.slug}» ya pertenece a otro producto (${existing.name}, lote ${existing.source ?? "anterior"}). Elige un nombre/slug distinto: no se sobrescribe.`);
    }
    const sameName = all.find((p) => p.slug !== spec.slug && p.name.trim().toLowerCase() === spec.name.trim().toLowerCase());
    if (sameName) throw new Error(`Ya existe un producto llamado «${spec.name}» (${sameName.slug}). Usa otro nombre.`);
    const others = all.filter((p) => p.slug !== spec.slug);
    const codes = assignCodes(
      { slug: spec.slug, category: spec.category, sku: existing?.sku, ean: existing?.ean, option: spec.option, variantCodes: existing?.variantCodes },
      others, settings.gs1Prefix,
    );
    const maxId = all.reduce((m, p) => Math.max(m, Number(/^cs-(\d+)$/.exec(p.id)?.[1] ?? 0)), 0);
    const base = draftProduct();
    const suggested = suggestPrice({ ...base, costPrice: spec.costPrice }, settings.pricing!, []).suggested;
    const product: StoredProduct = {
      ...base,
      id: existing?.id ?? `cs-${String(maxId + 1).padStart(3, "0")}`,
      sku: codes.sku,
      ...(codes.ean ? { ean: codes.ean } : {}),
      ...(codes.variantCodes ? { variantCodes: codes.variantCodes } : {}),
      ...(spec.supplierCode ? { supplierCode: spec.supplierCode } : {}),
      source,
      costPrice: spec.costPrice,
      price: existing?.price || suggested,
      images: keys,
      imageAlts,
      releasedAt: existing?.releasedAt ?? now,
      status: existing?.status ?? "draft",
      featured: false,
    };
    await saveProduct(product, "agente-producto");
    console.log(`producto guardado: ${product.slug} · ${product.id} · ${product.sku} · EAN ${product.ean ?? "(por variante)"} · costo ${product.costPrice} · precio inicial ${product.price} · estado ${product.status}`);
  });
}

if (flag("generate") || flag("dry")) await generate();
if (flag("publish")) await publish();
if (!flag("generate") && !flag("dry") && !flag("publish")) console.log("indica una fase: --dry | --generate | --publish");
