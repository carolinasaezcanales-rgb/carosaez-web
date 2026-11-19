import { useCatalog } from "@/components/catalog-provider";
import type { Product } from "@/lib/catalog";
import { merchantId, track } from "@/lib/tracking";
import { useCart } from "@/stores/cart";
import { useUI } from "@/stores/ui";

/** Agrega un producto a la bolsa y abre el panel lateral como confirmación. */
export function useAddToCart() {
  const add = useCart((state) => state.add);
  const openCart = useUI((state) => state.openCart);
  const { bySlug } = useCatalog();

  return (product: Pick<Product, "slug">, option?: string, quantity = 1) => {
    add(product.slug, option, quantity);
    openCart();
    const full = bySlug.get(product.slug);
    if (full) track("add_to_cart", [{ slug: full.slug, id: merchantId(full), name: full.name, price: full.price, quantity, option, category: full.category }]);
  };
}
