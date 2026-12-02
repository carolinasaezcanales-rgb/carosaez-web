import Image from "next/image";
import Link from "next/link";
import { ViewTransition } from "react";
import { PromoSticker } from "@/components/campaign/promo-sticker";
import { QuickAdd } from "@/components/product/quick-add";
import { WishlistButton } from "@/components/product/wishlist-button";
import { Price } from "@/components/ui/price";
import { badgeLabels, getMaterial, productHref, type Product } from "@/lib/catalog";
import { cn } from "@/lib/utils";

/** Nombre compartido entre la tarjeta y la imagen principal de la ficha (morph). */
export function productTransitionName(slug: string) {
  return `product-${slug}`;
}

type ProductCardProps = {
  product: Product;
  priority?: boolean;
  sizes?: string;
  className?: string;
  /**
   * Morph de imagen hacia la ficha con View Transitions.
   * Desactívalo si el mismo producto aparece dos veces en la misma página.
   */
  morph?: boolean;
};

export function ProductCard({
  product,
  priority = false,
  sizes = "(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw",
  className,
  morph = true,
}: ProductCardProps) {
  const material = getMaterial(product.material);
  const [primary, secondary] = product.images;
  const href = productHref(product);

  const primaryImage = (
    <Image
      src={primary}
      alt={`${product.name}, ${material?.name ?? ""}`}
      fill
      sizes={sizes}
      placeholder="blur"
      preload={priority}
      className="object-cover transition-transform duration-[1400ms] ease-luxe group-hover:scale-[1.045]"
    />
  );

  return (
    <article className={cn("group relative flex flex-col", className)}>
      <div className="relative aspect-[4/5] overflow-hidden rounded-[3px] bg-sand">
        <Link href={href} tabIndex={-1} aria-hidden className="absolute inset-0 block">
          {morph ? (
            <ViewTransition name={productTransitionName(product.slug)} share="morph" default="none">
              {primaryImage}
            </ViewTransition>
          ) : (
            primaryImage
          )}
          <Image
            src={secondary}
            alt={`${product.name}, vista de detalle`}
            fill
            sizes={sizes}
            className="object-cover opacity-0 transition-[opacity,scale] duration-[900ms] ease-luxe group-hover:scale-[1.02] group-hover:opacity-100"
          />
        </Link>

        {/* En teléfono la tarjeta mide ~170 px: pegatina chica para no tapar la joya puesta (oreja, cuello). */}
        {product.promo && <PromoSticker promo={product.promo} className="absolute top-1.5 left-1.5 z-[1] size-[3.25rem] sm:top-2.5 sm:left-2.5 sm:size-[5.5rem]" />}
        {(product.badges.length > 0 || product.stock <= 0) && (
          <div
            className={cn(
              "pointer-events-none absolute left-3 flex flex-col items-start gap-1.5",
              // Con pegatina de campaña: en teléfono las etiquetas van abajo (arriba queda la joya puesta); desde sm, bajo la pegatina.
              product.promo ? "bottom-3 sm:top-[6.6rem] sm:bottom-auto" : "top-3",
            )}
          >
            {product.stock <= 0 && (
              <span className="rounded-full bg-ink/85 px-2.5 py-1 text-[0.5625rem] font-medium tracking-[0.2em] text-cream uppercase backdrop-blur-md">
                Agotado
              </span>
            )}
            {product.badges.map((badge) => (
              <span
                key={badge}
                className="rounded-full bg-ivory/85 px-2.5 py-1 text-[0.5625rem] font-medium tracking-[0.2em] text-ink uppercase backdrop-blur-md"
              >
                {badgeLabels[badge]}
              </span>
            ))}
          </div>
        )}

        <WishlistButton slug={product.slug} name={product.name} className="absolute top-3 right-3" />
        {product.stock > 0 && <QuickAdd product={product} />}
      </div>

      <div className="mt-4 flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p className="eyebrow text-[0.5625rem] text-taupe">{material?.short}</p>
          <h3 className="mt-1.5 font-serif text-[1.0625rem] leading-snug text-ink">
            <Link href={href} className="link-underline">
              {product.name}
            </Link>
          </h3>
        </div>
        <Price
          amount={product.price}
          compareAt={product.compareAtPrice}
          className="shrink-0 text-[0.8125rem] text-ink sm:pt-[1.15rem]"
        />
      </div>
    </article>
  );
}
