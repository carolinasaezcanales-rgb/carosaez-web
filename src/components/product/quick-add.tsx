"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useAddToCart } from "@/hooks/use-add-to-cart";
import { optionStock, productHref, type Product } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const MAX_INLINE_OPTIONS = 4;

/**
 * Compra rápida sobre la imagen de la tarjeta.
 * Escritorio: panel al hacer hover con tallas en línea. Móvil: botón circular.
 */
export function QuickAdd({ product }: { product: Product }) {
  const addToCart = useAddToCart();
  const allValues = product.option?.values ?? [];
  const values = allValues.filter((value) => optionStock(product, value) > 0);
  const needsPage = values.length > MAX_INLINE_OPTIONS;

  return (
    <>
      <div className="pointer-events-none absolute inset-x-3 bottom-3 hidden translate-y-3 opacity-0 transition duration-500 ease-luxe group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100 md:block">
        <div className="rounded-[3px] bg-ivory/90 p-1.5 shadow-[0_12px_40px_-18px_rgba(59,50,42,0.45)] backdrop-blur-md">
          {needsPage ? (
            <Link
              href={productHref(product)}
              className="eyebrow flex h-10 items-center justify-center rounded-[2px] text-[0.625rem] text-ink transition-colors hover:bg-ink hover:text-cream"
            >
              Personalizar
            </Link>
          ) : values.length > 0 && product.option ? (
            <div className="flex items-center gap-1">
              <span className="eyebrow px-2 text-[0.5625rem] text-taupe">{product.option.name}</span>
              <div className="flex flex-1 justify-end gap-1">
                {values.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => addToCart(product, value)}
                    aria-label={`Agregar ${product.name}, ${product.option?.name} ${value}`}
                    className="h-10 min-w-10 flex-1 rounded-[2px] px-1.5 text-[0.75rem] whitespace-nowrap text-ink tabular-nums transition-colors hover:bg-ink hover:text-cream"
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => addToCart(product)}
              className="eyebrow flex h-10 w-full items-center justify-center gap-2 rounded-[2px] text-[0.625rem] text-ink transition-colors hover:bg-ink hover:text-cream"
            >
              Agregar a la bolsa
            </button>
          )}
        </div>
      </div>

      {allValues.length > 0 ? (
        <Link
          href={productHref(product)}
          aria-label={`Elegir opciones de ${product.name}`}
          className={mobileButton}
        >
          <Plus className="size-4" strokeWidth={1.3} />
        </Link>
      ) : (
        <button
          type="button"
          onClick={() => addToCart(product)}
          aria-label={`Agregar ${product.name} a la bolsa`}
          className={mobileButton}
        >
          <Plus className="size-4" strokeWidth={1.3} />
        </button>
      )}
    </>
  );
}

const mobileButton = cn(
  "absolute right-2.5 bottom-2.5 grid size-9 place-items-center rounded-full bg-ivory/85 text-ink backdrop-blur-md transition-colors active:bg-ink active:text-cream md:hidden",
);
