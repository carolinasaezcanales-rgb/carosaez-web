/**
 * Utilidades de SEO (isomórficas y puras): URLs absolutas, titulares y descripciones únicos para
 * fichas / colecciones / categorías, validación de GTIN y mapeo a la taxonomía de Google Merchant.
 * Sin `new Date()` ni aleatoriedad: seguro para Server Components con Cache Components.
 */
import { getMaterial, toneLabels, type Category, type CategorySlug, type Collection, type Product } from "@/lib/catalog";
import { isValidEan13 } from "@/lib/identifiers";
import { commerce, site } from "@/lib/site";

export const absoluteUrl = (path: string) => new URL(path, site.url).toString();

/** Nombre de marca para datos estructurados y feeds ("Caro Sáez", no la razón comercial de la tienda). */
export const BRAND_NAME = site.shortName;

/** Sufijo de los títulos de producto/colección/categoría (se usan con `title.absolute`). */
const TITLE_SUFFIX = ` | ${site.shortName}`;

/** Máximos recomendados para resultados de búsqueda. */
export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 155;

/**
 * Canónica + hreflang. El sitio es de un solo idioma/país (es-CL): se declara el auto‑hreflang y x-default.
 * Un `alternates` hijo reemplaza al del layout, por eso cada página lo incluye completo.
 */
export function pageAlternates(path: string) {
  return { canonical: path, languages: { "es-CL": path, "x-default": path } };
}

/** Recorta en el último espacio antes del límite, sin dejar puntuación colgando. */
export function clip(text: string, limit: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit - 1);
  const at = cut.lastIndexOf(" ");
  return `${(at > limit * 0.6 ? cut.slice(0, at) : cut).replace(/[,;:.\s]+$/, "")}…`;
}

