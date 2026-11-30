/**
 * Bolsa con una joya que ya no está en el catálogo: la bolsa no la muestra, y el checkout tampoco debe mandarla
 * (si la mandara, respondería «ya no está disponible» y la clienta no podría comprar nada ni ver qué quitar).
 * Ejecutar: node --import ./src/lib/pricing/__tests__/register.mjs --test src/stores/__tests__/cart-sellable.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Product } from "@/lib/catalog";
import type { CartItem } from "@/stores/cart";
import { resolveLines, sellableItems } from "@/stores/cart-rules";

const product = (slug: string, price: number) => ({ slug, price, stock: 2, stockByOption: { _: 2 } }) as unknown as Product;
const catalog = new Map([
  ["aros-trebol-noche", product("aros-trebol-noche", 11990)],
  ["kit-aleteo", product("kit-aleteo", 34290)],
]);

const items: CartItem[] = [
  { id: "aros-trebol-noche", slug: "aros-trebol-noche", quantity: 1 },
  { id: "collar-que-ya-no-existe", slug: "collar-que-ya-no-existe", quantity: 1 },
  { id: "kit-aleteo", slug: "kit-aleteo", quantity: 2 },
];

test("lo que se cotiza y se paga es exactamente lo que muestra la bolsa", () => {
  const sellable = sellableItems(items, catalog);
  assert.deepEqual(sellable.map((item) => item.slug), ["aros-trebol-noche", "kit-aleteo"]);
  assert.deepEqual(sellable.map((item) => item.id), resolveLines(items, catalog).map((line) => line.id));
  // Cantidades y opciones viajan intactas.
  assert.equal(sellable[1].quantity, 2);
});

test("una bolsa solo con joyas retiradas queda vacía (checkout muestra «tu bolsa está vacía»)", () => {
  assert.deepEqual(sellableItems([{ id: "x", slug: "x", quantity: 1 }], catalog), []);
  assert.deepEqual(sellableItems([], catalog), []);
});
