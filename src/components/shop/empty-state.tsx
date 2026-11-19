"use client";

import { RotateCcw } from "lucide-react";
import { useCatalog } from "@/components/catalog-provider";
import { Sparkle } from "@/components/brand/sparkle";
import { ProductCard } from "@/components/product/product-card";
import { suggestedSearches } from "@/components/shop/filters";
import { Button, ButtonLink } from "@/components/ui/button";
import { bestsellers } from "@/lib/catalog";

type EmptyStateProps = {
  query: string;
  onReset: () => void;
  onSearch: (term: string) => void;
};

/** Sin resultados: explica, ofrece salidas y sugiere favoritas para no perder la visita. */
export function EmptyState({ query, onReset, onSearch }: EmptyStateProps) {
  const { products } = useCatalog();
  const picks = bestsellers(products).slice(0, 4);

  return (
    <div className="animate-[vt-fade_0.8s_var(--ease-luxe)_both] pt-10 pb-6 md:pt-16">
      <div className="mx-auto flex max-w-xl flex-col items-center text-center">
        <span className="grid size-16 place-items-center rounded-full border border-line bg-ivory/70">
          <Sparkle className="size-4 animate-twinkle text-gold" />
        </span>
        <h3 className="mt-8 font-serif text-display-sm text-ink">
          {query ? (
            <>
              No encontramos joyas para <em className="text-bronze">«{query}»</em>
            </>
          ) : (
            "Ninguna joya coincide con esta combinación"
          )}
        </h3>
        <p className="mt-4 max-w-md text-[0.9375rem] leading-relaxed text-taupe">
          {query
            ? "Revisa cómo está escrita o prueba con una palabra más simple, como el tipo de joya o el material."
            : "Prueba quitando alguno de los filtros: hay muchas piezas esperando ser parte de tu historia."}
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Button onClick={onReset}>
            <RotateCcw strokeWidth={1.3} aria-hidden />
            Limpiar filtros
          </Button>
          <ButtonLink href="/colecciones" variant="outline">
            Ver colecciones
          </ButtonLink>
        </div>
        <div className="mt-12">
          <p className="eyebrow text-[0.5625rem] text-taupe">Búsquedas populares</p>
          <ul className="mt-4 flex flex-wrap justify-center gap-2">
            {suggestedSearches.map((term) => (
              <li key={term}>
                <button
                  type="button"
                  onClick={() => onSearch(term)}
                  className="inline-flex h-9 items-center rounded-full border border-line px-4 text-[0.8125rem] text-ink transition-colors duration-300 hover:border-ink/40 hover:bg-ivory"
                >
                  {term}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-20 border-t border-line pt-14 md:mt-24">
        <div className="flex items-center justify-center gap-3 text-gold">
          <Sparkle className="size-2" />
          <p className="eyebrow text-taupe">Te podrían encantar</p>
          <Sparkle className="size-2" />
        </div>
        <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4 md:gap-x-6">
          {picks.map((product) => (
            <ProductCard
              key={product.slug}
              product={product}
              morph={false}
              sizes="(min-width: 1536px) 340px, (min-width: 768px) 23vw, 46vw"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
