/** Subtotal y peso de un carrito resueltos en el servidor (el cliente solo manda slug, opción y cantidad). */
import { chargePrice } from "@/server/campaign";
import { getProduct } from "@/server/repos/products";
import { DEFAULT_UNIT_GRAMS } from "./weight";

export type CartItemInput = { slug: string; option?: string; quantity: number };

export async function resolveCartMetrics(items: readonly CartItemInput[]): Promise<{
  subtotal: number;
  weightGrams: number;
  units: number;
  unknown: string[];
}> {
  const merged = new Map<string, number>();
  for (const item of items) merged.set(item.slug, (merged.get(item.slug) ?? 0) + item.quantity);
  let subtotal = 0;
  let weightGrams = 0;
  let units = 0;
  const unknown: string[] = [];
  await Promise.all(
    [...merged].map(async ([slug, quantity]) => {
      const product = await getProduct(slug).catch(() => null);
      if (!product || product.status !== "active") {
        unknown.push(slug);
        return;
      }
      // Mismo precio que cobrará el pedido (con campaña vigente, el rebajado): la tarifa firmada depende del subtotal.
      subtotal += chargePrice(product).unitPrice * quantity;
      weightGrams += (product.weightGrams > 0 ? product.weightGrams : DEFAULT_UNIT_GRAMS) * quantity;
      units += quantity;
    }),
  );
  return { subtotal, weightGrams, units, unknown };
}
