/**
 * Feed de Google Merchant Center (RSS 2.0 + espacio de nombres `g:`). Puro y sin dependencias de servidor:
 * recibe el catálogo ya cargado y devuelve el XML. El route handler (`/feeds/google-merchant.xml`) lo sirve.
 *
 * Regla de coherencia (la suspensión por «Información engañosa» vino de aquí): todo lo que el feed afirma sale de
 * la propia ficha (nombre, «Material», «Diseño», sellos). No se agregan claims que la ficha no muestre.
 */
import { badgeLabels, optionStock, productHref, type Badge, type Category, type Collection, type Product } from "@/lib/catalog";
import {
  absoluteUrl,
  BRAND_NAME,
  baseMaterialLabel,
  googleCategories,
  plainText,
  platingLabel,
  publicGtin13,
  toneColor,
} from "@/lib/seo";
import { commerce, site } from "@/lib/site";
import { normalize } from "@/lib/utils";

export type FeedContext = {
  products: readonly Product[];
  categories: readonly Pick<Category, "slug" | "name">[];
  collections: readonly Pick<Collection, "slug" | "name">[];
  freeShippingThreshold: number;
  /** Tarifa plana del envío estándar (Ajustes); si no hay, se usa el método «estandar» de `commerce`. */
  flatShippingPrice?: number | null;
  /** Peso del embalaje (caja firma) que se suma al peso de la joya en `g:shipping_weight`. */
  packagingGrams: number;
};

/** Formatos que Merchant Center acepta tal cual; lo demás (AVIF) pasa por /feeds/imagen y sale como JPEG. */
const FEED_IMAGE_FORMATS = /\.(jpe?g|png|gif|webp|bmp|tiff?)(\?.*)?$/i;

/** Fotos «puesta» (en la oreja / el cuello): van también como `lifestyle_image_link`. */
const LIFESTYLE_IMAGE = /-puesto(-|\.)/i;

const TITLE_MAX = 150;

