"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { categories, type CategorySlug } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

type Overflow = { start: boolean; end: boolean };

const masks: Record<string, string | undefined> = {
  "false-false": undefined,
  "false-true": "linear-gradient(to right, black 82%, transparent)",
  "true-false": "linear-gradient(to right, transparent, black 18%)",
  "true-true": "linear-gradient(to right, transparent, black 14%, black 86%, transparent)",
};

/** Clic simple → actualiza la URL sin navegar; con modificadores se respeta el enlace real. */
export function isPlainClick(event: MouseEvent<HTMLAnchorElement>) {
  return !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0);
}

type CategoryPillsProps = {
  active: CategorySlug | null;
  counts: Record<string, number>;
  total: number;
  /** Categorías con joyas activas en el catálogo: las vacías no se muestran. */
  available: ReadonlySet<string>;
  hrefFor: (slug: CategorySlug | null) => string;
  onSelect: (slug: CategorySlug | null) => void;
  className?: string;
};

/** Fila de categorías con conteos; la píldora activa se desliza entre opciones. */
export function CategoryPills({ active, counts, total, available, hrefFor, onSelect, className }: CategoryPillsProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const [overflow, setOverflow] = useState<Overflow>({ start: false, end: false });

  const items = [
    { slug: null, name: "Todas", count: total },
    ...categories
      .filter((category) => available.has(category.slug))
      .map((category) => ({ slug: category.slug, name: category.name, count: counts[category.slug] ?? 0 })),
  ];

  const measure = () => {
    const list = listRef.current;
    if (!list) return;
    const max = list.scrollWidth - list.clientWidth;
    const next = { start: list.scrollLeft > 4, end: list.scrollLeft < max - 4 };
    setOverflow((current) => (current.start === next.start && current.end === next.end ? current : next));
  };

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    // ResizeObserver también notifica el tamaño inicial: sirve como primera medición.
    const observer = new ResizeObserver(() => {
      const max = list.scrollWidth - list.clientWidth;
      const next = { start: list.scrollLeft > 4, end: list.scrollLeft < max - 4 };
      setOverflow((current) => (current.start === next.start && current.end === next.end ? current : next));
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  // Mantiene visible la categoría activa en pantallas angostas.
  useEffect(() => {
    const list = listRef.current;
    const pill = list?.querySelector<HTMLElement>("[aria-current='true']");
    if (!list || !pill || list.scrollWidth <= list.clientWidth) return;
    const left = pill.offsetLeft - list.clientWidth / 2 + pill.offsetWidth / 2;
    list.scrollTo({ left, behavior: "smooth" });
  }, [active]);

  const mask = masks[`${overflow.start}-${overflow.end}`];

  return (
    <nav aria-label="Categorías" className={cn("min-w-0", className)}>
      <ul
        ref={listRef}
        onScroll={measure}
        style={{ maskImage: mask, WebkitMaskImage: mask }}
        className="no-scrollbar relative flex items-center gap-0.5 overflow-x-auto py-1"
      >
        {items.map((item) => {
          const isActive = item.slug === active;
          const empty = item.count === 0 && !isActive;
          return (
            <li key={item.slug ?? "todas"} className="shrink-0">
              <a
                href={hrefFor(item.slug)}
                aria-current={isActive ? "true" : undefined}
                onClick={(event) => {
                  if (!isPlainClick(event)) return;
                  event.preventDefault();
                  if (!isActive) onSelect(item.slug);
                }}
                className={cn(
                  "relative isolate flex h-9 items-center gap-1.5 rounded-full px-4 text-[0.8125rem] whitespace-nowrap transition-colors duration-500 ease-luxe",
                  isActive ? "text-cream" : "text-ink/75 hover:bg-sand/80 hover:text-ink",
                  empty && "text-ink/35",
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="shop-category-active"
                    aria-hidden
                    className="absolute inset-0 -z-10 rounded-full bg-ink"
                    transition={{ duration: 0.55, ease }}
                  />
                )}
                {item.name}
                <span
                  className={cn(
                    "text-[0.625rem] tabular-nums transition-colors duration-500",
                    isActive ? "text-cream/55" : "text-taupe/75",
                  )}
                >
                  {item.count}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
