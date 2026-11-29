import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useCatalog } from "@/components/catalog-provider";
import { optionStock, type Product } from "@/lib/catalog";
import { GIFT_MESSAGE_MAX } from "@/components/cart/gift";
import { commerce } from "@/lib/site";

export type CartItem = {
  /** Identificador de la línea: `slug` o `slug::opción`. */
  id: string;
  slug: string;
  option?: string;
  quantity: number;
};

export type CartLine = CartItem & {
  product: Product;
  lineTotal: number;
};

type CartState = {
  items: CartItem[];
  giftMessage: string;
  add: (slug: string, option?: string, quantity?: number) => void;
  remove: (id: string) => void;
  setQuantity: (id: string, quantity: number) => void;
  setGiftMessage: (message: string) => void;
  clear: () => void;
};

export const MAX_QUANTITY = 10;

export const lineId = (slug: string, option?: string) => (option ? `${slug}::${option}` : slug);

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      giftMessage: "",
      add: (slug, option, quantity = 1) =>
        set((state) => {
          const id = lineId(slug, option);
          const existing = state.items.find((item) => item.id === id);
          if (existing) {
            return {
              items: state.items.map((item) =>
                item.id === id
                  ? { ...item, quantity: Math.min(MAX_QUANTITY, item.quantity + quantity) }
                  : item,
              ),
            };
          }
          return { items: [...state.items, { id, slug, option, quantity }] };
        }),
      remove: (id) => set((state) => ({ items: state.items.filter((item) => item.id !== id) })),
      setQuantity: (id, quantity) =>
        set((state) => ({
          items:
            quantity <= 0
              ? state.items.filter((item) => item.id !== id)
              : state.items.map((item) =>
                  item.id === id ? { ...item, quantity: Math.min(MAX_QUANTITY, quantity) } : item,
                ),
        })),
      setGiftMessage: (giftMessage) => set({ giftMessage: giftMessage.slice(0, GIFT_MESSAGE_MAX) }),
      clear: () => set({ items: [], giftMessage: "" }),
    }),
    {
      name: "cs-cart",
      version: 1,
      storage: createJSONStorage(() => window.localStorage),
      skipHydration: true,
    },
  ),
);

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

/** Unidades que se pueden pedir de una línea (tope por stock real de su opción y por pedido). */
export function lineLimit(line: Pick<CartLine, "product" | "option">) {
  return Math.max(0, Math.min(MAX_QUANTITY, optionStock(line.product, line.option)));
}

/** Lo que la clienta ahorra en una línea por la campaña vigente (0 si la joya no está rebajada). */
export function lineSavings(line: Pick<CartLine, "product" | "quantity">) {
  const { promo, compareAtPrice, price } = line.product;
  return promo && compareAtPrice && compareAtPrice > price ? (compareAtPrice - price) * line.quantity : 0;
}

export function summarize(lines: CartLine[], freeShippingThreshold: number = commerce.freeShippingThreshold) {
  const count = lines.reduce((total, line) => total + line.quantity, 0);
  const subtotal = lines.reduce((total, line) => total + line.lineTotal, 0);
  const remaining = Math.max(0, freeShippingThreshold - subtotal);
  // Ahorro de la campaña vigente (precio de lista − precio rebajado), ya incluido en el subtotal.
  const savings = lines.reduce((total, line) => total + lineSavings(line), 0);
  return {
    count,
    subtotal,
    savings,
    /** Nombre de la campaña que produjo el ahorro («Black Friday»), si la hay. */
    savingsLabel: lines.find((line) => line.product.promo && lineSavings(line) > 0)?.product.promo?.name,
    freeShippingRemaining: remaining,
    freeShippingProgress: Math.min(1, subtotal / freeShippingThreshold),
    qualifiesForFreeShipping: subtotal > 0 && remaining === 0,
  };
}

/** Líneas del carrito con datos de producto. */
export function useCartLines() {
  const items = useCart((state) => state.items);
  const { bySlug } = useCatalog();
  return resolveLines(items, bySlug);
}

/** Totales derivados del carrito. */
export function useCartSummary() {
  const { freeShippingThreshold } = useCatalog();
  return summarize(useCartLines(), freeShippingThreshold);
}
