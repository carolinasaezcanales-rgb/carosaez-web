"use client";

import { useLenis } from "lenis/react";
import { useRef, useState } from "react";
import { StarDivider } from "@/components/brand/sparkle";
import { WhatsAppIcon } from "@/components/icons/social";
import { CategoryPills, isPlainClick } from "@/components/shop/category-pills";
import { DensityToggle } from "@/components/shop/density-toggle";
import { EmptyState } from "@/components/shop/empty-state";
import { FilterPopover } from "@/components/shop/filter-popover";
import { FilterSheet } from "@/components/shop/filter-sheet";
import {
  activeChips,
  applyFilters,
  categoryValues,
  collectionValues,
  displayQuery,
  effectiveSort,
  facetCounts,
  materialValues,
  panelFilterCount,
  priceValues,
  searchPool,
  sortProducts,
  sortValues,
  toneValues,
  type ActiveChip,
  type EffectiveSort,
  type PanelFacet,
  type ShopFilters,
} from "@/components/shop/filters";
import { ProductGrid, type Density } from "@/components/shop/product-grid";
import { ResultsBar } from "@/components/shop/results-bar";
import { ShopHeading, type HeadingContent } from "@/components/shop/shop-heading";
import { SortMenu } from "@/components/shop/sort-menu";
import { serializeShop, useShopFilters } from "@/components/shop/use-shop-filters";
import { useStickyOffset } from "@/components/shop/use-sticky-offset";
import { buttonStyles } from "@/components/ui/button";
import type { Crumb } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/container";
import { getCategory, getCollection, getMaterial, type CategorySlug, type Product } from "@/lib/catalog";
import { pluralize } from "@/lib/format";
import { whatsappLink } from "@/lib/site";

type ShopPatch = Partial<{ [Key in keyof ShopFilters]: ShopFilters[Key] | null }>;

const clearedFacets = { categoria: null, material: null, tono: null, coleccion: null, precio: null } as const;

/**
 * Explorador de joyas: estado en la URL (nuqs), filtros con conteos por faceta,
 * orden, densidad de grilla y animaciones de layout al filtrar.
 */
