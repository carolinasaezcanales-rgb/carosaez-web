"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { Button, ButtonLink } from "@/components/ui/button";
import { Price } from "@/components/ui/price";
import { useAddToCart } from "@/hooks/use-add-to-cart";
import { getMaterial, optionStock, productHref, type Product } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export type LumaRecommendation = { slug: string; motivo: string; comoUsarla: string };

export function RecommendationCard({ product, rec, index }: { product: Product; rec: LumaRecommendation; index: number }) {
  const addToCart = useAddToCart();
  const material = getMaterial(product.material);
  const href = productHref(product);
  const values = (product.option?.values ?? []).filter((value) => optionStock(product, value) > 0);
  const [option, setOption] = useState<string | undefined>(values[0]);
  const soldOut = product.stock <= 0 || (product.option !== undefined && values.length === 0);

  return (
    <article className="flex flex-col overflow-hidden rounded-[3px] border border-line bg-ivory/70 sm:flex-row lg:flex-col">
      <Link
        href={href}
        className="relative block aspect-[4/5] shrink-0 bg-sand sm:aspect-auto sm:w-2/5 lg:aspect-[4/5] lg:w-auto"
        aria-label={`Ver ${product.name}`}
      >
        <Image
          src={product.images[0]}
          alt={`${product.name}, ${material?.name ?? ""}`}
          fill
          sizes="(min-width: 1024px) 28vw, (min-width: 640px) 40vw, 100vw"
          placeholder="blur"
          className="object-cover"
        />
        <span className="eyebrow absolute top-3 left-3 grid size-8 place-items-center rounded-full bg-ivory/90 text-[0.6875rem] text-ink">
          {index + 1}
        </span>
      </Link>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <p className="eyebrow text-[0.5625rem] text-taupe">{material?.short}</p>
        <h3 className="mt-1.5 font-serif text-[1.25rem] leading-snug text-ink">
          <Link href={href} className="link-underline">
            {product.name}
          </Link>
        </h3>
        <Price amount={product.price} compareAt={product.compareAtPrice} className="mt-1.5 text-[0.9375rem] text-ink" />

        <p className="mt-4 text-[0.9375rem] leading-relaxed text-ink/85">{rec.motivo}</p>
        <div className="mt-4 border-t border-line pt-4">
          <p className="eyebrow flex items-center gap-2 text-[0.5625rem] text-bronze">
            <Sparkle className="size-2" />
            Cómo usarla
          </p>
          <p className="mt-2 text-[0.875rem] leading-relaxed text-taupe">{rec.comoUsarla}</p>
        </div>

        {product.option && values.length > 1 && (
          <div className="mt-4" role="group" aria-label={product.option.name}>
            <p className="eyebrow text-[0.5625rem] text-taupe">{product.option.name}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {values.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={option === value}
                  onClick={() => setOption(value)}
                  className={cn(
                    "h-9 min-w-11 rounded-[2px] border px-2.5 text-[0.75rem] tabular-nums transition-colors",
                    option === value ? "border-ink bg-ink text-cream" : "border-line text-ink hover:border-beige",
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5 sm:mt-auto sm:pt-6">
          <Button
            variant="primary"
            disabled={soldOut}
            onClick={() => addToCart(product, option)}
            className="w-full"
          >
            {soldOut ? "Agotada" : "Agregar a la bolsa"}
          </Button>
          <ButtonLink href={href} variant="outline" className="w-full">
            Ver joya
          </ButtonLink>
        </div>
      </div>
    </article>
  );
}
