import { getCategories, getCollections, getProducts, getStoreSettings } from "@/lib/data";
import { buildMerchantFeed } from "@/lib/merchant-feed";
import { connection } from "next/server";

/**
 * Feed de productos para Google Merchant Center (RSS 2.0, `xmlns:g`): todos los productos activos (los agotados como `out_of_stock`).
 * (En local con PREVIEW_DRAFTS=1 `getProducts()` incluye borradores; en producción solo `active`.)
 * Se genera por solicitud y se cachea en CloudFront/navegador por 1 hora.
 */
export async function GET() {
  await connection();
  const [products, categories, collections, settings] = await Promise.all([
    getProducts(),
    getCategories(),
    getCollections(),
    getStoreSettings(),
  ]);

  const xml = buildMerchantFeed({
    products,
    categories,
    collections,
    freeShippingThreshold: settings.freeShippingThreshold,
    flatShippingPrice: settings.flatShippingPrice ?? null,
    packagingGrams: settings.packaging.weightGrams,
  });

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
