/** Estado del editor de productos y conversiones desde/hacia `StoredProduct`. Isomórfico. */
import type { StoredProduct } from "@/server/types";
import type { ProductInput } from "./product-schema";

export type GalleryItem = { key: string; url: string; alt: string };

/** Estado del formulario: los números viven como texto para poder escribir libremente. */
export type ProductFormState = {
  name: string;
  slug: string;
  /** Códigos propios ("" = se asignan al guardar). */
  sku: string;
  ean: string;
  /** Solo lectura: SKU/EAN por valor de opción ya asignados. */
  variantCodes: Record<string, { sku: string; ean: string }>;
  /** Código del fabricante (privado, solo admin). */
  supplierCode: string;
  tagline: string;
  description: string;
  price: string;
  compareAtPrice: string;
  /** Costo unitario CLP sin IVA ("" = sin costo). */
  costPrice: string;
  category: string;
  collection: string;
  material: string;
  tone: "dorado" | "plateado";
  badges: string[];
  hasOption: boolean;
  optionName: string;
  optionValues: string[];
  /** Stock por valor de opción ("_" cuando no hay opción). */
  stock: Record<string, string>;
  weightGrams: string;
  hasDimensions: boolean;
  dims: { l: string; w: string; h: string };
  details: { label: string; value: string }[];
  featured: boolean;
  status: "active" | "draft" | "archived";
  releasedAt: string;
  rating: string;
  reviewCount: string;
  images: GalleryItem[];
};

export const emptyForm = (defaults: { releasedAt: string; category: string; collection: string; material: string }): ProductFormState => ({
  name: "",
  slug: "",
  sku: "",
  ean: "",
  variantCodes: {},
  supplierCode: "",
  tagline: "",
  description: "",
  price: "",
  compareAtPrice: "",
  costPrice: "",
  category: defaults.category,
  collection: defaults.collection,
  material: defaults.material,
  tone: "dorado",
  badges: [],
  hasOption: false,
  optionName: "Talla",
  optionValues: [],
  stock: { _: "0" },
  weightGrams: "30",
  hasDimensions: false,
  dims: { l: "", w: "", h: "" },
  details: [{ label: "", value: "" }],
  featured: false,
  status: "draft",
  releasedAt: defaults.releasedAt,
  rating: "5",
  reviewCount: "0",
  images: [],
});

export function formFromProduct(p: StoredProduct, urlOf: (key: string) => string): ProductFormState {
  const stock: Record<string, string> = {};
  if (p.option) for (const v of p.option.values) stock[v] = String(p.stockByOption[v] ?? 0);
  else stock._ = String(p.stockByOption._ ?? Object.values(p.stockByOption).reduce((a, b) => a + b, 0) ?? 0);
  return {
    name: p.name,
    slug: p.slug,
    sku: p.sku ?? "",
    ean: p.ean ?? "",
    variantCodes: p.variantCodes ?? {},
    supplierCode: p.supplierCode ?? "",
    tagline: p.tagline,
    description: p.description,
    price: String(p.price),
    compareAtPrice: p.compareAtPrice ? String(p.compareAtPrice) : "",
    costPrice: p.costPrice ? String(p.costPrice) : "",
    category: p.category,
    collection: p.collection,
    material: p.material,
    tone: p.tone,
    badges: p.badges,
    hasOption: Boolean(p.option),
    optionName: p.option?.name ?? "Talla",
    optionValues: p.option?.values ?? [],
    stock,
    weightGrams: String(p.weightGrams ?? 0),
    hasDimensions: Boolean(p.dimensionsCm),
    dims: {
      l: String(p.dimensionsCm?.l ?? ""),
      w: String(p.dimensionsCm?.w ?? ""),
      h: String(p.dimensionsCm?.h ?? ""),
    },
    details: p.details.length ? p.details.map((d) => ({ ...d })) : [{ label: "", value: "" }],
    featured: Boolean(p.featured),
    status: p.status,
    releasedAt: p.releasedAt.slice(0, 10),
    rating: String(p.rating),
    reviewCount: String(p.reviewCount),
    images: p.images.map((key) => ({ key, url: urlOf(key), alt: p.imageAlts?.[key] ?? "" })),
  };
}

const num = (v: string) => (v.trim() === "" ? Number.NaN : Number(v.replace(",", ".")));

/** Convierte el estado del formulario al payload que valida el schema. */
export function inputFromForm(f: ProductFormState): ProductInput {
  const option = f.hasOption
    ? { name: f.optionName, values: f.optionValues.map((v) => v.trim()) }
    : null;
  const stock: Record<string, number> = {};
  if (option) for (const v of option.values) stock[v] = num(f.stock[v] ?? "0");
  else stock._ = num(f.stock._ ?? "0");
  return {
    name: f.name,
    slug: f.slug,
    sku: f.sku,
    ean: f.ean,
    supplierCode: f.supplierCode,
    tagline: f.tagline,
    description: f.description,
    price: num(f.price),
    compareAtPrice: f.compareAtPrice.trim() === "" ? null : num(f.compareAtPrice),
    costPrice: f.costPrice.trim() === "" ? null : num(f.costPrice),
    category: f.category,
    collection: f.collection,
    material: f.material,
    tone: f.tone,
    badges: f.badges as ProductInput["badges"],
    option,
    stock,
    weightGrams: num(f.weightGrams),
    dimensions: f.hasDimensions ? { l: num(f.dims.l), w: num(f.dims.w), h: num(f.dims.h) } : null,
    details: f.details.filter((d) => d.label.trim() || d.value.trim()),
    featured: f.featured,
    status: f.status,
    releasedAt: f.releasedAt,
    rating: num(f.rating),
    reviewCount: num(f.reviewCount),
    images: f.images.map((i) => ({ key: i.key, alt: i.alt })),
  };
}

export const totalStock = (p: Pick<StoredProduct, "stockByOption">) =>
  Object.values(p.stockByOption).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
