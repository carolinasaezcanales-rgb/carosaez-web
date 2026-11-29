import { lastSaleDay } from "@/lib/campaign";
import { productHref, toneLabels, type Category, type Material, type Product } from "@/lib/catalog";
import { policy } from "@/lib/faq";
import {
  absoluteUrl,
  BRAND_NAME,
  parseDayRange,
  PRICE_VALID_UNTIL,
  productDescription,
  publicGtin13,
  publishableRating,
} from "@/lib/seo";
import { commerce } from "@/lib/site";

const ORGANIZATION_ID = absoluteUrl("/#organizacion");
const standardShipping = commerce.shippingMethods.find((method) => method.id === "estandar");

/** OfferShippingDetails: envío estándar a todo Chile al precio vigente (gratis sobre el umbral), manejo y tránsito de `policy`. */
function shippingDetails(price: number, freeShippingThreshold: number, standardPrice: number) {
  const handling = parseDayRange(policy.preparation, { min: 1, max: 2 });
  const transit = parseDayRange(standardShipping?.description.split(" · ")[0] ?? "", { min: 3, max: 5 });
  const days = (range: { min: number; max: number }) => ({
    "@type": "QuantitativeValue",
    minValue: range.min,
    maxValue: range.max,
    unitCode: "DAY",
  });
  return {
    "@type": "OfferShippingDetails",
    shippingRate: {
      "@type": "MonetaryAmount",
      value: price >= freeShippingThreshold ? 0 : standardPrice,
      currency: commerce.currency,
    },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "CL" },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      handlingTime: days(handling),
      transitTime: days(transit),
    },
  };
}

/**
 * MerchantReturnPolicy = devolución con reembolso, que es el derecho a retracto (`policy.withdrawalDays`), no el plazo
 * de cambio (`commerce.returnDays`). Los aros, por higiene, no admiten devolución. El detalle vive en /envios-y-cambios
 * y debe coincidir con la política de devoluciones de Merchant Center.
 */
function returnPolicy(category: Product["category"]) {
  if (category === "aros") {
    return {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "CL",
      returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
      merchantReturnLink: absoluteUrl("/envios-y-cambios"),
    };
  }
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "CL",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: policy.withdrawalDays,
    returnMethod: "https://schema.org/ReturnByMail",
    returnFees:
      commerce.returnShippingPaidBy === "tienda"
        ? "https://schema.org/FreeReturn"
        : "https://schema.org/ReturnFeesCustomerResponsibility",
    merchantReturnLink: absoluteUrl("/envios-y-cambios"),
  };
}

/** Datos estructurados schema.org/Product para resultados enriquecidos. Un solo `Product` por ficha. */
export function ProductJsonLd({
  product,
  category,
  material,
  freeShippingThreshold = commerce.freeShippingThreshold,
  standardShippingPrice = standardShipping?.price ?? 0,
}: {
  product: Product;
  category?: Category;
  material?: Material;
  /** Umbral vigente de envío gratis (Ajustes del admin). */
  freeShippingThreshold?: number;
  /** Precio vigente del envío estándar: la tarifa plana de Ajustes o, si no hay, la de `site.ts`. */
  standardShippingPrice?: number;
}) {
  const url = absoluteUrl(productHref(product));
  const sku = product.sku ?? product.id.toUpperCase();
  // Solo GTIN válido y público; el EAN interno (rango 2xx de GS1) se omite.
  const gtin13 = publicGtin13(product.ean);
  // Solo con reseñas reales (ver STRUCTURED_REVIEWS_ARE_REAL en @/lib/seo).
  const rating = publishableRating(product);
  const images = [...new Set(product.images.map((image) => absoluteUrl(image.src)))];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#producto`,
    name: product.name,
    description: product.description || productDescription(product),
    url,
    sku,
    mpn: sku,
    ...(gtin13 ? { gtin13 } : {}),
    image: images,
    brand: { "@type": "Brand", name: BRAND_NAME },
    ...(category ? { category: category.name } : {}),
    ...(material ? { material: material.name } : {}),
    color: toneLabels[product.tone],
    offers: {
      "@type": "Offer",
      url,
      price: product.price,
      priceCurrency: commerce.currency,
      // `validFrom` lo pide el informe "Fichas de comerciantes" de Search Console: la oferta rige desde la publicación de la joya.
      validFrom: product.releasedAt.slice(0, 10),
      // En campaña el precio publicado es el rebajado: rige solo hasta el último día de la campaña.
      priceValidUntil: product.promo ? lastSaleDay(product.promo) : PRICE_VALID_UNTIL,
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", "@id": ORGANIZATION_ID, name: BRAND_NAME },
      shippingDetails: shippingDetails(product.price, freeShippingThreshold, standardShippingPrice),
      hasMerchantReturnPolicy: returnPolicy(product.category),
    },
    ...(rating
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: rating.ratingValue,
            reviewCount: rating.reviewCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
    />
  );
}