/** Texto plano: sin etiquetas HTML ni enlaces markdown `[texto](/ruta)`. */
export function plainText(input: string) {
  return input
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ——— Identificadores y reseñas ———

/**
 * GTIN-13 publicable: dígito verificador correcto y que NO empiece por 2 (rango 200–299 de GS1 = uso interno
 * de la tienda, inválido en Google / marketplaces). Devuelve `undefined` si no sirve.
 */
export function publicGtin13(ean?: string) {
  if (!ean || ean.startsWith("2") || !isValidEan13(ean)) return undefined;
  return ean;
}

/**
 * Las valoraciones del catálogo son contenido de ejemplo mientras no exista un sistema de reseñas real.
 * `aggregateRating` (JSON-LD) se emite SOLO si esta bandera es `true` Y el producto tiene `reviewCount >= 1`.
 * Activar únicamente cuando las reseñas provengan de compradores reales: Google penaliza reseñas inventadas.
 */
export const STRUCTURED_REVIEWS_ARE_REAL = false;

export function publishableRating(product: Pick<Product, "rating" | "reviewCount">) {
  if (!STRUCTURED_REVIEWS_ARE_REAL) return undefined;
  if (!(product.reviewCount >= 1) || !(product.rating > 0)) return undefined;
  return { ratingValue: product.rating, reviewCount: product.reviewCount };
}

/**
 * Teléfono/WhatsApp de `site.ts` confirmados por la dueña el 4 de noviembre de 2026 (+56 9 4412 9635):
 * se publican en JSON-LD como `telephone`. La dirección postal detallada sigue sin publicarse.
 */
export const CONTACT_PHONE_CONFIRMED = true;

/** Vigencia de precios en datos estructurados: fecha fija (fin del año siguiente), sin `Date.now()`. */
export const PRICE_VALID_UNTIL = `${site.year + 1}-12-31`;

/** "1 a 2 días hábiles" → { min: 1, max: 2 } (si hay un solo número, min = max). */
export function parseDayRange(text: string, fallback: { min: number; max: number }) {
  const numbers = text.match(/\d+/g)?.map(Number) ?? [];
  if (numbers.length === 0) return fallback;
  return { min: numbers[0], max: numbers[1] ?? numbers[0] };
}

// ——— Titulares y descripciones ———

/**
 * Baño de la pieza tal como lo dice su ficha: en todo el catálogo el tono «plateado» con baño es ORO BLANCO 18k
 * («Material» de las 15 piezas plateadas). La plata 925 sin baño no lleva frase. Nunca decir «oro 18k» a secas:
 * es un baño, no oro macizo.
 */
export function platingLabel(product: Pick<Product, "material" | "tone">) {
  if (product.material === "plata-925") return undefined;
  return product.tone === "plateado" ? "baño de oro blanco 18k" : "baño de oro 18k";
}

/** Metal base, sin el baño (atributo `material`, `product_type` y etiquetas del feed). */
export function baseMaterialLabel(product: Pick<Product, "material">) {
  return product.material === "acero-quirurgico" ? "Acero quirúrgico" : "Plata 925";
}

/** Variantes del material de la más a la menos específica (se elige la primera que entre en el título). */
function materialPhrases(product: Pick<Product, "material" | "tone">): string[] {
  const plating = platingLabel(product);
  switch (product.material) {
    case "plata-925":
      return ["Plata 925"];
    case "plata-925-bano-oro":
      return [`Plata 925 con ${plating}`, `Plata 925 con ${plating!.replace(/ 18k$/, "")}`, "Plata 925"];
    case "acero-quirurgico":
      return [`Acero con ${plating}`, `Acero con ${plating!.replace(/ 18k$/, "")}`, "Acero quirúrgico"];
    default:
      return [getMaterial(product.material)?.name ?? "Joyas"];
  }
}

/** Frase corta del material, para descripciones y atributos. */
export function materialLabel(product: Pick<Product, "material" | "tone">) {
  return materialPhrases(product)[0];
}

/** Título único de la ficha: "Aros Corazón de Mar · Acero con baño de oro 18k | Caro Sáez" (≤ 60). */
export function productTitle(product: Pick<Product, "name" | "material" | "tone">) {
  for (const phrase of materialPhrases(product)) {
    const title = `${product.name} · ${phrase}${TITLE_SUFFIX}`;
    if (title.length <= TITLE_MAX) return title;
  }
  const plain = `${product.name}${TITLE_SUFFIX}`;
  return plain.length <= TITLE_MAX ? plain : clip(product.name, TITLE_MAX);
}

/** Descripción única de la ficha (≤ 155): nombre + gancho de la pieza + material + beneficio de compra. */
export function productDescription(product: Pick<Product, "name" | "tagline" | "material" | "tone" | "price">) {
  const tagline = product.tagline.replace(/[.\s]+$/, "");
  const tail = `${materialLabel(product)}. Envío a todo Chile y caja de regalo.`;
  const head = `${product.name}: ${tagline}.`;
  const room = DESCRIPTION_MAX - tail.length - 1;
  return `${head.length <= room ? head : `${clip(head.replace(/\.$/, ""), room - 1)}.`} ${tail}`.replace(/…\./, "…");
}

/** Texto propio de una categoría bajo su grilla: un H2 por bloque y, si hay, un enlace al final del párrafo. */
export type CategoryIntro = { heading: string; text: string; link?: { href: string; label: string } };

const freeShipping = `$${commerce.freeShippingThreshold.toLocaleString("es-CL")}`;

const categoryCopy: Record<CategorySlug, { title: string; description: string; h1: string; intro?: CategoryIntro[] }> = {
  aros: {
    title: "Aros de acero quirúrgico y plata 925",
    h1: "Aros de acero quirúrgico y plata 925",
    description:
      "Aros de acero quirúrgico 316L hipoalergénico y plata 925 con baño de oro 18k: topos, argollas y colgantes con circonias y cristales. Envío a todo Chile.",
    intro: [
      {
        heading: "Topos, argollas o colgantes",
        text: "Los topos van pegados al lóbulo y combinan con todo. Las argollas lo rodean, y algunas llevan un colgante, cristales o circonias que les dan movimiento y brillo. Si dudas, revisa la",
        link: { href: "/guias/como-elegir-aros-de-acero-quirurgico", label: "guía para elegir aros de acero quirúrgico" },
      },
      {
        heading: "Acero quirúrgico 316L o plata 925",
        text: "La mayoría de nuestros aros son de acero quirúrgico 316L, un acero de grado médico, hipoalergénico, que resiste el agua y el sudor. Los de plata 925 no los ofrecemos como hipoalergénicos. Todos llevan baño de oro 18k de 5 micras, amarillo o blanco según la pieza.",
      },
      {
        heading: "Cambios, garantía y envío",
        text: `Por higiene, los aros solo se cambian si presentan una falla de fabricación, y todos tienen garantía de 6 meses. Llegan en nuestra caja de regalo y el envío es gratis en compras sobre ${freeShipping}. Más detalles en`,
        link: { href: "/envios-y-cambios", label: "envíos y cambios" },
      },
    ],
  },
  collares: {
    title: "Collares de acero quirúrgico y plata 925",
    h1: "Collares de acero quirúrgico y plata 925",
    description:
      "Collares finos con dijes de estrella, corazón, cruz e inicial, en acero quirúrgico 316L y plata 925 con baño de oro 18k. Envío a todo Chile.",
    intro: [
      {
        heading: "Dijes con significado",
        text: "Estrellas, corazones, una cruz, una huellita o una inicial: collares finos para usar solos o superpuestos, todos los días. En la ficha del collar con inicial verás las letras disponibles.",
      },
      {
        heading: "Acero quirúrgico 316L o plata 925",
        text: "La mayoría son de acero quirúrgico 316L, hipoalergénico y resistente al agua y al sudor. Los de plata 925 llevan cristales y piden un poco más de cuidado. Todos tienen baño de oro 18k de 5 micras, amarillo o blanco. Compara los dos materiales en la",
        link: { href: "/guias/acero-quirurgico-o-plata-925", label: "guía de acero o plata 925" },
      },
      {
        heading: "Largo, cambios y envío",
        text: `Los collares tienen cambios en 30 días, llegan en caja de regalo y el envío es gratis sobre ${freeShipping}. Cada ficha indica el largo de la cadena; si dudas, mira la`,
        link: { href: "/guia-de-tallas", label: "guía de tallas" },
      },
    ],
  },
  pulseras: {
    title: "Pulseras de plata 925 y acero quirúrgico",
    h1: "Pulseras de plata 925 y acero quirúrgico",
    description:
      "Pulseras finas para usar solas o superpuestas, en plata 925 y acero quirúrgico con baño de oro 18k. Envío a todo Chile.",
  },
  anillos: {
    title: "Anillos de plata 925 y acero quirúrgico",
    h1: "Anillos de plata 925 y acero quirúrgico",
    description:
      "Anillos, bandas y solitarios en plata 925 y acero quirúrgico con baño de oro 18k. Mira la guía de tallas y recibe en todo Chile.",
  },
  sets: {
    title: "Kits de aros para regalar en plata 925",
    h1: "Kits de aros para regalar",
    description:
      "Kits de tres pares de topos de cristal en plata 925 con baño de oro blanco 18k, en caja de regalo y sin precios a la vista. Envío a todo Chile.",
    intro: [
      {
        heading: "Tres pares en un kit",
        text: "Cada kit trae tres pares de topos de cristal en distintos tonos, en plata 925 con baño de oro blanco 18k de 5 micras: un regalo para cambiar de aros según el día.",
      },
      {
        heading: "Listos para regalar",
        text: "Llegan en nuestra caja firma, sin precios a la vista, y la boleta va solo a tu correo. Si buscas más ideas, revisa la",
        link: { href: "/guias/regalos-hasta-25000", label: "guía de regalos hasta $25.000" },
      },
    ],
  },
};

export function categorySeo(category: Pick<Category, "slug" | "name">) {
  const copy = categoryCopy[category.slug];
  return {
    title: `${copy?.title ?? `${category.name} de joyería`}${TITLE_SUFFIX}`,
    description: copy?.description ?? `${category.name} de ${site.name}. Envío a todo Chile.`,
    h1: copy?.h1 ?? category.name,
    intro: copy?.intro,
  };
}

const collectionCopy: Record<string, { title: string; description: string }> = {
  esencia: {
    title: "Colección Esencia · Joyas de acero y baño de oro",
    description:
      "Corazones, tréboles y estrellas de mar en acero quirúrgico con baño de oro 18k: joyas livianas e hipoalergénicas para todos los días. Envío a todo Chile.",
  },
  luz: {
    title: "Colección Luz · Joyas con circonias y cristales",
    description:
      "Estrellas, flores y gotas con circonias y cristales en acero y plata 925 con baño de oro 18k. Brillo para tus momentos especiales. Envío a todo Chile.",
  },
  momentos: {
    title: "Colección Momentos · Kits de aros para regalar",
    description:
      "Kits de tres pares de topos de cristal en plata 925 y joyas para regalar, en caja de regalo y con una tarjeta con tu mensaje. Envío a todo Chile.",
  },
};

export function collectionSeo(collection: Pick<Collection, "slug" | "name" | "tagline" | "description">) {
  const copy = collectionCopy[collection.slug];
  const title = `${copy?.title ?? `Colección ${collection.name}`}${TITLE_SUFFIX}`;
  return {
    title: title.length <= TITLE_MAX ? title : `Colección ${collection.name}${TITLE_SUFFIX}`,
    description: clip(copy?.description ?? `${collection.tagline} ${collection.description}`, DESCRIPTION_MAX),
  };
}

// ——— Google Merchant Center ———

/** IDs numéricos de la taxonomía de Google (Apparel & Accessories > Jewelry …), verificados en taxonomy-with-ids.en-US.txt. */
export const googleCategories: Record<CategorySlug, { id: number; path: string }> = {
  aros: { id: 194, path: "Apparel & Accessories > Jewelry > Earrings" },
  collares: { id: 196, path: "Apparel & Accessories > Jewelry > Necklaces" },
  pulseras: { id: 191, path: "Apparel & Accessories > Jewelry > Bracelets" },
  anillos: { id: 200, path: "Apparel & Accessories > Jewelry > Rings" },
  sets: { id: 6463, path: "Apparel & Accessories > Jewelry > Jewelry Sets" },
};

export function toneColor(product: Pick<Product, "tone">) {
  return toneLabels[product.tone];
}
