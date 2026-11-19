import { adjustStock, getProduct, saveProduct } from "@/server/repos/products";
import { NotFoundError } from "@/server/repos/errors";

/**
 * Ajusta stock; si el producto solo existe en la semilla estática (la tabla aún no se pobló),
 * lo guarda primero en la base y reintenta, para que el admin funcione desde el primer día.
 */
export async function adjustStockSafe(slug: string, option: string, delta: number, actor: string, reason?: string) {
  try {
    return await adjustStock(slug, option, delta, actor, reason);
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    const product = await getProduct(slug);
    if (!product) throw error;
    await saveProduct(product, actor);
    return adjustStock(slug, option, delta, actor, reason);
  }
}
