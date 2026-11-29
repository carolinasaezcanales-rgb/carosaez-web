"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PromoTag } from "@/components/campaign/promo-tag";
import { Price } from "@/components/ui/price";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { getMaterial, productHref } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { lineLimit, useCart, type CartLine } from "@/stores/cart";
import { useWishlist } from "@/stores/wishlist";

const textAction =
  "text-[0.6875rem] tracking-[0.06em] text-taupe underline decoration-beige underline-offset-[5px] transition-colors hover:text-ink hover:decoration-ink";

type CartLineItemProps = {
  line: CartLine;
  variant?: "drawer" | "page";
  /** Se llama al navegar a la ficha (p. ej. para cerrar la bolsa). */
  onNavigate?: () => void;
  onRemove: (line: CartLine) => void;
};

/** Línea de la bolsa: imagen, joya, opción, precio, cantidad y acciones. */
export function CartLineItem({ line, variant = "drawer", onNavigate, onRemove }: CartLineItemProps) {
  const router = useRouter();
  const setQuantity = useCart((state) => state.setQuantity);
  const remove = useCart((state) => state.remove);
  const saved = useWishlist((state) => state.slugs.includes(line.slug));
  const toggleWishlist = useWishlist((state) => state.toggle);

  const { product } = line;
  const material = getMaterial(product.material);
  const href = productHref(product);
  const limit = lineLimit(line);
  const max = Math.max(1, limit);
  const unavailable = limit < line.quantity;
  const optionLabel = line.option && product.option ? `${product.option.name}: ${line.option}` : null;
  const compareAt = product.compareAtPrice ? product.compareAtPrice * line.quantity : undefined;
  const page = variant === "page";

  const moveToWishlist = () => {
    if (!saved) toggleWishlist(line.slug);
    remove(line.id);
    toast(`Guardamos ${product.name} en tus favoritos`, {
      action: { label: "Ver", onClick: () => router.push("/favoritos") },
    });
  };

  return (
    <div
      className={cn(
        "grid items-start",
        page
          ? "grid-cols-[6.25rem_minmax(0,1fr)_auto] gap-x-5 gap-y-4 [grid-template-areas:'img_info_info'_'img_qty_total'] sm:grid-cols-[8rem_minmax(0,1fr)_auto_7.5rem] sm:items-center sm:gap-x-8 sm:[grid-template-areas:'img_info_qty_total']"
          : "grid-cols-[5rem_minmax(0,1fr)_auto] gap-x-4 gap-y-3 [grid-template-areas:'img_info_total'_'img_qty_qty']",
      )}
    >
      <Link
        href={href}
        onClick={onNavigate}
        tabIndex={-1}
        aria-hidden
        className="group relative block aspect-[4/5] overflow-hidden rounded-[3px] bg-sand [grid-area:img]"
      >
        <Image
          src={product.images[0]}
          alt={`${product.name}, ${material?.name ?? ""}`}
          fill
          sizes={page ? "(min-width: 640px) 128px, 100px" : "80px"}
          placeholder="blur"
          className="object-cover transition-transform duration-[1200ms] ease-luxe group-hover:scale-105"
        />
      </Link>

      <div className="min-w-0 [grid-area:info]">
        <p className="eyebrow text-[0.5625rem] text-taupe">{material?.short}</p>
        <h3 className={cn("mt-1.5 font-serif leading-snug text-ink", page ? "text-[1.2rem]" : "text-[1rem]")}>
          <Link href={href} onClick={onNavigate} className="link-underline">
            {product.name}
          </Link>
        </h3>
        {optionLabel && <p className="mt-1 text-[0.75rem] text-taupe">{optionLabel}</p>}
        {product.promo && <PromoTag promo={product.promo} withName tone="line" className="mt-2" />}
        {unavailable && (
          <p role="status" className="mt-1 text-[0.75rem] text-[#a2533f]">
            {limit === 0 ? "Esta joya se agotó" : `Solo quedan ${limit} unidades`}
          </p>
        )}
        {page && (
          <p className="mt-1 text-[0.75rem] text-taupe tabular-nums">
            {formatPrice(product.price)}
            {line.quantity > 1 && " c/u"}
          </p>
        )}
        {page && (
          <div className="mt-3 flex items-center gap-5 sm:mt-4">
            <button type="button" onClick={() => onRemove(line)} className={textAction}>
              Eliminar
            </button>
            <button type="button" onClick={moveToWishlist} className={textAction}>
              Mover a favoritos
            </button>
          </div>
        )}
      </div>

      <div
        className={cn(
          "flex items-center gap-4 [grid-area:qty]",
          page ? "self-end sm:self-center" : "justify-between self-end",
        )}
      >
        <QuantityStepper
          size="sm"
          value={line.quantity}
          max={max}
          onChange={(quantity) => setQuantity(line.id, quantity)}
          label={`Cantidad de ${product.name}`}
        />
        {!page && (
          <button
            type="button"
            onClick={() => onRemove(line)}
            className={textAction}
            aria-label={`Eliminar ${product.name} de la bolsa`}
          >
            Eliminar
          </button>
        )}
      </div>

      <div className={cn("text-right [grid-area:total]", page ? "self-end sm:self-center" : "")}>
        <Price
          amount={line.lineTotal}
          compareAt={compareAt}
          className={cn("flex-col items-end gap-0.5 text-ink", page ? "text-[0.9375rem]" : "text-[0.8125rem]")}
        />
        {!page && line.quantity > 1 && (
          <p className="mt-0.5 text-[0.6875rem] text-taupe tabular-nums">{formatPrice(product.price)} c/u</p>
        )}
      </div>
    </div>
  );
}
