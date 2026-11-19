/**
 * Pruebas de las reglas puras del catálogo general en PDF.
 * Ejecutar: node --import ./src/server/shipping/__tests__/register.mjs --test src/server/catalog/__tests__/rules.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { StoredProduct } from "@/server/types";
import { MAX_BACKOFF_MS, MIN_GAP_MS, backoffMs, catalogFingerprint, diffCatalog, diffTotal, isEligible, photoCandidates, productHash, shouldAutoRebuild, sortForCatalog, tooManyMissingPhotos } from "../rules";

const product = (over: Partial<StoredProduct> = {}): StoredProduct =>
  ({
    slug: "aros-luna",
    name: "Aros Luna",
    tagline: "Argollas finas",
    description: "x",
    price: 19990,
    category: "aros",
    collection: "luz",
    material: "acero-quirurgico",
    status: "active",
    stockByOption: { _: 3 },
    images: ["media:a.avif", "media:b.avif"],
    releasedAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
    ...over,
  }) as unknown as StoredProduct;

test("solo entran productos activos con stock", () => {
  assert.equal(isEligible(product()), true);
  assert.equal(isEligible(product({ status: "draft" })), false);
  assert.equal(isEligible(product({ status: "archived" })), false);
  assert.equal(isEligible(product({ stockByOption: { _: 0 } })), false);
  assert.equal(isEligible(product({ stockByOption: { oro: 0, plata: 2 } })), true);
});

test("orden: categoría, destacados, más nuevos, nombre", () => {
  const list = [
    product({ slug: "c1", name: "Collar", category: "collares" }),
    product({ slug: "a-old", name: "Beta", releasedAt: "2026-01-01T00:00:00.000Z" }),
    product({ slug: "a-new", name: "Alfa", releasedAt: "2026-09-01T00:00:00.000Z" }),
    product({ slug: "a-feat", name: "Zeta", featured: true, releasedAt: "2026-01-01T00:00:00.000Z" }),
    product({ slug: "s1", category: "sets" }),
  ];
  assert.deepEqual(sortForCatalog(list).map((p) => p.slug), ["a-feat", "a-new", "a-old", "c1", "s1"]);
});

test("la huella solo cambia con lo que el PDF muestra", () => {
  const base = catalogFingerprint([product()]);
  // Stock, descripción, costos y fechas no se ven en el PDF
  assert.equal(catalogFingerprint([product({ stockByOption: { _: 99 }, description: "otra", updatedAt: "2027-01-01T00:00:00.000Z" })]).fingerprint, base.fingerprint);
  // Precio, nombre, foto principal sí
  assert.notEqual(catalogFingerprint([product({ price: 20990 })]).fingerprint, base.fingerprint);
  assert.notEqual(catalogFingerprint([product({ name: "Aros Luna II" })]).fingerprint, base.fingerprint);
  assert.notEqual(catalogFingerprint([product({ images: ["media:z.avif", "media:b.avif"] })]).fingerprint, base.fingerprint);
});

test("la huella no depende del orden de entrada", () => {
  const a = product({ slug: "a" });
  const b = product({ slug: "b" });
  assert.equal(catalogFingerprint([a, b]).fingerprint, catalogFingerprint([b, a]).fingerprint);
});

test("productHash es estable", () => {
  assert.equal(productHash(product()), productHash(product()));
  assert.equal(productHash(product()).length, 12);
});

test("diffCatalog detecta nuevos, cambiados y retirados", () => {
  const before = catalogFingerprint([product({ slug: "a" }), product({ slug: "b" }), product({ slug: "c" })]).entries;
  const now = catalogFingerprint([product({ slug: "a" }), product({ slug: "b", price: 1 }), product({ slug: "d" })]).entries;
  const d = diffCatalog(before, now);
  assert.deepEqual(d, { added: ["d"], changed: ["b"], removed: ["c"] });
  assert.equal(diffTotal(d), 3);
});

test("sin catálogo previo, todo está sin incluir", () => {
  const now = catalogFingerprint([product({ slug: "a" }), product({ slug: "b" })]).entries;
  assert.deepEqual(diffCatalog(undefined, now), { added: ["a", "b"], changed: [], removed: [] });
});

test("catálogo idéntico no tiene diferencias", () => {
  const e = catalogFingerprint([product()]).entries;
  assert.equal(diffTotal(diffCatalog(e, e)), 0);
});

test("espera escalonada tras fallos y con tope", () => {
  assert.equal(backoffMs(0), MIN_GAP_MS);
  assert.equal(backoffMs(1), MIN_GAP_MS * 2);
  assert.equal(backoffMs(2), MIN_GAP_MS * 4);
  assert.equal(backoffMs(30), MAX_BACKOFF_MS);
});

test("cron: no genera si está al día", () => {
  const d = shouldAutoRebuild({ stale: false, hasCatalog: true, lastAttemptMs: null, failures: 0, nowMs: 1e12 });
  assert.equal(d.run, false);
});

test("cron: primer catálogo se genera de inmediato", () => {
  const d = shouldAutoRebuild({ stale: true, hasCatalog: false, lastAttemptMs: null, failures: 0, nowMs: 1e12 });
  assert.equal(d.run, true);
});

test("cron: junta cambios y espera 30 min desde el último intento", () => {
  const now = 1e12;
  assert.equal(shouldAutoRebuild({ stale: true, hasCatalog: true, lastAttemptMs: now - 10 * 60_000, failures: 0, nowMs: now }).run, false);
  assert.equal(shouldAutoRebuild({ stale: true, hasCatalog: true, lastAttemptMs: now - 31 * 60_000, failures: 0, nowMs: now }).run, true);
});

test("cron: tras un fallo espera más y no martilla", () => {
  const now = 1e12;
  assert.equal(shouldAutoRebuild({ stale: true, hasCatalog: true, lastAttemptMs: now - 45 * 60_000, failures: 1, nowMs: now }).run, false);
  assert.equal(shouldAutoRebuild({ stale: true, hasCatalog: true, lastAttemptMs: now - 61 * 60_000, failures: 1, nowMs: now }).run, true);
  assert.equal(shouldAutoRebuild({ stale: true, hasCatalog: false, lastAttemptMs: now - 5 * 60_000, failures: 1, nowMs: now }).run, false);
});

test("la huella cambia con lo que se ordena y con el envío gratis impreso", () => {
  const base = catalogFingerprint([product()], 40000);
  assert.notEqual(catalogFingerprint([product({ featured: true })], 40000).fingerprint, base.fingerprint);
  assert.notEqual(catalogFingerprint([product({ releasedAt: "2026-11-01T00:00:00.000Z" })], 40000).fingerprint, base.fingerprint);
  assert.notEqual(catalogFingerprint([product()], 55000).fingerprint, base.fingerprint);
  assert.equal(catalogFingerprint([product()], 40000).fingerprint, base.fingerprint);
});

test("el SKU no se dibuja: cambiarlo no deja viejo el catálogo", () => {
  const a = catalogFingerprint([product({ sku: "A-1" })], 40000).fingerprint;
  const b = catalogFingerprint([product({ sku: "B-2" })], 40000).fingerprint;
  assert.equal(a, b);
});

test("fotos candidatas: sin repetidas, máximo dos, mismo criterio que el dibujo", () => {
  assert.deepEqual(photoCandidates({ images: ["a", "a", "b", "c"] }), ["a", "b"]);
  assert.deepEqual(photoCandidates({ images: [] }), []);
  // images = [A, A, B]: la huella sigue la foto de respaldo real (B), no images[1] (A)
  const h1 = productHash(product({ images: ["a", "a", "b"] }));
  const h2 = productHash(product({ images: ["a", "a", "z"] }));
  assert.notEqual(h1, h2);
});

test("orden determinista aun con empates totales", () => {
  const a = product({ slug: "zz", name: "Igual" });
  const b = product({ slug: "aa", name: "Igual" });
  assert.deepEqual(sortForCatalog([a, b]).map((p) => p.slug), ["aa", "zz"]);
  assert.deepEqual(sortForCatalog([b, a]).map((p) => p.slug), ["aa", "zz"]);
});

test("demasiadas fotos faltantes: no se publica", () => {
  assert.equal(tooManyMissingPhotos(0, 30), false);
  assert.equal(tooManyMissingPhotos(2, 5), false); // hasta 2 siempre se tolera
  assert.equal(tooManyMissingPhotos(6, 30), false); // 20 %
  assert.equal(tooManyMissingPhotos(7, 30), true);
  assert.equal(tooManyMissingPhotos(3, 5), true);
});
