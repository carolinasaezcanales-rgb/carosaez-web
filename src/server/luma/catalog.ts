/**
 * Catálogo compacto que ve Luma. Sale de `getProducts()` (mismo origen que la tienda: solo activos en
 * producción; en local con PREVIEW_DRAFTS=1 también los borradores). Se descartan archivados y agotados.
 */
import { getMaterial, toneLabels, type Product } from "@/lib/catalog";
import { getProducts } from "@/lib/data";

export type LumaItem = {
  slug: string;
  nombre: string;
  categoria: string;
  material: string;
  tono: string;
  precio: number;
  tagline: string;
  descripcion: string;
  tamano?: string;
};

export type LumaCatalog = { items: LumaItem[]; bySlug: Map<string, LumaItem>; products: Map<string, Product> };

const SIZE_LABEL = /tama|medida|largo|dimens|diámetro|diametro|cadena/i;

function shorten(text: string, max: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

export function toLumaItem(product: Product): LumaItem {
  const size = product.details.filter((d) => SIZE_LABEL.test(d.label)).map((d) => `${d.label}: ${d.value}`);
  return {
    slug: product.slug,
    nombre: product.name,
    categoria: product.category,
    material: getMaterial(product.material)?.name ?? product.material,
    tono: toneLabels[product.tone] ?? product.tone,
    precio: product.price,
    tagline: shorten(product.tagline, 100),
    descripcion: shorten(product.description, 170),
    ...(size.length ? { tamano: shorten(size.join("; "), 100) } : {}),
  };
}

export async function getLumaCatalog(): Promise<LumaCatalog> {
  const all = await getProducts();
  const usable = all.filter((p) => p.status !== "archived" && p.stock > 0);
  const items = usable.map(toLumaItem);
  return {
    items,
    bySlug: new Map(items.map((i) => [i.slug, i])),
    products: new Map(usable.map((p) => [p.slug, p])),
  };
}
