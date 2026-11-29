import { Gift, Leaf, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import Link from "next/link";
import { Sparkle } from "@/components/brand/sparkle";
import { Reveal } from "@/components/motion/reveal";
import { TextReveal } from "@/components/motion/text-reveal";
import { PromoTag } from "@/components/campaign/promo-tag";
import { ProductDetails } from "@/components/pdp/product-details";
import { ProductPurchase } from "@/components/pdp/product-purchase";
import { Price } from "@/components/ui/price";
import { Rating } from "@/components/ui/rating";
import { badgeLabels, type Collection, type Material, type Product } from "@/lib/catalog";
import { formatPrice, installment, pluralize } from "@/lib/format";
import { policy } from "@/lib/faq";
import { guideForCategory, guideHref } from "@/lib/guides";
import { commerce } from "@/lib/site";

type ProductInfoProps = {
  product: Product;
  collection?: Collection;
  material?: Material;
  /** URL absoluta de la ficha. */
  url: string;
};

/** Panel de información y compra de la ficha. */
export function ProductInfo({ product, collection, material, url }: ProductInfoProps) {
  const savings = product.compareAtPrice ? product.compareAtPrice - product.price : 0;
  const freeShipping = product.price >= commerce.freeShippingThreshold;

  const assurances = [
    {
      icon: Truck,
      label: freeShipping
        ? "Envío gratis en esta joya"
        : `Envío gratis sobre ${formatPrice(commerce.freeShippingThreshold)}`,
    },
    // Por higiene los aros solo se cambian por defectos de fabricación: en su ficha el sello es la garantía.
    product.category === "aros"
      ? { icon: RotateCcw, label: `Garantía de ${policy.warrantyMonths} meses` }
      : { icon: RotateCcw, label: `Cambios en ${commerce.returnDays} días` },
    { icon: Gift, label: "Caja de regalo incluida" },
    product.material === "acero-quirurgico"
      ? { icon: Leaf, label: "Hipoalergénica" }
      : { icon: ShieldCheck, label: `Garantía de ${policy.warrantyMonths} meses` },
  ];
  const guide = guideForCategory(product.category);

  return (
    <div className="flex flex-col">
      <Reveal y={12} blur={false} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="eyebrow flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.625rem] text-taupe">
          {collection && (
            <Link
              href={`/colecciones/${collection.slug}`}
              className="inline-flex items-center gap-2 text-bronze transition-colors hover:text-ink"
            >
              <Sparkle className="size-2 text-gold" />
              <span className="link-underline">Colección {collection.name}</span>
            </Link>
          )}
          {material && (
            <>
              <span aria-hidden className="hidden text-line sm:inline">
                |
              </span>
              <span>{material.short}</span>
            </>
          )}
        </p>
        {product.badges.length > 0 && (
          <ul className="flex gap-1.5">
            {product.badges.map((badge) => (
              <li
                key={badge}
                className="rounded-full border border-gold/45 px-2.5 py-1 text-[0.5625rem] font-medium tracking-[0.2em] text-bronze uppercase"
              >
                {badgeLabels[badge]}
              </li>
            ))}
          </ul>
        )}
      </Reveal>

      <TextReveal
        as="h1"
        trigger="mount"
        text={product.name}
        delay={0.05}
        stagger={0.05}
        className="mt-3 font-serif text-[2.125rem] sm:mt-5 leading-[1.06] tracking-[-0.015em] text-ink sm:text-[2.5rem] xl:text-[2.875rem]"
      />

      {/* Sin reseñas reales no se muestra la calificación: «0,0 · 0 reseñas» parece contenido de relleno. */}
      {product.reviewCount > 0 && (
        <Reveal y={12} blur={false} delay={0.15} className="mt-4">
          <p className="flex items-center gap-2.5">
            <Rating value={product.rating} />
            <span aria-hidden className="text-line">
              ·
            </span>
            <span className="text-[0.75rem] text-taupe">{pluralize(product.reviewCount, "reseña", "reseñas")}</span>
          </p>
        </Reveal>
      )}

      <Reveal y={12} blur={false} delay={0.2} className="mt-4 sm:mt-7">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <Price
            amount={product.price}
            compareAt={product.compareAtPrice}
            className="text-[1.5rem] leading-none tracking-[-0.01em] text-ink"
          />
          {product.promo && <PromoTag promo={product.promo} withName className="self-center" />}
          {savings > 0 && (
            <span className="eyebrow text-[0.5625rem] text-bronze">Ahorras {formatPrice(savings)}</span>
          )}
        </div>
        {commerce.interestFreeInstallments && (
          <p className="mt-2.5 text-[0.8125rem] text-taupe">
            o {commerce.installments} cuotas sin interés de{" "}
            <span className="text-ink tabular-nums">
              {formatPrice(installment(product.price, commerce.installments))}
            </span>
          </p>
        )}
      </Reveal>

      <Reveal y={14} delay={0.25} className="mt-8 border-t border-line pt-8">
        <p className="font-serif text-[1.1875rem] leading-snug text-bronze italic">{product.tagline}</p>
        <p className="mt-4 text-[0.9375rem] leading-relaxed text-taupe">{product.description}</p>
      </Reveal>

      <Reveal y={14} delay={0.3} className="mt-9">
        <ProductPurchase
          key={product.slug}
          product={{
            slug: product.slug,
            name: product.name,
            price: product.price,
            option: product.option,
            stock: product.stock,
            stockByOption: product.stockByOption,
            image: product.images[0],
            url,
          }}
        />
      </Reveal>

      <Reveal y={14} delay={0.35} className="mt-9">
        <ul className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-6">
          {assurances.map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-3 text-[0.75rem] leading-snug text-ink/80">
              <span className="grid size-8 shrink-0 place-items-center rounded-full border border-beige text-bronze">
                <Icon aria-hidden className="size-[0.95rem]" strokeWidth={1.15} />
              </span>
              {label}
            </li>
          ))}
        </ul>
        {guide && (
          <Link href={guideHref(guide.slug)} className="eyebrow mt-5 inline-flex text-[0.625rem] text-bronze link-underline hover:text-ink">
            Guía: {guide.title}
          </Link>
        )}
        <ProductDetails product={product} material={material} />
      </Reveal>
    </div>
  );
}