export function xmlEscape(value: string) {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const tag = (name: string, value: string | number | undefined | null) =>
  value === undefined || value === null || value === "" ? "" : `<g:${name}>${xmlEscape(String(value))}</g:${name}>`;

const price = (amount: number) => `${amount} ${commerce.currency}`;

/** URL absoluta de la imagen `index` (0 = principal) en un formato aceptado por Merchant Center. */
export function feedImageUrl(product: Pick<Product, "slug" | "images">, index: number) {
  const src = product.images[index]?.src;
  if (!src) return undefined;
  return FEED_IMAGE_FORMATS.test(src) ? absoluteUrl(src) : absoluteUrl(`/feeds/imagen/${product.slug}/${index + 1}.jpg`);
}

/** Etiqueta de rango de precio para `custom_label_2`. */
export function priceRangeLabel(amount: number) {
  if (amount < 15000) return "Hasta $15.000";
  if (amount <= 25000) return "$15.000 a $25.000";
  return "Sobre $25.000";
}

/** Estado comercial para `custom_label_3` (separar ganadores en Performance Max cuando haya «Más vendido»). */
const BADGE_PRIORITY: readonly Badge[] = ["mas-vendido", "edicion-limitada", "nuevo"];
export function badgeLabel(product: Pick<Product, "badges">) {
  const badge = BADGE_PRIORITY.find((item) => product.badges.includes(item));
  return badge ? badgeLabels[badge] : "Catálogo";
}

const detail = (product: Pick<Product, "details">, label: string) =>
  product.details.find((item) => item.label === label)?.value ?? "";

/** Kits que en realidad son solo aros («Kit de 3 pares…»): en Google van como Earrings, no como Jewelry Sets. */
export function isEarringKit(product: Pick<Product, "category" | "details">) {
  return product.category === "sets" && /\bpares\b/.test(normalize(detail(product, "Diseño")));
}

/**
 * Tipo de pieza que declara el «Diseño» de la ficha (topos, argollas…). `word` evita repetirlo si ya está en el
 * nombre («Collar Doble Estrella Polar»). Solo se usan palabras que la ficha dice.
 */
const KINDS: { category: Product["category"]; pattern: RegExp; word: string; label: string }[] = [
  { category: "sets", pattern: /kit de 3 pares de topos/, word: "pares", label: "3 pares de topos" },
  { category: "sets", pattern: /kit de 3 pares/, word: "pares", label: "3 pares de aros" },
  { category: "aros", pattern: /\bargollas?\b/, word: "argolla", label: "argollas" },
  { category: "aros", pattern: /\btopos?\b/, word: "topo", label: "topos" },
  { category: "aros", pattern: /\bboton\b/, word: "boton", label: "aros botón" },
  { category: "aros", pattern: /\bsolitario\b/, word: "solitario", label: "aros solitario" },
  { category: "aros", pattern: /\basimetric/, word: "asimetric", label: "aros asimétricos" },
  { category: "collares", pattern: /collar doble|doble cadena/, word: "doble", label: "collar doble" },
  { category: "collares", pattern: /collar en y\b/, word: "en y", label: "collar en Y" },
];

const STONES: { pattern: RegExp; label: string }[] = [
  { pattern: /circonias?/, label: "circonias" },
  { pattern: /cristal/, label: "cristal" },
  { pattern: /esmalte/, label: "esmalte" },
];

/** «acero quirúrgico hipoalergénico con baño de oro blanco 18k» (la misma frase de la descripción de la ficha). */
function materialPhrase(product: Product) {
  const plating = platingLabel(product);
  const base = product.material === "acero-quirurgico" ? "acero quirúrgico hipoalergénico" : "plata 925";
  return plating ? `${base} con ${plating}` : base;
}

/**
 * Título de Shopping: nombre (+ variante) : tipo + material y baño + piedra, tono - marca.
 * Lo buscable (tipo de pieza, metal, baño) queda en los primeros ~70 caracteres; la marca, poco buscada aún, al final.
 * Si no cabe en 150, se sueltan la marca, luego el tono y luego la piedra.
 */
export function shoppingTitle(product: Product, variant?: { option?: { name: string; value: string } }) {
  const design = normalize(`${detail(product, "Diseño")}`);
  const name = normalize(product.name);
  const kind = KINDS.find((item) => item.category === product.category && item.pattern.test(design) && !name.includes(item.word));
  const stones = STONES.filter((stone) => stone.pattern.test(normalize(`${detail(product, "Material")} ${detail(product, "Diseño")}`)))
    .slice(0, 2)
    .map((stone) => stone.label);

  const head = variant?.option ? `${product.name} ${variant.option.name.toLowerCase()} ${variant.option.value}` : product.name;
  const material = materialPhrase(product);
  const body = kind ? `${kind.label} de ${material}` : material.charAt(0).toUpperCase() + material.slice(1);
  const stone = stones.length ? ` y ${stones.join(" y ")}` : "";
  const tone = `tono ${toneColor(product).toLowerCase()}`;

  const candidates = [
    `${head}: ${body}${stone}, ${tone} - ${BRAND_NAME}`,
    `${head}: ${body}${stone}, ${tone}`,
    `${head}: ${body}${stone}`,
    `${head}: ${body}`,
  ];
  return candidates.find((title) => title.length <= TITLE_MAX) ?? head.slice(0, TITLE_MAX);
}

/** Viñetas `product_highlight` (≤ 150): lo que la ficha muestra en «Detalles» y en sus sellos. */
function highlights(product: Product) {
  const items = [detail(product, "Diseño"), detail(product, "Material"), detail(product, "Tamaño"), detail(product, "Cierre")];
  items.push("Caja de regalo incluida");
  if (product.material === "acero-quirurgico") items.push("Hipoalergénica");
  return items.filter(Boolean).map((text) => (text.length <= 150 ? text : `${text.slice(0, 149).replace(/[\s,;:]+\S*$/, "")}…`));
}

type Variant = { id: string; option?: { name: string; value: string }; stock: number };

/** Una fila por producto, o por valor de opción (letra/largo) con su propio stock, agrupadas con `item_group_id`. */
function variantsOf(product: Product): Variant[] {
  const base = product.sku ?? product.id.toUpperCase();
  if (!product.option || product.option.values.length === 0) return [{ id: base, stock: product.stock }];
  const { name } = product.option;
  return product.option.values.map((value) => ({
    id: `${base}-${value.replace(/[^a-zA-Z0-9]+/g, "").toUpperCase()}`,
    option: { name, value },
    stock: optionStock(product, value),
  }));
}

function itemXml(product: Product, variant: Variant, ctx: FeedContext) {
  const category = ctx.categories.find((item) => item.slug === product.category);
  const collection = ctx.collections.find((item) => item.slug === product.collection);
  const googleCategory = isEarringKit(product) ? googleCategories.aros : googleCategories[product.category];
  const base = product.sku ?? product.id.toUpperCase();
  const gtin = publicGtin13(product.ean);
  const metal = baseMaterialLabel(product);

  const images = product.images.map((image, index) => ({ src: image.src, index }));
  const distinct = images.filter((image, i) => images.findIndex((other) => other.src === image.src) === i);
  const [main, ...rest] = distinct;

  const onSale = product.compareAtPrice !== undefined && product.compareAtPrice > product.price;
  const description = plainText(product.description) || plainText(product.tagline);
  const freeShipping = product.price >= ctx.freeShippingThreshold;
  const standard = commerce.shippingMethods.find((method) => method.id === "estandar");
  const isVariant = variant.option !== undefined;

  const lines = [
    tag("id", variant.id),
    tag("title", shoppingTitle(product, variant)),
    tag("description", description.slice(0, 5000)),
    tag("link", absoluteUrl(productHref(product))),
    tag("image_link", main && feedImageUrl(product, main.index)),
    ...rest.slice(0, 10).map((image) => tag("additional_image_link", feedImageUrl(product, image.index))),
    ...distinct
      .filter((image) => LIFESTYLE_IMAGE.test(image.src))
      .map((image) => tag("lifestyle_image_link", feedImageUrl(product, image.index))),
    tag("availability", variant.stock > 0 ? "in_stock" : "out_of_stock"),
    tag("price", price(onSale ? product.compareAtPrice! : product.price)),
    onSale ? tag("sale_price", price(product.price)) : "",
    // Con campaña, Google exige saber entre qué fechas rige el precio rebajado (inicio/cierre, ISO 8601).
    onSale && product.promo ? tag("sale_price_effective_date", `${product.promo.startsAt}/${product.promo.endsAt}`) : "",
    tag("brand", BRAND_NAME),
    tag("condition", "new"),
    // GTIN solo si es válido y público (no empieza por 2). Con GTIN GS1 real no hace falta identifier_exists.
    gtin ? tag("gtin", gtin) : tag("identifier_exists", "no"),
    tag("mpn", variant.id),
    tag("google_product_category", googleCategory?.id),
    tag("product_type", `Joyas > ${category?.name ?? product.category} > ${metal}`),
    // Solo el metal base: «oro 18k» en `material` haría que Google trate la pieza como joya de oro (es un baño).
    tag("material", metal),
    tag("color", toneColor(product)),
    tag("gender", "female"),
    tag("age_group", "adult"),
    // Solo las variantes reales llevan grupo (Google: no enviar item_group_id a productos sin variantes). La letra va en
    // `size`, el atributo de variante que Merchant Center ya acepta sin avisos para este producto.
    isVariant ? tag("item_group_id", base) : "",
    isVariant ? tag("size", variant.option!.value) : "",
    tag("shipping_weight", `${product.weightGrams + ctx.packagingGrams} g`),
    `<g:shipping>${tag("country", "CL")}${tag("service", standard?.name ?? "Envío estándar")}${tag("price", price(freeShipping ? 0 : (ctx.flatShippingPrice ?? standard?.price ?? 0)))}${tag("min_handling_time", 1)}${tag("max_handling_time", 2)}${tag("min_transit_time", 3)}${tag("max_transit_time", 5)}</g:shipping>`,
    // Por higiene los aros no admiten devolución: usan la política «aros» (NO_RETURNS) de Merchant Center; el resto, la general.
    // OJO: los kits (3 pares de topos) hoy siguen la general porque su ficha dice «Cambios en 30 días». Si se decide que
    // son aros, cambiar a la vez la ficha (product-info), el JSON-LD y esta línea (p. ej. `|| isEarringKit(product)`).
    product.category === "aros" ? tag("return_policy_label", "aros") : "",
    tag("custom_label_0", collection?.name),
    tag("custom_label_1", metal),
    tag("custom_label_2", priceRangeLabel(product.price)),
    tag("custom_label_3", badgeLabel(product)),
    tag("custom_label_4", toneColor(product)),
    ...highlights(product).map((text) => tag("product_highlight", text)),
    ...product.details
      .filter((item) => item.label && item.value)
      .slice(0, 20)
      .map(
        (item) =>
          `<g:product_detail>${tag("section_name", "Detalles")}${tag("attribute_name", item.label)}${tag("attribute_value", item.value.slice(0, 1000))}</g:product_detail>`,
      ),
  ];

  return `<item>\n${lines.filter(Boolean).join("\n")}\n</item>`;
}

/**
 * XML del feed con TODOS los productos recibidos, también los agotados (`out_of_stock`): sacarlos del feed borra su
 * historial en Merchant Center y reinicia el aprendizaje de Performance Max cada vez que se reponen.
 */
export function buildMerchantFeed(ctx: FeedContext) {
  const items = ctx.products.flatMap((product) => variantsOf(product).map((variant) => itemXml(product, variant, ctx)));

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${xmlEscape(site.name)}</title>
<link>${xmlEscape(absoluteUrl("/"))}</link>
<description>${xmlEscape(site.description)}</description>
${items.join("\n")}
</channel>
</rss>
`;
}