export function ShopExplorer({ products }: { products: Product[] }) {
  const [filters, setFilters] = useShopFilters();
  const [density, setDensity] = useState<Density>(4);
  const anchorRef = useRef<HTMLDivElement>(null);
  const lenis = useLenis();
  const { offset, headerHeight } = useStickyOffset();

  const query = filters.q.trim();
  const shownQuery = displayQuery(filters.q);
  const { pool, rank } = searchPool(products, query);
  const sort = effectiveSort(filters);
  const results = sortProducts(applyFilters(pool, filters), sort, rank);
  const categoryFacet = facetCounts(pool, filters, "categoria", categoryValues);
  const panelCounts: Record<PanelFacet, Record<string, number>> = {
    material: facetCounts(pool, filters, "material", materialValues).counts,
    tono: facetCounts(pool, filters, "tono", toneValues).counts,
    coleccion: facetCounts(pool, filters, "coleccion", collectionValues).counts,
    precio: facetCounts(pool, filters, "precio", priceValues).counts,
  };
  const chips = activeChips(filters);
  const panelActive = panelFilterCount(filters);
  const sortChoices: EffectiveSort[] = query ? ["relevancia", ...sortValues] : [...sortValues];

  const category = filters.categoria ? getCategory(filters.categoria) : undefined;
  const material = filters.material ? getMaterial(filters.material) : undefined;
  // Categorías con joyas activas: las vacías (p. ej. anillos o pulseras antes de lanzarse) no se ofrecen.
  const stocked = new Set<string>(products.map((product) => product.category));

  const promoCollection = getCollection(filters.coleccion ?? (filters.categoria === "sets" ? "momentos" : "luz"));
  const promo = promoCollection
    ? {
        collection: promoCollection,
        count: products.filter((product) => product.collection === promoCollection.slug).length,
      }
    : null;

  const heading: HeadingContent = shownQuery
    ? {
        key: `q:${shownQuery}`,
        eyebrow: "Búsqueda",
        title: (
          <>
            Resultados para <em className="text-bronze">«{shownQuery}»</em>
          </>
        ),
        description:
          results.length > 0
            ? `${pluralize(results.length, "joya coincide", "joyas coinciden")} con tu búsqueda. Afina con los filtros o explora por categoría.`
            : "No encontramos coincidencias exactas, pero tenemos otras piezas que te pueden encantar.",
        compact: true,
      }
    : category
      ? { key: category.slug, eyebrow: "Categoría", title: category.name, description: category.description }
      : material
        ? {
            // Llegada desde «joyas de plata» (Ads) o desde el filtro: el titular dice lo que la persona buscó.
            key: `material:${material.slug}`,
            eyebrow: material.name,
            title: (
              <>
                Joyas de <em className="text-bronze">{material.slug === "acero-quirurgico" ? "acero quirúrgico" : "plata 925"}</em>
              </>
            ),
            description: material.description,
          }
        : filters.orden === "novedades"
        ? {
            key: "novedades",
            eyebrow: "Recién llegadas",
            title: (
              <>
                Las <em className="text-bronze">novedades</em>
              </>
            ),
            description: "Lo último en llegar a la tienda: piezas nuevas para sumar a tu historia, ordenadas de la más reciente a la más clásica.",
          }
        : {
            key: "todas",
            eyebrow: "La colección completa",
            title: (
              <>
                Todas las <em className="text-bronze">joyas</em>
              </>
            ),
            description:
              "Plata 925, baño de oro 18k y acero quirúrgico hipoalergénico: piezas atemporales, pensadas para acompañarte todos los días.",
          };

  const crumbs: Crumb[] = [
    { label: "Inicio", href: "/" },
    { label: "Joyas", href: "/joyas" },
    ...(category ? [{ label: category.name }] : shownQuery ? [{ label: "Búsqueda" }] : []),
  ];

  /** Si el usuario está más abajo de la barra, vuelve suavemente al inicio de los resultados. */
  const revealResults = () => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const target = anchor.getBoundingClientRect().top + window.scrollY - headerHeight;
    if (window.scrollY <= target + 2) return;
    if (lenis) {
      lenis.scrollTo(target, { duration: 1.1 });
    } else {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: target, behavior: reduce ? "auto" : "smooth" });
    }
  };

  const update = (patch: ShopPatch) => {
    void setFilters(patch);
    revealResults();
  };

  const setCategory = (slug: CategorySlug | null) => update({ categoria: slug });
  const setFacet = (facet: PanelFacet, value: string | null) => update({ [facet]: value } as ShopPatch);
  const setSort = (value: EffectiveSort) =>
    update({ orden: value === "relevancia" || (value === "destacados" && !query) ? null : value });
  const clearPanel = () => update({ material: null, tono: null, coleccion: null, precio: null });
  const clearAll = () => update({ ...clearedFacets, q: null });
  const removeChip = (key: ActiveChip["key"]) => update({ [key]: null } as ShopPatch);
  const searchFor = (term: string) => update({ ...clearedFacets, q: term });
  const hrefForCategory = (slug: CategorySlug | null) => serializeShop("/joyas", { ...filters, categoria: slug });

  return (
    <>
      <ShopHeading crumbs={crumbs} heading={heading} count={results.length} />

      <div ref={anchorRef} aria-hidden />
      <div
        style={{ top: offset }}
        className="sticky z-30 border-y border-line bg-cream/90 backdrop-blur-xl transition-[top] duration-[550ms] ease-luxe"
      >
        <Container className="flex h-[3.75rem] items-center gap-3 md:h-16 md:gap-5">
          <FilterSheet
            className="md:hidden"
            filters={filters}
            counts={panelCounts}
            resultCount={results.length}
            activeCount={panelActive}
            onChange={setFacet}
            onClear={clearPanel}
            sort={sort}
            sortOptions={sortChoices}
            onSortChange={setSort}
            available={stocked}
            categoryCounts={categoryFacet.counts}
            categoryTotal={categoryFacet.total}
            onCategoryChange={setCategory}
            totalActive={chips.length}
            onClearAll={clearAll}
          />
          <span aria-hidden className="h-5 w-px shrink-0 bg-line md:hidden" />
          <CategoryPills
            className="flex-1"
            active={filters.categoria}
            counts={categoryFacet.counts}
            total={categoryFacet.total}
            available={stocked}
            hrefFor={hrefForCategory}
            onSelect={setCategory}
          />
          <div className="hidden shrink-0 items-center gap-2 md:flex">
            <FilterPopover
              filters={filters}
              counts={panelCounts}
              resultCount={results.length}
              activeCount={panelActive}
              onChange={setFacet}
              onClear={clearPanel}
            />
            <SortMenu value={sort} options={sortChoices} onChange={setSort} />
            <DensityToggle
              value={density}
              onChange={setDensity}
              className="ml-1 hidden border-l border-line pl-3 lg:flex"
            />
          </div>
        </Container>
      </div>

      <section aria-labelledby="resultados" className="pb-24 md:pb-32">
        <h2 id="resultados" className="sr-only">
          Resultados
        </h2>
        <Container>
          <ResultsBar count={results.length} chips={chips} onRemove={removeChip} onClearAll={clearAll} />
          {results.length > 0 ? (
            <ProductGrid products={results} density={density} promo={promo} />
          ) : (
            <EmptyState query={shownQuery} onReset={clearAll} onSearch={searchFor} />
          )}

          <div className="mt-24 flex flex-col items-center text-center md:mt-32">
            <StarDivider className="w-28" />
            <p className="mt-8 max-w-xl font-serif text-display-sm text-ink">
              ¿Dudas entre dos? <em className="text-bronze">Te ayudamos a elegir.</em>
            </p>
            <p className="mt-4 max-w-md text-[0.9375rem] leading-relaxed text-taupe">
              Te asesoramos con tallas, materiales o el regalo perfecto, con la calidez de siempre.
            </p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <a
                href={whatsappLink("Hola Caro Sáez, ¿me ayudan a elegir una joya? ✨")}
                target="_blank"
                rel="noreferrer"
                className={buttonStyles({ variant: "outline" })}
              >
                <WhatsAppIcon />
                Escríbenos por WhatsApp
              </a>
              {filters.categoria !== "sets" && (
                <a
                  href={hrefForCategory("sets")}
                  onClick={(event) => {
                    if (!isPlainClick(event)) return;
                    event.preventDefault();
                    setCategory("sets");
                  }}
                  className={buttonStyles({ variant: "ghost" })}
                >
                  Ver sets para regalar
                </a>
              )}
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
