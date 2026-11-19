"use client";

import { useEffect } from "react";
import { useCatalog } from "@/components/catalog-provider";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { ProductCard } from "@/components/product/product-card";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { usePersistHydrated } from "@/hooks/use-persist-hydrated";
import type { Product } from "@/lib/catalog";
import { useRecentlyViewed } from "@/stores/recently-viewed";

const LIMIT = 4;

/**
 * Registra la joya actual en el historial y muestra las últimas vistas,
 * sin repetir la actual ni las sugeridas en "Completa tu look".
 */
export function RecentlyViewed({ slug, exclude }: { slug: string; exclude: string[] }) {
  const hydrated = usePersistHydrated(useRecentlyViewed);
  const slugs = useRecentlyViewed((state) => state.slugs);
  const push = useRecentlyViewed((state) => state.push);
  const { bySlug } = useCatalog();

  // Solo después de leer localStorage: escribir antes borraría el historial.
  useEffect(() => {
    if (hydrated) push(slug);
  }, [hydrated, push, slug]);

  if (!hydrated) return null;

  const hidden = new Set([slug, ...exclude]);
  const products = slugs
    .filter((item) => !hidden.has(item))
    .map((item) => bySlug.get(item))
    .filter((product): product is Product => product !== undefined)
    .slice(0, LIMIT);

  if (products.length === 0) return null;

  return (
    <section aria-label="Vistos recientemente" className="border-t border-line py-20 md:py-28">
      <Container>
        <SectionHeading eyebrow="Tu recorrido" title="Vistos recientemente" align="left" />
        <Stagger className="mt-12 grid grid-cols-2 gap-x-4 gap-y-12 md:mt-14 md:grid-cols-4 md:gap-x-6">
          {products.map((product) => (
            <StaggerItem key={product.slug}>
              <ProductCard product={product} morph={false} sizes="(min-width: 768px) 25vw, 50vw" />
            </StaggerItem>
          ))}
        </Stagger>
      </Container>
    </section>
  );
}
