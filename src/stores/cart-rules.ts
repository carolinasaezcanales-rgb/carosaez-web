/**
 * Reglas puras de la bolsa (sin React ni zustand, para poder probarlas con node:test). `cart.ts` las reexporta.
 */
import type { Product } from "@/lib/catalog";
import type { CartItem, CartLine } from "./cart";

/**
 * Resuelve las líneas del carrito contra el catálogo (precios siempre vigentes).
 * Los productos que ya no se venden (ocultos, archivados o inexistentes) se omiten.
 */
export function resolveLines(items: CartItem[], lookup: ReadonlyMap<string, Product>): CartLine[] {
  return items.flatMap((item) => {
    const product = lookup.get(item.slug);
    return product ? [{ ...item, product, lineTotal: product.price * item.quantity }] : [];
  });
}

/**
 * Ítems de la bolsa que siguen a la venta: exactamente los que muestra la bolsa (`resolveLines`). Una joya retirada del
 * catálogo queda guardada en el navegador, pero no se cotiza ni se paga: si viajara, el checkout respondería «ya no está
 * disponible» sin que la clienta la vea en su bolsa para quitarla (y no podría comprar nada).
 */
export function sellableItems(items: CartItem[], lookup: ReadonlyMap<string, Product>): CartItem[] {
  return items.filter((item) => lookup.has(item.slug));
}
