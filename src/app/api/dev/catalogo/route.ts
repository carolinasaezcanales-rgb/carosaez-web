import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getPricingCatalog } from "@/lib/data";
import { serverEnv } from "@/server/env";
import { listProductsWithSource } from "@/server/repos/products";

/** Diagnóstico del catálogo (solo APP_ENV=local): origen de los datos, conteos y precios vigentes. */
export async function GET(request: Request) {
  if (serverEnv.isProduction) return new NextResponse("Not found", { status: 404 });
  if (new URL(request.url).searchParams.has("revalidate")) {
    for (const tag of ["products", "settings", "catalog"]) revalidateTag(tag, { expire: 0 });
  }
  const [{ items, source }, pricing] = await Promise.all([listProductsWithSource({ status: "all" }), getPricingCatalog()]);
  return NextResponse.json({
    source,
    stored: items.length,
    active: pricing.products.length,
    draft: items.filter((p) => p.status === "draft").map((p) => p.slug),
    prices: Object.fromEntries(pricing.products.map((p) => [p.slug, { price: p.price, stock: p.stock }])),
    settings: { freeShippingThreshold: pricing.settings.freeShippingThreshold, lowStockThreshold: pricing.settings.lowStockThreshold },
  });
}
